import { NextResponse } from 'next/server';
import { getServerSession } from 'next-auth';
import { Prisma } from '@prisma/client';
import { z } from 'zod';
import { authOptions } from '@/lib/auth';
import { basePrisma, prisma } from '@/lib/prisma';
import { getAccessibleChildOwnerIds } from '@/lib/family-access';
import { getActivityParticipantKey } from '@/lib/activity-participants';
import { checkRateLimit } from '@/lib/security/rate-limit';
import { sendNotificationEmails } from '@/lib/resend';
import {
  createMountainRosterToken,
  verifyMountainRosterToken,
} from '@/lib/activities/mountain-roster-token';

const inputSchema = z.discriminatedUnion('action', [
  z.object({ action: z.literal('send') }),
  z.object({ action: z.literal('preview'), token: z.string().max(1500) }),
  z.object({
    action: z.literal('link'),
    token: z.string().max(1500),
    ids: z.array(z.string()).min(1).max(50),
  }),
]);

const normalize = (value: string | null) =>
  (value ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim()
    .replace(/\s+/g, ' ');

export async function POST(req: Request) {
  const session = await getServerSession(authOptions);
  if (!session?.user.id) {
    return NextResponse.json(
      { error: 'Iniciá sesión para continuar.' },
      { status: 401 }
    );
  }
  const rate = checkRateLimit(`mountain-roster:${session.user.id}`, {
    limit: 20,
    windowMs: 60_000,
  });
  if (!rate.allowed) {
    return NextResponse.json(
      { error: 'Probá nuevamente en un minuto.' },
      { status: 429 }
    );
  }
  const input = inputSchema.safeParse(await req.json().catch(() => null));
  if (!input.success)
    return NextResponse.json({ error: 'Datos inválidos.' }, { status: 400 });
  const user = await prisma.user.findUnique({
    where: { id: session.user.id },
    select: { id: true, email: true, isActive: true, accessScope: true },
  });
  if (!user?.isActive) {
    return NextResponse.json(
      { error: 'Cuenta no disponible.' },
      { status: 403 }
    );
  }
  if (input.data.action === 'send') {
    const origin = process.env.APP_BASE_URL || process.env.NEXTAUTH_URL;
    if (
      !process.env.RESEND_API_KEY ||
      !origin ||
      !process.env.NEXTAUTH_SECRET
    ) {
      return NextResponse.json(
        {
          error:
            'El envío de verificación no está configurado. Contactá al club.',
        },
        { status: 503 }
      );
    }
    const sendRate = checkRateLimit(`mountain-roster-email:${user.id}`, {
      limit: 3,
      windowMs: 15 * 60_000,
    });
    if (!sendRate.allowed) {
      return NextResponse.json(
        { error: 'Esperá unos minutos antes de pedir otro correo.' },
        { status: 429 }
      );
    }
    const token = createMountainRosterToken(user.id, user.email);
    const url = new URL('/escuela-de-montana/vincular', origin);
    url.searchParams.set('token', token);
    try {
      await sendNotificationEmails([
        {
          to: user.email,
          subject: 'Vinculá tu inscripción de Escuela de Montaña',
          body: 'Abrí el enlace para verificar tu correo y vincular las inscripciones de tu familia. El enlace vence en 30 minutos.',
          url: url.toString(),
        },
      ]);
      return NextResponse.json({ ok: true });
    } catch {
      return NextResponse.json(
        { error: 'No se pudo enviar el correo. Intentá nuevamente.' },
        { status: 503 }
      );
    }
  }
  if (!verifyMountainRosterToken(input.data.token, user.id, user.email)) {
    return NextResponse.json(
      { error: 'El enlace venció o pertenece a otra cuenta.' },
      { status: 403 }
    );
  }
  const where = {
    familyEmail: { equals: user.email, mode: 'insensitive' as const },
    reviewReason: null,
    activity: { name: 'Escuela de Montaña Verano' },
  };
  if (input.data.action === 'preview') {
    const rows = await prisma.activityEnrollmentRoster.findMany({
      where,
      select: {
        id: true,
        name: true,
        lastName: true,
        reportedPackage: true,
        linkedAt: true,
        group: { select: { name: true } },
      },
      orderBy: [{ lastName: 'asc' }, { name: 'asc' }],
    });
    return NextResponse.json({ rows });
  }
  const ids = [...new Set(input.data.ids)];
  const ownerIds = await getAccessibleChildOwnerIds(user.id);
  try {
    await basePrisma.$transaction(
      async (tx) => {
        const rows = await tx.activityEnrollmentRoster.findMany({
          where: { ...where, id: { in: ids } },
        });
        if (rows.length !== ids.length) throw new Error('review');
        for (const row of rows) {
          if (row.linkedParticipantId) continue;
          const matches = await tx.$queryRaw<
            Array<{
              id: string;
              userId: string;
              name: string;
              lastName: string | null;
            }>
          >`
          SELECT "id", "userId", "name", "lastName" FROM "Child"
          WHERE regexp_replace(coalesce("documentNumber", ''), '[^0-9]', '', 'g') = ${row.documentNumber}
        `;
          if (
            matches.length > 1 ||
            matches.some(
              (child) =>
                !ownerIds.includes(child.userId) ||
                normalize(child.name) !== normalize(row.name) ||
                normalize(child.lastName) !== normalize(row.lastName)
            )
          )
            throw new Error('review');
          const child =
            matches[0] ??
            (await tx.child.create({
              data: {
                userId: user.id,
                name: row.name,
                lastName: row.lastName,
                documentType: 'DNI',
                documentNumber: row.documentNumber,
                birthDate: row.birthDate,
              },
              select: { id: true, userId: true, name: true, lastName: true },
            }));
          const existing = await tx.activityParticipant.findFirst({
            where: { activityId: row.activityId, childId: child.id },
            include: { groupMembership: true },
          });
          if (
            existing &&
            (existing.status !== 'ACTIVE' ||
              (existing.groupMembership &&
                existing.groupMembership.activityGroupId !== row.groupId))
          )
            throw new Error('review');
          const participant =
            existing ??
            (await tx.activityParticipant.create({
              data: {
                activityId: row.activityId,
                userId: child.userId,
                childId: child.id,
                participantKey: getActivityParticipantKey(
                  row.activityId,
                  child.userId,
                  child.id
                ),
                status: 'ACTIVE',
              },
            }));
          if (!existing?.groupMembership) {
            await tx.activityGroupMember.create({
              data: {
                activityGroupId: row.groupId,
                activityParticipantId: participant.id,
              },
            });
          }
          await tx.activityEnrollmentRoster.update({
            where: { id: row.id },
            data: { linkedParticipantId: participant.id, linkedAt: new Date() },
          });
        }
        if (user.accessScope === 'TRANSPORT_ONLY') {
          await tx.user.update({
            where: { id: user.id },
            data: { accessScope: 'HUALAS' },
          });
        }
      },
      {
        isolationLevel: Prisma.TransactionIsolationLevel.Serializable,
        timeout: 30000,
      }
    );
    return NextResponse.json({ ok: true });
  } catch {
    return NextResponse.json(
      {
        error:
          'No pudimos vincular estos perfiles automáticamente. Contactá al club para revisar los datos.',
      },
      { status: 409 }
    );
  }
}

import { NextResponse } from 'next/server';
import { hash } from 'bcrypt';
import { z } from 'zod';
import { basePrisma, prisma } from '@/lib/prisma';
import { checkRateLimit, getClientIp } from '@/lib/security/rate-limit';
import { transportRegistrationEnabled } from '@/lib/transport/access';

const schema = z.object({
  name: z.string().trim().min(2).max(100),
  email: z.string().trim().email().toLowerCase(),
  phone: z.string().trim().min(6).max(40),
  password: z.string().min(8).max(100),
});

export async function POST(request: Request) {
  if (!transportRegistrationEnabled()) {
    return NextResponse.json(
      { error: 'registration_unavailable' },
      { status: 503 }
    );
  }
  const rate = checkRateLimit(`transport-register:${getClientIp(request)}`, {
    limit: 5,
    windowMs: 60_000,
  });
  if (!rate.allowed) {
    return NextResponse.json({ error: 'too_many_attempts' }, { status: 429 });
  }
  const parsed = schema.safeParse(await request.json().catch(() => null));
  if (!parsed.success)
    return NextResponse.json({ error: 'invalid_data' }, { status: 400 });
  const existing = await prisma.user.findUnique({
    where: { email: parsed.data.email },
    select: { id: true },
  });
  if (existing) {
    return NextResponse.json(
      { error: 'account_exists', next: '/login?returnTo=%2Ftransporte' },
      { status: 409 }
    );
  }
  try {
    const user = await basePrisma.$transaction(async (tx) => {
      const created = await tx.user.create({
        data: {
          name: parsed.data.name,
          email: parsed.data.email,
          phone: parsed.data.phone,
          password: await hash(parsed.data.password, 12),
          accessScope: 'TRANSPORT_ONLY',
        },
        select: { id: true, name: true, email: true },
      });
      await tx.dbAuditLog.create({
        data: {
          model: 'User',
          action: 'transport_registration',
          recordId: created.id,
          userId: created.id,
          after: {
            id: created.id,
            name: created.name,
            email: created.email,
            accessScope: 'TRANSPORT_ONLY',
          },
        },
      });
      return created;
    });
    return NextResponse.json({ id: user.id }, { status: 201 });
  } catch (error) {
    if ((error as { code?: string }).code === 'P2002') {
      return NextResponse.json(
        { error: 'account_exists', next: '/login?returnTo=%2Ftransporte' },
        { status: 409 }
      );
    }
    throw error;
  }
}

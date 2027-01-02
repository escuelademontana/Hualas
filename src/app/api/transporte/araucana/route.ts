import { NextResponse } from 'next/server';
import { z } from 'zod';
import { prisma } from '@/lib/prisma';
import { getTransportUser } from '@/lib/transport/access';
import { hasAdminCapability, isActiveAdmin } from '@/lib/roles';
import {
  araucanaReference,
  araucanaRequest,
  AraucanaApiError,
  hasAraucanaToken,
  normalizeAraucanaDocumentType,
} from '@/lib/transport/araucana';
import { encryptAraucanaWebhookSecret } from '@/lib/transport/araucana-secrets';

const actionSchema = z.discriminatedUnion('action', [
  z.object({
    action: z.literal('widget'),
    serviceDayId: z.string().min(1),
  }),
  z.object({
    action: z.literal('create'),
    serviceDayId: z.string().min(1),
    origin: z.string().trim().min(2).max(120),
    destination: z.string().trim().min(2).max(500),
  }),
  z.object({
    action: z.literal('passengers'),
    serviceDayId: z.string().min(1),
    key: z.string().trim().min(8).max(100),
  }),
  z.object({
    action: z.literal('itinerary'),
    serviceDayId: z.string().min(1),
    origin: z.string().trim().min(2).max(120),
    destination: z.string().trim().min(2).max(500),
  }),
  z.object({
    action: z.literal('roster'),
    serviceDayId: z.string().min(1),
    confirmed: z.literal(true),
  }),
  z.object({
    action: z.literal('close'),
    serviceDayId: z.string().min(1),
    comment: z.string().trim().max(1000).optional(),
  }),
  z.object({ action: z.literal('registerWebhook') }),
]);

async function getAuthorizedAdmin() {
  const context = await getTransportUser();
  if (!context)
    return {
      response: NextResponse.json(
        { error: 'unauthenticated' },
        { status: 401 }
      ),
    };
  if (!hasAdminCapability(context.session) || !isActiveAdmin(context.session)) {
    return {
      response: NextResponse.json({ error: 'forbidden' }, { status: 403 }),
    };
  }
  return { authorized: true };
}

async function getDay(serviceDayId: string) {
  return prisma.transportServiceDay.findUnique({
    where: { id: serviceDayId },
    include: {
      week: { select: { name: true } },
      destinations: { select: { groupName: true, destination: true } },
      trips: {
        where: { reservation: { status: 'ACTIVE' } },
        select: {
          reservation: {
            select: {
              child: {
                select: {
                  id: true,
                  name: true,
                  lastName: true,
                  documentType: true,
                  documentNumber: true,
                  transportGroup: true,
                  cycle2027Group: true,
                },
              },
            },
          },
        },
      },
    },
  });
}

function uniqueChildren(day: NonNullable<Awaited<ReturnType<typeof getDay>>>) {
  return Array.from(
    new Map(
      day.trips.map((trip) => [
        trip.reservation.child.id,
        trip.reservation.child,
      ])
    ).values()
  );
}

function buildAraucanaItinerary(
  date: Date,
  origin: string,
  destination: string
) {
  return [
    {
      origen: origin,
      destino: destination,
      salida: `${date.toISOString().slice(0, 10)}T09:00`,
      zona: 'America/Argentina/Buenos_Aires',
    },
    {
      descripcion:
        'Regreso al Club Hualas. Horario habitual de retorno: 13:40 (hora de Argentina).',
    },
  ];
}

function jsonError(error: unknown) {
  if (error instanceof AraucanaApiError) {
    return NextResponse.json(
      { error: error.message, code: error.code },
      { status: error.status }
    );
  }
  return NextResponse.json(
    { error: 'araucana_request_failed' },
    { status: 502 }
  );
}

export async function GET(request: Request) {
  const auth = await getAuthorizedAdmin();
  if ('response' in auth) return auth.response;

  const serviceDayId = new URL(request.url).searchParams.get('serviceDayId');
  if (!serviceDayId)
    return NextResponse.json(
      { error: 'service_day_required' },
      { status: 400 }
    );
  const day = await getDay(serviceDayId);
  if (!day)
    return NextResponse.json(
      { error: 'service_day_not_found' },
      { status: 404 }
    );

  const children = uniqueChildren(day);
  const passengers = children.map((child) => ({
    name: child.name,
    lastName: child.lastName,
    documentType: normalizeAraucanaDocumentType(child.documentType),
    documentNumber: child.documentNumber?.trim() ?? '',
  }));
  const readyCount = passengers.filter(
    (person) =>
      person.name.trim() &&
      person.lastName?.trim() &&
      person.documentType &&
      person.documentNumber
  ).length;
  const reference = araucanaReference(day.id);

  let external: Record<string, unknown> | null = null;
  let externalError: string | null = null;
  if (hasAraucanaToken()) {
    try {
      const result = await araucanaRequest<any>(
        `/viajes-especiales/${encodeURIComponent(reference)}`
      );
      const trip = result?.viaje ?? result;
      external = {
        exists: true,
        number: trip?.numero ?? null,
        status: trip?.estado ?? null,
        passengers: trip?.pasajeros ?? null,
        closure: trip?.cierre ?? null,
      };
    } catch (error) {
      if (error instanceof AraucanaApiError && error.status === 404) {
        external = { exists: false };
      } else if (error instanceof AraucanaApiError) {
        externalError = error.code ?? error.message;
      } else {
        externalError = 'araucana_request_failed';
      }
    }
  }
  const webhook = await prisma.transportAraucanaConfig.findUnique({
    where: { id: 'araucana' },
    select: { webhookUrl: true, updatedAt: true },
  });
  const eventRows = await prisma.dbAuditLog.findMany({
    where: { model: 'AraucanaWebhookEvent' },
    orderBy: { createdAt: 'desc' },
    take: 100,
    select: { action: true, after: true, createdAt: true },
  });
  const events = eventRows
    .filter(
      (event) =>
        (event.after as { reference?: string } | null)?.reference === reference
    )
    .slice(0, 8)
    .map((event) => ({
      event: event.action,
      receivedAt: event.createdAt,
    }));

  return NextResponse.json({
    configured: hasAraucanaToken(),
    day: {
      id: day.id,
      date: day.date.toISOString().slice(0, 10),
      weekName: day.week.name,
      destinations: day.destinations,
      passengerCount: children.length,
      readyCount,
      missingCount: children.length - readyCount,
      passengers: passengers.map((person) => ({
        name: person.name,
        lastName: person.lastName,
        documentType: person.documentType,
        documentSuffix: person.documentNumber.slice(-4),
        ready: Boolean(
          person.name.trim() &&
          person.lastName?.trim() &&
          person.documentType &&
          person.documentNumber
        ),
      })),
    },
    reference,
    external,
    externalError,
    webhook: webhook
      ? { url: webhook.webhookUrl, updatedAt: webhook.updatedAt }
      : null,
    events,
  });
}

export async function POST(request: Request) {
  const auth = await getAuthorizedAdmin();
  if ('response' in auth) return auth.response;
  if (!hasAraucanaToken())
    return NextResponse.json(
      { error: 'araucana_not_configured' },
      { status: 503 }
    );

  const body = await request.json().catch(() => null);
  const parsed = actionSchema.safeParse(body);
  if (!parsed.success)
    return NextResponse.json({ error: 'invalid_request' }, { status: 400 });

  try {
    const action = parsed.data;
    if (action.action === 'registerWebhook') {
      const url = new URL(
        '/api/integrations/araucana/webhook',
        request.url
      ).toString();
      if (!url.startsWith('https://') || url.includes('localhost'))
        return NextResponse.json(
          { error: 'public_https_url_required' },
          { status: 400 }
        );
      const result = await araucanaRequest<any>('/webhook', {
        method: 'PUT',
        body: { url },
      });
      const secret = result?.secreto ?? result?.secret;
      if (typeof secret !== 'string' || !secret) {
        await araucanaRequest('/webhook', { method: 'DELETE' }).catch(
          () => null
        );
        return NextResponse.json(
          { error: 'webhook_secret_missing' },
          { status: 502 }
        );
      }
      try {
        await prisma.transportAraucanaConfig.upsert({
          where: { id: 'araucana' },
          create: {
            id: 'araucana',
            webhookUrl: url,
            webhookSecretCiphertext: encryptAraucanaWebhookSecret(secret),
          },
          update: {
            webhookUrl: url,
            webhookSecretCiphertext: encryptAraucanaWebhookSecret(secret),
          },
        });
      } catch (error) {
        await araucanaRequest('/webhook', { method: 'DELETE' }).catch(
          () => null
        );
        throw error;
      }
      return NextResponse.json({
        registered: true,
        url,
      });
    }

    const day = await getDay(action.serviceDayId);
    if (!day)
      return NextResponse.json(
        { error: 'service_day_not_found' },
        { status: 404 }
      );
    const reference = araucanaReference(day.id);

    if (action.action === 'widget') {
      const result = await araucanaRequest<{ url: string; vence: string }>(
        `/widget/sesiones?referencia=${encodeURIComponent(reference)}`,
        { method: 'POST' }
      );
      const widgetUrl = new URL(result.url);
      if (
        widgetUrl.protocol !== 'https:' ||
        widgetUrl.origin !== 'https://araucana.vercel.app'
      ) {
        return NextResponse.json(
          { error: 'invalid_widget_url' },
          { status: 502 }
        );
      }
      return NextResponse.json({ url: result.url, expiresAt: result.vence });
    }

    const children = uniqueChildren(day);
    if (action.action === 'create') {
      if (children.length === 0)
        return NextResponse.json({ error: 'no_passengers' }, { status: 400 });
      const tripPayload = {
        referencia: reference,
        pasajeros: children.length,
        tramos: buildAraucanaItinerary(
          day.date,
          action.origin,
          action.destination
        ),
      };
      const result = await araucanaRequest<any>('/viajes-especiales', {
        method: 'POST',
        body: tripPayload,
      });
      return NextResponse.json({
        created: true,
        reference,
        number: result?.viaje?.numero ?? result?.numero ?? null,
        passengers: children.length,
      });
    }

    if (action.action === 'passengers') {
      if (children.length === 0)
        return NextResponse.json({ error: 'no_passengers' }, { status: 400 });
      const result = await araucanaRequest<any>(
        `/viajes-especiales/${encodeURIComponent(reference)}/cambios-de-pasajeros`,
        {
          method: 'POST',
          body: { clave: action.key, pasajeros: children.length },
        }
      );
      return NextResponse.json({
        requested: true,
        passengers: result?.pedido?.pasajeros ?? children.length,
      });
    }

    if (action.action === 'itinerary') {
      const result = await araucanaRequest<any>(
        `/viajes-especiales/${encodeURIComponent(reference)}/itinerario`,
        {
          method: 'PUT',
          body: {
            tramos: buildAraucanaItinerary(
              day.date,
              action.origin,
              action.destination
            ),
          },
        }
      );
      return NextResponse.json({
        updated: true,
        number: result?.viaje?.numero ?? null,
      });
    }

    if (action.action === 'roster') {
      if (children.length === 0)
        return NextResponse.json({ error: 'no_passengers' }, { status: 400 });
      const roster = children.map((child) => ({
        nombre: child.name.trim(),
        apellido: child.lastName?.trim() ?? '',
        tipoDocumento: normalizeAraucanaDocumentType(child.documentType),
        documento: child.documentNumber?.trim() ?? '',
      }));
      const incomplete = roster.some(
        (person) =>
          !person.nombre ||
          !person.apellido ||
          !person.tipoDocumento ||
          !person.documento
      );
      const documents = roster.map((person) => person.documento);
      if (incomplete || new Set(documents).size !== documents.length)
        return NextResponse.json(
          { error: 'roster_incomplete_or_duplicate_documents' },
          { status: 400 }
        );
      await araucanaRequest<any>(
        `/viajes-especiales/${encodeURIComponent(reference)}/nomina`,
        { method: 'PUT', body: { pasajeros: roster } }
      );
      return NextResponse.json({ sent: true, passengerCount: roster.length });
    }

    if (action.action === 'close') {
      const result = await araucanaRequest<any>(
        `/viajes-especiales/${encodeURIComponent(reference)}/cierre`,
        {
          method: 'POST',
          body: action.comment ? { comentario: action.comment } : {},
        }
      );
      return NextResponse.json({
        closed: true,
        closure: result?.viaje?.cierre ?? null,
      });
    }

    return NextResponse.json({ error: 'unsupported_action' }, { status: 400 });
  } catch (error) {
    return jsonError(error);
  }
}

export async function DELETE() {
  const auth = await getAuthorizedAdmin();
  if ('response' in auth) return auth.response;
  if (!hasAraucanaToken())
    return NextResponse.json(
      { error: 'araucana_not_configured' },
      { status: 503 }
    );
  try {
    await araucanaRequest('/webhook', { method: 'DELETE' });
    await prisma.transportAraucanaConfig.deleteMany({
      where: { id: 'araucana' },
    });
    return NextResponse.json({ revoked: true });
  } catch (error) {
    return jsonError(error);
  }
}

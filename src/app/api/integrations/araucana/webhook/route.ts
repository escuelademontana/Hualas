import { createHmac, timingSafeEqual } from 'crypto';
import { NextResponse } from 'next/server';
import { z } from 'zod';
import { prisma } from '@/lib/prisma';
import { decryptAraucanaWebhookSecret } from '@/lib/transport/araucana-secrets';

const webhookSchema = z.object({
  id: z.string().min(1).max(200),
  evento: z.string().min(1).max(100),
  referencia: z.string().max(200).nullable().optional(),
  fecha: z.string().max(100),
});

export async function POST(request: Request) {
  const config = await prisma.transportAraucanaConfig.findUnique({
    where: { id: 'araucana' },
    select: { webhookSecretCiphertext: true },
  });
  if (!config?.webhookSecretCiphertext)
    return NextResponse.json(
      { error: 'webhook_not_configured' },
      { status: 503 }
    );
  let secret: string;
  try {
    secret = decryptAraucanaWebhookSecret(config.webhookSecretCiphertext);
  } catch {
    return NextResponse.json(
      { error: 'webhook_not_configured' },
      { status: 503 }
    );
  }

  const dateHeader = request.headers.get('x-araucana-fecha');
  const signatureHeader = request.headers.get('x-araucana-firma');
  const timestamp = Number(dateHeader);
  if (
    !dateHeader ||
    !signatureHeader ||
    !Number.isFinite(timestamp) ||
    Math.abs(Date.now() / 1000 - timestamp) > 300
  ) {
    return NextResponse.json({ error: 'invalid_signature' }, { status: 401 });
  }

  const rawBody = await request.text();
  const expected = createHmac('sha256', secret)
    .update(`${dateHeader}.${rawBody}`, 'utf8')
    .digest('hex');
  const supplied = Buffer.from(signatureHeader, 'hex');
  const expectedBytes = Buffer.from(expected, 'hex');
  if (
    supplied.length !== expectedBytes.length ||
    !timingSafeEqual(supplied, expectedBytes)
  ) {
    return NextResponse.json({ error: 'invalid_signature' }, { status: 401 });
  }

  let payload: unknown;
  try {
    payload = JSON.parse(rawBody);
  } catch {
    return NextResponse.json({ error: 'invalid_payload' }, { status: 400 });
  }
  const parsed = webhookSchema.safeParse(payload);
  if (!parsed.success)
    return NextResponse.json({ error: 'invalid_payload' }, { status: 400 });

  const event = parsed.data;
  const existing = await prisma.dbAuditLog.findFirst({
    where: {
      model: 'AraucanaWebhookEvent',
      recordId: event.id,
    },
    select: { id: true },
  });
  if (existing) return NextResponse.json({ received: true, duplicate: true });

  try {
    await prisma.dbAuditLog.create({
      data: {
        model: 'AraucanaWebhookEvent',
        action: event.evento,
        recordId: event.id,
        after: {
          reference: event.referencia ?? null,
          occurredAt: event.fecha,
        },
      },
    });
  } catch (error) {
    if ((error as { code?: string }).code === 'P2002')
      return NextResponse.json({ received: true, duplicate: true });
    throw error;
  }
  return NextResponse.json({ received: true });
}

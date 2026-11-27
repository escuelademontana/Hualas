import { NextResponse } from 'next/server';
import { z } from 'zod';
import { prisma } from '@/lib/prisma';
import {
  getTransportUser,
  transportRegistrationEnabled,
} from '@/lib/transport/access';

export async function PATCH(request: Request) {
  if (!transportRegistrationEnabled())
    return NextResponse.json(
      { error: 'registration_unavailable' },
      { status: 503 }
    );
  const context = await getTransportUser();
  if (!context)
    return NextResponse.json({ error: 'unauthenticated' }, { status: 401 });
  const parsed = z
    .object({ phone: z.string().trim().min(6).max(40) })
    .safeParse(await request.json().catch(() => null));
  if (!parsed.success)
    return NextResponse.json({ error: 'invalid_data' }, { status: 400 });
  await prisma.user.update({
    where: { id: context.user.id },
    data: { phone: parsed.data.phone },
  });
  return NextResponse.json({ ok: true });
}

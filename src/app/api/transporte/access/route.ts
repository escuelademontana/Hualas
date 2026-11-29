import { NextResponse } from 'next/server';
import {
  getTransportUser,
  getTransportPermissions,
} from '@/lib/transport/access';

export async function GET() {
  const context = await getTransportUser();
  if (!context)
    return NextResponse.json({ error: 'unauthenticated' }, { status: 401 });
  const permissions = await getTransportPermissions(
    context.user.id,
    context.session
  );
  return NextResponse.json({
    allowed: Object.values(permissions).some(Boolean),
  });
}

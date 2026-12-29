import { NextResponse } from 'next/server';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/auth';
import { prisma } from '@/lib/prisma';
import { hasAdminCapability, isActiveAdmin } from '@/lib/roles';

export async function PATCH(
  req: Request,
  { params }: { params: { id: string } }
) {
  const session = await getServerSession(authOptions);
  if (!session?.user) {
    return NextResponse.json(
      { error: 'Iniciá sesión para continuar.' },
      { status: 401 }
    );
  }
  if (!isActiveAdmin(session) || !hasAdminCapability(session)) {
    return NextResponse.json(
      { error: 'Activá el perfil Administrador para cambiar la visibilidad.' },
      { status: 403 }
    );
  }
  const body = await req.json().catch(() => null);
  if (typeof body?.visible !== 'boolean') {
    return NextResponse.json(
      { error: 'Visibilidad inválida.' },
      { status: 400 }
    );
  }
  const result = await prisma.activity.updateMany({
    where: { id: params.id },
    data: { publicCatalogVisible: body.visible },
  });
  if (!result.count) {
    return NextResponse.json(
      { error: 'Actividad no encontrada.' },
      { status: 404 }
    );
  }
  return NextResponse.json({ visible: body.visible });
}

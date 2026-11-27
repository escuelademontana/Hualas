import { getServerSession } from 'next-auth';
import { prisma } from '@/lib/prisma';
import { authOptions } from '@/lib/auth';
import { hasAdminCapability } from '@/lib/roles';

export const transportRegistrationEnabled = () =>
  process.env.TRANSPORT_REGISTRATION_ENABLED === 'true';

export async function getTransportUser() {
  const session = await getServerSession(authOptions);
  const id = session?.user?.id;
  if (!id) return null;
  const user = await prisma.user.findUnique({
    where: { id },
    select: { id: true, accessScope: true, isActive: true, phone: true },
  });
  if (!user?.isActive) return null;
  return { session, user };
}

export async function hasTransportAdminAccess(userId: string) {
  const [grant, user] = await Promise.all([
    prisma.transportAdminGrant.findFirst({
      where: { userId, revokedAt: null },
      select: { id: true },
    }),
    prisma.user.findUnique({
      where: { id: userId },
      select: { roleAssignments: { select: { role: true } } },
    }),
  ]);
  const session = await getServerSession(authOptions);
  return Boolean(
    grant ||
    hasAdminCapability(session) ||
    user?.roleAssignments.some((item) => item.role === 'SUPER_ADMIN')
  );
}

import type { Session } from 'next-auth';
import { prisma } from '@/lib/prisma';
import { getActiveRole } from '@/lib/roles';

export async function getVisibleEnrollmentRoster(
  activityId: string,
  session: Session | null,
  groupId?: string
) {
  const role = getActiveRole(session);
  if (!session?.user.id || (role !== 'ADMIN' && role !== 'PROFESSOR')) {
    return [];
  }

  return prisma.activityEnrollmentRoster.findMany({
    where: {
      activityId,
      ...(groupId ? { groupId } : {}),
      ...(role === 'PROFESSOR'
        ? { group: { professors: { some: { userId: session.user.id } } } }
        : {}),
    },
    select: {
      id: true,
      name: true,
      lastName: true,
      reviewReason: true,
      reportedPackage: true,
      reportedAmount: true,
      linkedAt: true,
      group: { select: { id: true, name: true } },
    },
    orderBy: [{ lastName: 'asc' }, { name: 'asc' }],
  });
}

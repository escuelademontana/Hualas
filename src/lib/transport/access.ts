import { getServerSession } from 'next-auth';
import type { Session } from 'next-auth';
import { prisma } from '@/lib/prisma';
import { authOptions } from '@/lib/auth';
import {
  hasAdminCapability,
  isActiveAdmin,
  isActiveProfessor,
} from '@/lib/roles';

export type TransportPermissions = {
  manageSchedule: boolean;
  manageDestinations: boolean;
  manageAttendance: boolean;
  managePayments: boolean;
};

const NO_TRANSPORT_PERMISSIONS: TransportPermissions = {
  manageSchedule: false,
  manageDestinations: false,
  manageAttendance: false,
  managePayments: false,
};

const FULL_TRANSPORT_PERMISSIONS: TransportPermissions = {
  manageSchedule: true,
  manageDestinations: true,
  manageAttendance: true,
  managePayments: true,
};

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

export async function getTransportPermissions(
  userId: string,
  session: Session | null
): Promise<TransportPermissions> {
  if (hasAdminCapability(session) && isActiveAdmin(session))
    return FULL_TRANSPORT_PERMISSIONS;
  if (session?.user?.id !== userId || !isActiveProfessor(session))
    return NO_TRANSPORT_PERMISSIONS;
  const grant = await prisma.transportAdminGrant.findFirst({
    where: { userId, revokedAt: null },
    select: {
      canManageSchedule: true,
      canManageDestinations: true,
      canManageAttendance: true,
      canManagePayments: true,
    },
  });
  return grant
    ? {
        manageSchedule: grant.canManageSchedule,
        manageDestinations: grant.canManageDestinations,
        manageAttendance: grant.canManageAttendance,
        managePayments: grant.canManagePayments,
      }
    : NO_TRANSPORT_PERMISSIONS;
}

export function canAccessTransportPanel(permissions: TransportPermissions) {
  return Object.values(permissions).some(Boolean);
}

export async function hasTransportPanelAccess(
  userId: string,
  session: Session | null
) {
  return canAccessTransportPanel(
    await getTransportPermissions(userId, session)
  );
}

import { prisma } from '@/lib/prisma';
import {
  getTransportPermissions,
  type TransportPermissions,
} from '@/lib/transport/access';
import {
  hasAdminCapability,
  isActiveAdmin,
  isActiveProfessor,
} from '@/lib/roles';

jest.mock('next-auth', () => ({ getServerSession: jest.fn() }));
jest.mock('@/lib/auth', () => ({ authOptions: {} }));
jest.mock('@/lib/prisma', () => ({
  prisma: { transportAdminGrant: { findFirst: jest.fn() } },
}));
jest.mock('@/lib/roles', () => ({
  hasAdminCapability: jest.fn(),
  isActiveAdmin: jest.fn(),
  isActiveProfessor: jest.fn(),
}));

const NO_PERMISSIONS: TransportPermissions = {
  manageSchedule: false,
  manageDestinations: false,
  manageAttendance: false,
  managePayments: false,
};

describe('transport staff permissions', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    (hasAdminCapability as jest.Mock).mockReturnValue(false);
    (isActiveAdmin as jest.Mock).mockReturnValue(false);
    (isActiveProfessor as jest.Mock).mockReturnValue(false);
  });

  it('does not expose the staff panel while a professor account is in the member profile', async () => {
    const session = {
      user: { id: 'parent-1', activeRole: 'MEMBER', roles: ['PROFESSOR'] },
    } as any;

    await expect(getTransportPermissions('parent-1', session)).resolves.toEqual(
      NO_PERMISSIONS
    );
    expect(prisma.transportAdminGrant.findFirst).not.toHaveBeenCalled();
  });

  it('returns only the explicit transport grant to an active professor', async () => {
    const session = {
      user: { id: 'teacher-1', activeRole: 'PROFESSOR', roles: ['PROFESSOR'] },
    } as any;
    (isActiveProfessor as jest.Mock).mockReturnValue(true);
    (prisma.transportAdminGrant.findFirst as jest.Mock).mockResolvedValue({
      canManageSchedule: false,
      canManageDestinations: false,
      canManageAttendance: true,
      canManagePayments: false,
    });

    await expect(
      getTransportPermissions('teacher-1', session)
    ).resolves.toEqual({
      manageSchedule: false,
      manageDestinations: false,
      manageAttendance: true,
      managePayments: false,
    });
  });

  it('keeps full transport permissions for an active administrator', async () => {
    (hasAdminCapability as jest.Mock).mockReturnValue(true);
    (isActiveAdmin as jest.Mock).mockReturnValue(true);

    await expect(
      getTransportPermissions('admin-1', {
        user: { id: 'admin-1', activeRole: 'ADMIN', roles: ['ADMIN'] },
      } as any)
    ).resolves.toEqual({
      manageSchedule: true,
      manageDestinations: true,
      manageAttendance: true,
      managePayments: true,
    });
    expect(prisma.transportAdminGrant.findFirst).not.toHaveBeenCalled();
  });
});

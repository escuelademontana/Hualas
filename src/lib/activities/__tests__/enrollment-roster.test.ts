import type { Session } from 'next-auth';
import { getVisibleEnrollmentRoster } from '../enrollment-roster';
import { prisma } from '@/lib/prisma';

jest.mock('@/lib/prisma', () => ({
  prisma: {
    activityEnrollmentRoster: { findMany: jest.fn().mockResolvedValue([]) },
  },
}));

function session(activeRole: string): Session {
  return { user: { id: 'user-1', activeRole } } as Session;
}

describe('visible enrollment roster', () => {
  beforeEach(() => jest.clearAllMocks());

  it('does not query the roster for members or anonymous visitors', async () => {
    await getVisibleEnrollmentRoster('activity', null);
    await getVisibleEnrollmentRoster('activity', session('MEMBER'));
    expect(prisma.activityEnrollmentRoster.findMany).not.toHaveBeenCalled();
  });

  it('limits professors to their assigned groups', async () => {
    await getVisibleEnrollmentRoster('activity', session('PROFESSOR'), 'group');
    expect(prisma.activityEnrollmentRoster.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          activityId: 'activity',
          groupId: 'group',
          group: { professors: { some: { userId: 'user-1' } } },
        },
      })
    );
  });

  it('allows active admins to view all groups', async () => {
    await getVisibleEnrollmentRoster('activity', session('ADMIN'));
    expect(prisma.activityEnrollmentRoster.findMany).toHaveBeenCalledWith(
      expect.objectContaining({ where: { activityId: 'activity' } })
    );
  });
});

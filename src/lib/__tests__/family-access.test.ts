import {
  getAccessibleChildrenWhere,
  getAccessibleChildOwnerIds,
} from '@/lib/family-access';
import { prisma } from '@/lib/prisma';

jest.mock('@/lib/prisma', () => ({
  prisma: {
    familyGroup: {
      findMany: jest.fn(),
    },
  },
}));

const familyGroupFindMany = prisma.familyGroup.findMany as jest.Mock;

describe('family child access scope', () => {
  beforeEach(() => {
    familyGroupFindMany.mockReset();
  });

  it('includes the signed-in user and the responsible users of their family groups only', async () => {
    familyGroupFindMany.mockResolvedValue([
      { responsibleUserId: 'parent-a' },
      { responsibleUserId: 'parent-a' },
    ]);

    await expect(getAccessibleChildOwnerIds('parent-b')).resolves.toEqual([
      'parent-b',
      'parent-a',
    ]);

    expect(familyGroupFindMany).toHaveBeenCalledWith({
      where: {
        OR: [
          { responsibleUserId: 'parent-b' },
          { members: { some: { memberId: 'parent-b' } } },
        ],
      },
      select: { responsibleUserId: true },
    });
  });

  it('filters child queries to authorized owners and excludes archived records', async () => {
    familyGroupFindMany.mockResolvedValue([{ responsibleUserId: 'parent-a' }]);

    await expect(getAccessibleChildrenWhere('parent-b')).resolves.toEqual({
      userId: { in: ['parent-b', 'parent-a'] },
      archivedAt: null,
    });
  });

  it('does not add unrelated family owners to the query scope', async () => {
    familyGroupFindMany.mockResolvedValue([]);

    await expect(getAccessibleChildrenWhere('parent-a')).resolves.toEqual({
      userId: { in: ['parent-a'] },
      archivedAt: null,
    });
  });
});

import { prisma } from '@/lib/prisma';
import { getApprovedSocialFeePaymentLines } from '@/lib/social-fee';

export type SocialFeePeriod = {
  month: number;
  year: number;
};

export type SocialFeeArrear = {
  userId: string;
  childId: string | null;
  memberName: string;
  payerName: string;
  email: string;
  address: string | null;
  payerAddress: string | null;
  periods: SocialFeePeriod[];
};

export function getLastThreeCompletedSocialFeePeriods(now = new Date()) {
  return Array.from({ length: 3 }, (_, index) => {
    const date = new Date(
      Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 3 + index, 1)
    );
    return { month: date.getUTCMonth() + 1, year: date.getUTCFullYear() };
  });
}

export function getSocialFeeDeadline(deliveredAt: Date) {
  const deadline = new Date(deliveredAt);
  deadline.setUTCDate(deadline.getUTCDate() + 30);
  return deadline;
}

function getName(person: { name: string | null; lastName: string | null }) {
  return (
    [person.name, person.lastName].filter(Boolean).join(' ') || 'Sin nombre'
  );
}

function getPeriodKey(period: SocialFeePeriod) {
  return `${period.year}-${period.month}`;
}

export async function getSocialFeeArrearsForUser(userId: string) {
  const periods = getLastThreeCompletedSocialFeePeriods();
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: {
      id: true,
      name: true,
      lastName: true,
      email: true,
      address: true,
      createdAt: true,
      isActive: true,
      socialFeeIntimations: {
        where: { childId: null, dischargeRecordedAt: { not: null } },
        select: { id: true },
      },
      children: {
        select: {
          id: true,
          name: true,
          lastName: true,
          address: true,
          createdAt: true,
          socialFeeIntimations: {
            where: { dischargeRecordedAt: { not: null } },
            select: { id: true },
          },
        },
      },
    },
  });

  if (!user || !user.isActive) return [] as SocialFeeArrear[];

  const [payments, orderPayments] = await Promise.all([
    prisma.socialFeePayment.findMany({
      where: {
        userId: user.id,
        OR: periods.map(({ month, year }) => ({
          periodMonth: month,
          periodYear: year,
        })),
      },
      select: { childId: true, periodMonth: true, periodYear: true },
    }),
    getApprovedSocialFeePaymentLines({ userIds: [user.id], periods }),
  ]);
  return buildArrearsForUser(
    user,
    [
      ...payments,
      ...orderPayments.map((payment) => ({
        childId: payment.childId,
        periodMonth: payment.month,
        periodYear: payment.year,
      })),
    ],
    periods
  );
}

function buildArrearsForUser(
  user: {
    id: string;
    name: string | null;
    lastName: string | null;
    email: string;
    address: string | null;
    createdAt: Date;
    socialFeeIntimations: { id: string }[];
    children: {
      id: string;
      name: string;
      lastName: string | null;
      address: string | null;
      createdAt: Date;
      socialFeeIntimations: { id: string }[];
    }[];
  },
  payments: {
    childId: string | null;
    periodMonth: number;
    periodYear: number;
  }[],
  periods: SocialFeePeriod[]
) {
  const paidKeys = new Set(
    payments.map(
      (payment) =>
        `${payment.childId ?? 'self'}:${payment.periodYear}-${payment.periodMonth}`
    )
  );
  const payerName = getName(user);
  const arrears: SocialFeeArrear[] = [];

  const selfPeriods = periods.filter(
    (period) =>
      Date.UTC(period.year, period.month - 1, 1) >=
      Date.UTC(user.createdAt.getUTCFullYear(), user.createdAt.getUTCMonth(), 1)
  );
  if (
    user.socialFeeIntimations.length === 0 &&
    selfPeriods.length === 3 &&
    selfPeriods.every((period) => !paidKeys.has(`self:${getPeriodKey(period)}`))
  ) {
    arrears.push({
      userId: user.id,
      childId: null,
      memberName: payerName,
      payerName,
      email: user.email,
      address: user.address,
      payerAddress: user.address,
      periods: selfPeriods,
    });
  }

  for (const child of user.children) {
    if (child.socialFeeIntimations.length > 0) continue;
    const childPeriods = periods.filter(
      (period) =>
        Date.UTC(period.year, period.month - 1, 1) >=
        Date.UTC(
          child.createdAt.getUTCFullYear(),
          child.createdAt.getUTCMonth(),
          1
        )
    );
    if (
      childPeriods.length === 3 &&
      childPeriods.every(
        (period) => !paidKeys.has(`${child.id}:${getPeriodKey(period)}`)
      )
    ) {
      arrears.push({
        userId: user.id,
        childId: child.id,
        memberName: getName(child),
        payerName,
        email: user.email,
        address: child.address || user.address,
        payerAddress: user.address,
        periods: childPeriods,
      });
    }
  }

  return arrears;
}

export async function getSocialFeeArrearsForAllActiveUsers() {
  const periods = getLastThreeCompletedSocialFeePeriods();
  const users = await prisma.user.findMany({
    where: { isActive: true },
    select: {
      id: true,
      name: true,
      lastName: true,
      email: true,
      address: true,
      createdAt: true,
      socialFeeIntimations: {
        where: { childId: null, dischargeRecordedAt: { not: null } },
        select: { id: true },
      },
      children: {
        select: {
          id: true,
          name: true,
          lastName: true,
          address: true,
          createdAt: true,
          socialFeeIntimations: {
            where: { dischargeRecordedAt: { not: null } },
            select: { id: true },
          },
        },
      },
    },
  });
  if (!users.length) return [] as SocialFeeArrear[];
  const [payments, orderPayments] = await Promise.all([
    prisma.socialFeePayment.findMany({
      where: {
        userId: { in: users.map((user) => user.id) },
        OR: periods.map(({ month, year }) => ({
          periodMonth: month,
          periodYear: year,
        })),
      },
      select: {
        userId: true,
        childId: true,
        periodMonth: true,
        periodYear: true,
      },
    }),
    getApprovedSocialFeePaymentLines({
      userIds: users.map((user) => user.id),
      periods,
    }),
  ]);
  const allPayments = [
    ...payments,
    ...orderPayments.map((payment) => ({
      userId: payment.userId,
      childId: payment.childId,
      periodMonth: payment.month,
      periodYear: payment.year,
    })),
  ];
  const paymentsByUser = new Map<string, typeof payments>();
  for (const payment of allPayments) {
    const rows = paymentsByUser.get(payment.userId) ?? [];
    rows.push(payment);
    paymentsByUser.set(payment.userId, rows);
  }
  return users.flatMap((user) =>
    buildArrearsForUser(user, paymentsByUser.get(user.id) ?? [], periods)
  );
}

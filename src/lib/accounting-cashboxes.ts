import type { MovementType } from './accounting';

export type SocialFeeCashEntry = {
  amount: number;
  periodMonth: number;
  periodYear: number;
  date?: Date | string;
};

export type AccountingCashMovement = {
  amount: number;
  date: Date | string;
  type: MovementType;
  activityId?: string | null;
};

function getMovementDate(value: Date | string) {
  return value instanceof Date ? value : new Date(value);
}

export function calculateClubCashboxBalance({
  socialFeePayments,
  movements,
  month,
  year,
}: {
  socialFeePayments: SocialFeeCashEntry[];
  movements: AccountingCashMovement[];
  month: number;
  year: number;
}) {
  const periodEnd = new Date(Date.UTC(year, month, 0, 23, 59, 59, 999));
  const socialFeeIncome = socialFeePayments
    .filter((payment) => {
      if (payment.date) {
        const date = getMovementDate(payment.date);
        return !Number.isNaN(date.getTime()) && date <= periodEnd;
      }
      return (
        payment.periodYear < year ||
        (payment.periodYear === year && payment.periodMonth <= month)
      );
    })
    .reduce((sum, payment) => sum + payment.amount, 0);
  const clubIncome = movements
    .filter((movement) => {
      const date = getMovementDate(movement.date);
      return (
        movement.type === 'INCOME' &&
        movement.activityId == null &&
        !Number.isNaN(date.getTime()) &&
        date <= periodEnd
      );
    })
    .reduce((sum, movement) => sum + movement.amount, 0);
  const clubExpenses = movements
    .filter((movement) => {
      const date = getMovementDate(movement.date);
      return (
        movement.type === 'EXPENSE' &&
        movement.activityId == null &&
        !Number.isNaN(date.getTime()) &&
        date <= periodEnd
      );
    })
    .reduce((sum, movement) => sum + movement.amount, 0);

  return {
    socialFeeIncome,
    clubIncome,
    clubExpenses,
    balance: socialFeeIncome + clubIncome - clubExpenses,
  };
}

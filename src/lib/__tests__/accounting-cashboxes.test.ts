import { calculateClubCashboxBalance } from '../accounting-cashboxes';

describe('club cashbox balance', () => {
  it('uses accumulated social fees and club expenses through the selected month', () => {
    const result = calculateClubCashboxBalance({
      month: 6,
      year: 2026,
      socialFeePayments: [
        { amount: 10000, periodMonth: 5, periodYear: 2026 },
        { amount: 20000, periodMonth: 6, periodYear: 2026 },
        { amount: 90000, periodMonth: 7, periodYear: 2026 },
      ],
      movements: [
        {
          amount: 5000,
          date: '2026-05-03T12:00:00.000Z',
          type: 'EXPENSE',
          activityId: null,
        },
        {
          amount: 7000,
          date: '2026-06-03T12:00:00.000Z',
          type: 'EXPENSE',
          activityId: null,
        },
        {
          amount: 3000,
          date: '2026-06-04T12:00:00.000Z',
          type: 'EXPENSE',
          activityId: 'activity-1',
        },
        {
          amount: 2000,
          date: '2026-07-03T12:00:00.000Z',
          type: 'EXPENSE',
          activityId: null,
        },
        {
          amount: 4000,
          date: '2026-05-03T12:00:00.000Z',
          type: 'INCOME',
          activityId: null,
        },
      ],
    });

    expect(result).toEqual({
      socialFeeIncome: 30000,
      clubIncome: 4000,
      clubExpenses: 12000,
      balance: 22000,
    });
  });

  it('supports an expense-only club balance and ignores invalid dates', () => {
    expect(
      calculateClubCashboxBalance({
        month: 1,
        year: 2026,
        socialFeePayments: [],
        movements: [
          {
            amount: 1000,
            date: 'invalid',
            type: 'EXPENSE',
            activityId: null,
          },
        ],
      })
    ).toEqual({
      socialFeeIncome: 0,
      clubIncome: 0,
      clubExpenses: 0,
      balance: 0,
    });
  });
});

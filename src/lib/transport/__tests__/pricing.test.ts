import { priceSelectedDays } from '../pricing';

describe('transport pricing', () => {
  it('uses the configured daily amount when fewer than four consecutive days are selected', () => {
    const priced = priceSelectedDays(
      [
        {
          id: 'monday',
          date: '2026-12-07',
          dailyPrice: 8000,
          fourDayPrice: 25000,
        },
        {
          id: 'tuesday',
          date: '2026-12-08',
          dailyPrice: 8000,
          fourDayPrice: 25000,
        },
      ],
      new Map([
        ['monday', 2],
        ['tuesday', 1],
      ])
    );
    expect(priced).toEqual([
      { serviceDayId: 'monday', price: 4000 },
      { serviceDayId: 'monday', price: 4000 },
      { serviceDayId: 'tuesday', price: 8000 },
    ]);
  });

  it('applies the configured four-day price to four consecutive days', () => {
    const dates = ['2026-12-07', '2026-12-08', '2026-12-09', '2026-12-10'];
    const priced = priceSelectedDays(
      dates.map((date, index) => ({
        id: String(index),
        date,
        dailyPrice: 8000,
        fourDayPrice: 25000,
      })),
      new Map(dates.map((_, index) => [String(index), 1]))
    );
    expect(priced.reduce((sum, item) => sum + item.price, 0)).toBe(25000);
  });

  it('does not combine consecutive days from different weeks', () => {
    const priced = priceSelectedDays(
      [
        {
          id: 'thursday',
          date: '2026-12-10',
          dailyPrice: 8000,
          fourDayPrice: 25000,
          periodId: 'week-a',
        },
        {
          id: 'friday',
          date: '2026-12-11',
          dailyPrice: 8000,
          fourDayPrice: 25000,
          periodId: 'week-a',
        },
        {
          id: 'saturday',
          date: '2026-12-12',
          dailyPrice: 9000,
          fourDayPrice: 30000,
          periodId: 'week-b',
        },
        {
          id: 'sunday',
          date: '2026-12-13',
          dailyPrice: 9000,
          fourDayPrice: 30000,
          periodId: 'week-b',
        },
      ],
      new Map([
        ['thursday', 1],
        ['friday', 1],
        ['saturday', 1],
        ['sunday', 1],
      ])
    );
    expect(priced.map((item) => item.price)).toEqual([8000, 8000, 9000, 9000]);
  });
});

import { getFullWeekChildIds, priceSelectedDays } from '../pricing';

describe('transport pricing', () => {
  it('identifies a full week per child, regardless of travel direction', () => {
    expect(
      getFullWeekChildIds(
        ['mon', 'tue', 'wed', 'thu'],
        [
          { childId: 'weekly', serviceDayId: 'mon' },
          { childId: 'weekly', serviceDayId: 'mon' },
          { childId: 'weekly', serviceDayId: 'tue' },
          { childId: 'weekly', serviceDayId: 'wed' },
          { childId: 'weekly', serviceDayId: 'thu' },
          { childId: 'partial', serviceDayId: 'mon' },
          { childId: 'partial', serviceDayId: 'tue' },
        ]
      )
    ).toEqual(new Set(['weekly']));
  });

  it('charges the same daily fare for one direction or a round trip', () => {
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
    expect(
      priced
        .filter((item) => item.serviceDayId === 'monday')
        .reduce((sum, item) => sum + item.price, 0)
    ).toBe(8000);
    expect(priced.find((item) => item.serviceDayId === 'tuesday')?.price).toBe(
      8000
    );
  });

  it('applies the configured four-day price to four round trips', () => {
    const dates = ['2026-12-07', '2026-12-08', '2026-12-09', '2026-12-10'];
    const priced = priceSelectedDays(
      dates.map((date, index) => ({
        id: String(index),
        date,
        dailyPrice: 8000,
        fourDayPrice: 25000,
      })),
      new Map(dates.map((_, index) => [String(index), 2]))
    );
    expect(priced.reduce((sum, item) => sum + item.price, 0)).toBe(25000);
  });

  it('charges the full daily fare for a one-way trip', () => {
    const priced = priceSelectedDays(
      [
        {
          id: 'monday',
          date: '2026-12-07',
          dailyPrice: 8000,
          fourDayPrice: 25000,
        },
      ],
      new Map([['monday', 1]])
    );
    expect(priced).toEqual([{ serviceDayId: 'monday', price: 8000 }]);
  });

  it('charges the full weekly fare for one trip each day', () => {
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
        ['thursday', 2],
        ['friday', 2],
        ['saturday', 2],
        ['sunday', 2],
      ])
    );
    expect(priced.map((item) => item.price)).toEqual([
      4000, 4000, 4000, 4000, 4500, 4500, 4500, 4500,
    ]);
  });
});

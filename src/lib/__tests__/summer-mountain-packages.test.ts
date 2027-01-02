import {
  getSummerMountainPackageDays,
  isValidSummerMountainSelection,
  SUMMER_MOUNTAIN_PACKAGES,
} from '../summer-mountain-packages';

const classDays = Array.from({ length: 32 }, (_, index) => {
  const date = new Date(
    Date.UTC(2027, 0, 4 + index + Math.floor(index / 4) * 3)
  );
  return { id: `day-${index}`, date, schedule: '9.30 a 13' };
}).filter(
  ({ date }) =>
    date.getUTCMonth() < 2 && date.getUTCDay() >= 1 && date.getUTCDay() <= 4
);

describe('summer mountain packages', () => {
  it('validates the chosen day and consecutive weeks', () => {
    const days = [
      { id: 'a', date: '2027-01-04T00:00:00Z' },
      { id: 'b', date: '2027-01-11T00:00:00Z' },
      { id: 'c', date: '2027-01-18T00:00:00Z' },
      { id: 'march', date: '2027-03-01T00:00:00Z' },
    ];
    expect(
      isValidSummerMountainSelection({
        packageType: 'ONE_DAY',
        activityDays: days,
        selectedDayId: 'march',
      })
    ).toBe(false);
    expect(
      isValidSummerMountainSelection({
        packageType: 'TWO_WEEKS',
        activityDays: days,
        month: 1,
        weekStarts: ['2027-01-04', '2027-01-11'],
      })
    ).toBe(true);
    expect(
      isValidSummerMountainSelection({
        packageType: 'TWO_WEEKS',
        activityDays: days,
        month: 1,
        weekStarts: ['2027-01-04', '2027-01-18'],
      })
    ).toBe(false);
  });
  it('uses the confirmed package prices in centavos', () => {
    expect(
      Object.values(SUMMER_MOUNTAIN_PACKAGES).map(({ amount }) => amount)
    ).toEqual([
      100_000_000, 90_000_000, 65_000_000, 42_000_000, 25_000_000, 10_000_000,
    ]);
  });

  it('keeps camp days out of a selected monthly package', () => {
    const days = [
      ...classDays,
      {
        id: 'camp',
        date: new Date(Date.UTC(2027, 0, 28)),
        schedule: 'Campamento',
      },
    ];
    const selected = getSummerMountainPackageDays({
      packageType: 'ONE_MONTH',
      activityDays: days,
      month: 1,
    });
    expect(selected).not.toContain('camp');
    expect(selected.every((id) => id !== 'camp')).toBe(true);
  });

  it('lets a package cover a whole month plus selected weeks in the other month', () => {
    const days = [
      {
        id: 'jan',
        date: new Date(Date.UTC(2027, 0, 4)),
        schedule: '9.30 a 13',
      },
      {
        id: 'feb-a',
        date: new Date(Date.UTC(2027, 1, 1)),
        schedule: '9.30 a 13',
      },
      {
        id: 'feb-b',
        date: new Date(Date.UTC(2027, 1, 8)),
        schedule: '9.30 a 13',
      },
    ];
    expect(
      getSummerMountainPackageDays({
        packageType: 'ONE_AND_HALF_MONTHS',
        activityDays: days,
        month: 1,
        weekStarts: ['2027-02-01'],
      })
    ).toEqual(['jan', 'feb-a']);
  });
});

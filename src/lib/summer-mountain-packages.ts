export const SUMMER_MOUNTAIN_ACTIVITY_NAME = 'Escuela de Montaña Verano';

export const SUMMER_MOUNTAIN_PACKAGES = {
  TWO_MONTHS: { label: 'Dos meses · enero y febrero', amount: 100_000_000 },
  ONE_AND_HALF_MONTHS: {
    label: 'Un mes y medio · un mes completo y dos semanas',
    amount: 90_000_000,
  },
  ONE_MONTH: { label: 'Un mes completo', amount: 65_000_000 },
  TWO_WEEKS: { label: 'Dos semanas consecutivas', amount: 42_000_000 },
  ONE_WEEK: { label: 'Una semana', amount: 25_000_000 },
  ONE_DAY: { label: 'Un día de clase', amount: 10_000_000 },
} as const;

export type SummerMountainPackage = keyof typeof SUMMER_MOUNTAIN_PACKAGES;

export function isSummerMountainPackage(
  value: unknown
): value is SummerMountainPackage {
  return (
    typeof value === 'string' &&
    Object.prototype.hasOwnProperty.call(SUMMER_MOUNTAIN_PACKAGES, value)
  );
}

export function isSummerMountainActivity(name: string) {
  return (
    name.trim().toLocaleLowerCase('es-AR') ===
    SUMMER_MOUNTAIN_ACTIVITY_NAME.toLocaleLowerCase('es-AR')
  );
}

export function mondayKey(date: Date) {
  const monday = new Date(
    Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate())
  );
  const offset = (monday.getUTCDay() + 6) % 7;
  monday.setUTCDate(monday.getUTCDate() - offset);
  return monday.toISOString().slice(0, 10);
}

export function getSummerMountainPackageDays({
  packageType,
  activityDays,
  month,
  weekStarts = [],
  selectedDayId,
}: {
  packageType: SummerMountainPackage;
  activityDays: Array<{
    id: string;
    date: Date | string;
    schedule?: string | null;
    description?: string | null;
    cancelled?: boolean;
  }>;
  month?: number;
  weekStarts?: string[];
  selectedDayId?: string;
}) {
  const days = activityDays.filter((day) => {
    const date = new Date(day.date);
    const weekday = date.getUTCDay();
    const schedule = day.schedule?.toLocaleLowerCase('es-AR') ?? '';
    const description = day.description?.toLocaleLowerCase('es-AR') ?? '';
    return (
      !day.cancelled &&
      date.getUTCFullYear() === 2027 &&
      date.getUTCMonth() < 2 &&
      weekday >= 1 &&
      weekday <= 4 &&
      !schedule.includes('camp') &&
      !description.includes('lugar a definir') &&
      !description.includes('camp')
    );
  });
  const inMonth = (day: (typeof days)[number], wantedMonth: number) =>
    new Date(day.date).getUTCMonth() + 1 === wantedMonth;

  if (packageType === 'TWO_MONTHS') return days.map((day) => day.id);
  if (packageType === 'ONE_DAY') return selectedDayId ? [selectedDayId] : [];
  if (packageType === 'ONE_MONTH') {
    return days.filter((day) => inMonth(day, month ?? 0)).map((day) => day.id);
  }
  if (packageType === 'ONE_AND_HALF_MONTHS') {
    const wholeMonth = month ?? 1;
    const otherMonth = wholeMonth === 1 ? 2 : 1;
    return days
      .filter(
        (day) =>
          inMonth(day, wholeMonth) ||
          (inMonth(day, otherMonth) &&
            weekStarts.includes(mondayKey(new Date(day.date))))
      )
      .map((day) => day.id);
  }

  const selectedWeeks =
    packageType === 'ONE_WEEK'
      ? weekStarts.slice(0, 1)
      : weekStarts.slice(0, 2);
  return days
    .filter((day) => selectedWeeks.includes(mondayKey(new Date(day.date))))
    .map((day) => day.id);
}

export function isValidSummerMountainSelection({
  packageType,
  activityDays,
  month,
  weekStarts = [],
  selectedDayId,
}: {
  packageType: SummerMountainPackage;
  activityDays: Array<{
    id: string;
    date: Date | string;
    schedule?: string | null;
    description?: string | null;
    cancelled?: boolean;
  }>;
  month?: number;
  weekStarts?: string[];
  selectedDayId?: string;
}) {
  const regularIds = new Set(
    getSummerMountainPackageDays({ packageType: 'TWO_MONTHS', activityDays })
  );
  const regularDays = activityDays.filter((day) => regularIds.has(day.id));
  if (packageType === 'TWO_MONTHS') return regularDays.length > 0;
  if (packageType === 'ONE_DAY')
    return regularDays.some((day) => day.id === selectedDayId);
  if (month !== 1 && month !== 2) return false;
  if (packageType === 'ONE_MONTH') {
    return regularDays.some(
      (day) => new Date(day.date).getUTCMonth() + 1 === month
    );
  }
  const required = packageType === 'ONE_WEEK' ? 1 : 2;
  const uniqueWeeks = [...new Set(weekStarts)].sort();
  if (uniqueWeeks.length !== required || weekStarts.length !== required)
    return false;
  const available = new Set(
    regularDays.map((day) => mondayKey(new Date(day.date)))
  );
  if (uniqueWeeks.some((week) => !available.has(week))) return false;
  const wantedMonth =
    packageType === 'ONE_AND_HALF_MONTHS' ? (month === 1 ? 2 : 1) : month;
  if (
    uniqueWeeks.some(
      (week) => new Date(`${week}T00:00:00Z`).getUTCMonth() + 1 !== wantedMonth
    )
  )
    return false;
  return (
    packageType !== 'TWO_WEEKS' ||
    new Date(`${uniqueWeeks[1]}T00:00:00Z`).getTime() -
      new Date(`${uniqueWeeks[0]}T00:00:00Z`).getTime() ===
      7 * 24 * 60 * 60 * 1000
  );
}

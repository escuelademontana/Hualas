export const TRANSPORT_TIME_ZONE = 'America/Argentina/Buenos_Aires';
export const TRANSPORT_DEPARTURE_HOUR = 9;
export const TRANSPORT_RESERVATION_CUTOFF_HOUR = 19;

function dateKey(value: Date | string) {
  return typeof value === 'string'
    ? value.slice(0, 10)
    : value.toISOString().slice(0, 10);
}

function isValidDateKey(value: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const parsed = new Date(`${value}T00:00:00.000Z`);
  return (
    !Number.isNaN(parsed.getTime()) &&
    parsed.toISOString().slice(0, 10) === value
  );
}

function timeZoneOffsetAt(date: Date) {
  const offset = new Intl.DateTimeFormat('en-US', {
    timeZone: TRANSPORT_TIME_ZONE,
    timeZoneName: 'longOffset',
  })
    .formatToParts(date)
    .find((part) => part.type === 'timeZoneName')?.value;

  if (!offset || offset === 'GMT') return 0;
  const match = /^GMT([+-])(\d{2}):(\d{2})$/.exec(offset);
  if (!match) throw new Error(`Unsupported time-zone offset: ${offset}`);

  const minutes = Number(match[2]) * 60 + Number(match[3]);
  return (match[1] === '-' ? -minutes : minutes) * 60_000;
}

export function isTransportServiceWeekday(value: Date | string) {
  const [year, month, day] = dateKey(value).split('-').map(Number);
  const weekday = new Date(Date.UTC(year, month - 1, day)).getUTCDay();
  return weekday >= 1 && weekday <= 4;
}

export function isValidTransportWeek(
  startsAt: string,
  endsAt: string,
  serviceDays: string[]
) {
  const startDate = startsAt.slice(0, 10);
  const endDate = endsAt.slice(0, 10);
  if (!isValidDateKey(startDate) || !isValidDateKey(endDate)) return false;
  const [startYear, startMonth, startDay] = startDate.split('-').map(Number);
  const [endYear, endMonth, endDay] = endDate.split('-').map(Number);
  const startWeekday = new Date(
    Date.UTC(startYear, startMonth - 1, startDay)
  ).getUTCDay();
  const endWeekday = new Date(
    Date.UTC(endYear, endMonth - 1, endDay)
  ).getUTCDay();

  return (
    startWeekday === 1 &&
    endWeekday === 4 &&
    serviceDays.length === 4 &&
    new Set(serviceDays).size === serviceDays.length &&
    serviceDays.every(
      (date) =>
        isValidDateKey(date) &&
        date >= startDate &&
        date <= endDate &&
        isTransportServiceWeekday(date)
    )
  );
}

export function getTransportDepartureAt(value: Date | string) {
  const [year, month, day] = dateKey(value).split('-').map(Number);
  const localTimeAsUtc = Date.UTC(
    year,
    month - 1,
    day,
    TRANSPORT_DEPARTURE_HOUR
  );
  const offset = timeZoneOffsetAt(new Date(localTimeAsUtc));
  return new Date(localTimeAsUtc - offset);
}

export function getTransportReservationDeadline(value: Date | string) {
  const [year, month, day] = dateKey(value).split('-').map(Number);
  const previousDayAtCutoffAsUtc = Date.UTC(
    year,
    month - 1,
    day - 1,
    TRANSPORT_RESERVATION_CUTOFF_HOUR
  );
  const offset = timeZoneOffsetAt(new Date(previousDayAtCutoffAsUtc));
  return new Date(previousDayAtCutoffAsUtc - offset);
}

export function isTransportReservationOpen(
  value: Date | string,
  now = new Date()
) {
  return now.getTime() < getTransportReservationDeadline(value).getTime();
}

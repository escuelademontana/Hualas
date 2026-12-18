import {
  getTransportDepartureAt,
  getTransportReservationDeadline,
  isTransportReservationOpen,
  isTransportServiceWeekday,
  isValidTransportWeek,
} from '../schedule';

describe('transport schedule', () => {
  it('sets Monday departure to 9:00 in Buenos Aires and closes bookings Sunday at 19:00', () => {
    const departure = getTransportDepartureAt('2026-12-07');
    const deadline = getTransportReservationDeadline('2026-12-07');

    expect(departure.toISOString()).toBe('2026-12-07T12:00:00.000Z');
    expect(deadline.toISOString()).toBe('2026-12-06T22:00:00.000Z');
    expect(
      isTransportReservationOpen('2026-12-07', new Date(deadline.getTime() - 1))
    ).toBe(true);
    expect(isTransportReservationOpen('2026-12-07', deadline)).toBe(false);
    expect(
      isTransportReservationOpen('2026-12-07', new Date(deadline.getTime() + 1))
    ).toBe(false);
  });

  it('allows transport only Monday through Thursday', () => {
    expect(isTransportServiceWeekday('2026-12-07')).toBe(true);
    expect(isTransportServiceWeekday('2026-12-10')).toBe(true);
    expect(isTransportServiceWeekday('2026-12-11')).toBe(false);
    expect(isTransportServiceWeekday('2026-12-12')).toBe(false);
  });

  it('accepts all four Monday-to-Thursday days and rejects incomplete weeks, invalid dates, or weekends', () => {
    expect(
      isValidTransportWeek(
        '2026-12-07T03:00:00.000Z',
        '2026-12-10T03:00:00.000Z',
        ['2026-12-07', '2026-12-08', '2026-12-09', '2026-12-10']
      )
    ).toBe(true);
    expect(
      isValidTransportWeek(
        '2026-12-07T03:00:00.000Z',
        '2026-12-10T03:00:00.000Z',
        ['2026-12-07']
      )
    ).toBe(false);
    expect(
      isValidTransportWeek(
        '2026-02-30T00:00:00.000Z',
        '2026-03-05T00:00:00.000Z',
        ['2026-03-02']
      )
    ).toBe(false);
    expect(
      isValidTransportWeek(
        '2026-12-07T00:00:00.000Z',
        '2026-12-10T00:00:00.000Z',
        ['2026-12-12']
      )
    ).toBe(false);
  });
});

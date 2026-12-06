export type PriceDay = {
  id: string;
  date: string;
  dailyPrice: number;
  fourDayPrice: number;
  periodId?: string;
};

export function priceSelectedDays(
  days: PriceDay[],
  directionsByDay: Map<string, number>
) {
  const selected = days
    .filter((day) => directionsByDay.has(day.id))
    .sort((a, b) => a.date.localeCompare(b.date));
  const prices = new Map<string, number>();
  let index = 0;
  while (index < selected.length) {
    let end = index + 1;
    while (
      end < selected.length &&
      selected[end].periodId === selected[end - 1].periodId &&
      new Date(`${selected[end].date}T00:00:00Z`).getTime() -
        new Date(`${selected[end - 1].date}T00:00:00Z`).getTime() ===
        86_400_000
    )
      end += 1;

    let cursor = index;
    while (cursor + 3 < end) {
      const bundle = selected.slice(cursor, cursor + 4);
      const bundlePrice = bundle[0].fourDayPrice;
      bundle.forEach((day) => prices.set(day.id, Math.floor(bundlePrice / 4)));
      cursor += 4;
    }
    while (cursor < end) {
      prices.set(selected[cursor].id, selected[cursor].dailyPrice);
      cursor += 1;
    }
    index = end;
  }

  return selected.flatMap((day) => {
    const count = directionsByDay.get(day.id) ?? 0;
    const total = prices.get(day.id) ?? day.dailyPrice;
    const tripTotal = count === 1 ? Math.floor(total / 2) : total;
    const base = Math.floor(tripTotal / count);
    let remainder = tripTotal - base * count;
    return Array.from({ length: count }, () => {
      const amount = base + (remainder > 0 ? 1 : 0);
      remainder -= remainder > 0 ? 1 : 0;
      return { serviceDayId: day.id, price: amount };
    });
  });
}

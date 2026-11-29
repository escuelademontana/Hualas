export type TransportVanSeats = 15 | 19;

export type TransportFleetPlan = {
  passengers: number;
  vans: TransportVanSeats[];
  capacity: number;
  seatsAvailable: number;
};

/** Pick the smallest 15/19-seat fleet that carries the current passenger count. */
export function getTransportFleetPlan(passengers: number): TransportFleetPlan {
  const count = Math.max(0, Math.floor(passengers));
  if (count === 0)
    return { passengers: 0, vans: [], capacity: 0, seatsAvailable: 0 };

  const vanCount = Math.ceil(count / 19);
  const nineteenSeatVans = Math.min(
    vanCount,
    Math.max(0, Math.ceil((count - vanCount * 15) / 4))
  );
  const fifteenSeatVans = vanCount - nineteenSeatVans;
  const vans: TransportVanSeats[] = [
    ...Array<TransportVanSeats>(fifteenSeatVans).fill(15),
    ...Array<TransportVanSeats>(nineteenSeatVans).fill(19),
  ];
  const capacity = vans.reduce((total, seats) => total + seats, 0);

  return {
    passengers: count,
    vans,
    capacity,
    seatsAvailable: capacity - count,
  };
}

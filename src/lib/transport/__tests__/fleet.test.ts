import { getTransportFleetPlan } from '../fleet';

describe('getTransportFleetPlan', () => {
  it.each([
    [0, [], 0],
    [1, [15], 15],
    [15, [15], 15],
    [16, [19], 19],
    [19, [19], 19],
    [20, [15, 15], 30],
    [31, [15, 19], 34],
    [38, [19, 19], 38],
    [58, [15, 15, 15, 15], 60],
  ])('plans %i passengers', (passengers, vans, capacity) => {
    expect(getTransportFleetPlan(passengers)).toMatchObject({
      passengers,
      vans,
      capacity,
      seatsAvailable: capacity - (passengers as number),
    });
  });
});

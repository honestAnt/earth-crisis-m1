// z is the south face of a solid platform, height is the deck elevation.
export type Ladder = { x: number; z: number; height: number }
export const depotLadders = [-12, 12].map((x) => ({ x, z: 30, height: 2.8 }))
export const yardLadders = [-9, 9].map((x) => ({ x, z: 4, height: 4 }))

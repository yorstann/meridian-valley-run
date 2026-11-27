// Meridian Valley Run — tuning and place data.
// One deep valley runs north to the sea: Mount Meridian stands at its head,
// a river winds down its floor, and three airfields share the valley floor.
// Every place the tower names is a place you can see, land on, and read.
export const PLACES = {
  valley: 'Meridian Valley',
  route: 'Meridian Valley — Runway 09, North Field',
  mountain: 'Mount Meridian',
  gate: 'Meridian Gate',
  river: 'Meridian River',
  fields: [
    { key: 'meridian', name: 'Meridian Field', short: 'MERIDIAN FIELD', rwy: 'RWY 09', pos: [0, 1180], heading: 90 },
    { key: 'north', name: 'North Field', short: 'NORTH FIELD', rwy: 'RWY 09', pos: [60, -620], heading: 90 },
    { key: 'far', name: 'Far Strip', short: 'FAR STRIP', rwy: 'RWY 27', pos: [-140, -1680], heading: 270 },
  ],
  villages: [
    { name: 'Riverside', pos: [150, 420] },
    { name: 'Pine Hollow', pos: [-190, -240] },
    { name: 'Gate Village', pos: [120, -1420] },
  ],
};

// Valley geometry, in metres. North is -z, the sea opens to the south.
export const VALLEY = {
  seed: 7,
  waterLevel: -1.5,
  floorHalf: 330, // valley floor half-width
  wallStart: 410, // where the side walls begin to rise
  wallTop: 1020, // where the walls crest
  mountain: { x: 0, z: -2350, r: 730, peak: 520, snow: 250 },
  seaZ: 1650, // south of here the valley opens to the sea
  length: 4200,
};

// The jet. Arcade handling with real trade-offs: throttle and turn
// discipline pay, speed bleeds in a hard turn, and a heavy load stalls early.
export const PLANE = {
  maxSpeed: 96,
  cruise: 46,
  takeoff: 26,
  accel: 44,
  drag: 5,
  speedDrag: 0.05,
  turnRate: 0.85,
  pitchRate: 1.15,
  maxRoll: 0.95,
  maxPitch: 0.5,
  fuelDrain: 0.75,
  fuelMax: 100,
  stallSpeed: 22,
  waterWeight: 6, // extra stall speed while carrying a full water tank
};

export const RINGS = { radius: 13, score: 150, fuelScore: 50, fuelGain: 60 };
export const FIRE = { count: 3, score: 250 };
export const SUPPLY = { parcels: 4, zones: 4 };
export const GRADES = { perfect: 400, good: 200, rough: 50 };
export const SHOP = {
  tankCost: [150, 250],
  tankMax: [100, 125, 150],
  engineCost: [200, 350],
  engineBoost: [0, 0.12, 0.25],
  handlingCost: [150, 300],
  handlingBoost: [0, 0.15, 0.3],
};
export const LIVES = 3;

// Golden-hour light. The sun sits low in the west so the chase view flies
// into the glow and the valley walls throw long shade.
export const LIGHT = {
  sunDir: [-0.62, 0.34, -0.42],
  skyTop: [0.42, 0.32, 0.55],
  skyHorizon: [1.0, 0.62, 0.34],
  sunColor: [1.0, 0.78, 0.45],
  fogColor: [0.94, 0.66, 0.42],
  fogNear: 500,
  fogFar: 3400,
};

// Five missions, one valley. Each has its own goal, its own weather, and
// its own payoff line on the completion banner.
export const MISSIONS = [
  {
    id: 'rings',
    name: 'Golden Hour Run',
    blurb: 'Thread six rings down Meridian Valley before the light goes.',
    weather: 'golden',
    time: '18:40',
    payoff: 'Six rings, one valley, light to spare.',
  },
  {
    id: 'fire',
    name: 'Fire Bomber',
    blurb: 'Three fires burn on the east wall. Scoop the river, douse them all.',
    weather: 'smoke',
    time: '17:55',
    payoff: 'East wall safe — the valley breathes again.',
  },
  {
    id: 'supply',
    name: 'Supply Drop',
    blurb: 'Four parcels for four drop zones. Close counts — dead centre pays.',
    weather: 'golden',
    time: '16:20',
    payoff: 'Every parcel home, every village fed.',
  },
  {
    id: 'courier',
    name: 'Crosswind Courier',
    blurb: 'Dusk mail run to North Field. A crosswind is waiting. Land it clean.',
    weather: 'dusk',
    time: '19:05',
    payoff: 'Mail on the ground at North Field, wind and all.',
  },
  {
    id: 'rescue',
    name: 'Night Mail & Rescue',
    blurb: 'Rain over Far Strip. Land, pick up the stranded hiker, get out.',
    weather: 'rain',
    time: '22:30',
    payoff: 'Hiker aboard. Far Strip behind you, lights ahead.',
  },
];

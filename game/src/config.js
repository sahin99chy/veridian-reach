// STARFALL SURVEY — tuning bible.
// Every number the game runs on lives in this one file: the size of the Reach,
// the ship, the economy, the worlds, the hidden sites, the belts, and the look.
// Nothing else in the game hardcodes a balance value; it all reads from here.
//
// Look (UI UX Pro Max, HUD / Sci-Fi FUI pattern): a deep-space field that is
// never a flat slab of navy, gold and teal accents, system type only (no remote
// fonts — the game loads nothing over the network).

export const STEP = 1 / 60;
export const BEST_KEY = 'starfall-survey-best';

// The Reach spans 4200 units on each axis, centred on the star VERIDIAN.
export const WORLD_HALF = 2100;
export const STAR_RADIUS = 150;
export const STAR_HEAT_RADIUS = 260;
export const STAR_HEAT_DPS = 14;

// The survey window: five minutes from launch to close.
export const SURVEY_SECONDS = 300;

// Kestrel, the survey ship. Fuel, hull and scan numbers are the game's economy:
// thrust is cheap enough to fly with, expensive enough that a route is a choice.
export const SHIP = {
  radius: 14,
  thrust: 260,
  turnRate: 3.4,
  brake: 200,
  maxSpeed: 420,
  fuelMax: 150,
  fuelBurnThrust: 1.5,
  fuelBurnBrake: 1,
  hullMax: 100,
  refuelRate: 30,
  refuelRadius: 110,
  scanRange: 150,
  scanSeconds: 4,
};

// HELIOS GATE, home station and the only refuelling point in the Reach.
export const STATION = { x: 0, y: -340, radius: 34 };

// The eight worlds. `orbit` is the fixed distance from VERIDIAN; the angle is
// rolled from the seed when the map is built. `scanValue` is the base score for
// charting the world; the ore and data it yields add to that.
export const PLANETS = [
  { name: 'THESIA', orbit: 520, radius: 46, color: '#c98a4b', glow: '#e8a85c', ore: 30, data: 10, scanValue: 100, blurb: 'Dust plains, rich iron ore.' },
  { name: 'VELMORA', orbit: 820, radius: 58, color: '#d9b06a', glow: '#f0c078', ore: 45, data: 20, scanValue: 120, blurb: 'Dune seas, old riverbeds.' },
  { name: 'KORRATH', orbit: 1120, radius: 52, color: '#b8452e', glow: '#e05a38', ore: 70, data: 15, scanValue: 140, blurb: 'Volcanic, veins of rare metal.' },
  { name: 'LYSSARA', orbit: 1420, radius: 64, color: '#3e8fb0', glow: '#5fb8d9', ore: 20, data: 60, scanValue: 160, blurb: 'Ocean world, signals in the deep.' },
  { name: 'DRAKHAR', orbit: 1720, radius: 78, color: '#8a6fb8', glow: '#a885d9', ore: 40, data: 40, scanValue: 180, blurb: 'Gas giant, harvestable hydrogen.' },
  { name: 'NYX PRIME', orbit: 1920, radius: 50, color: '#9fb8d9', glow: '#c2d6ee', ore: 25, data: 50, scanValue: 200, blurb: 'Ice world, something frozen in.' },
  { name: 'SOLENNE', orbit: 2060, radius: 66, color: '#d9a03e', glow: '#f2bc55', ore: 80, data: 30, scanValue: 220, blurb: 'Ringed giant, dense ore fields.' },
  { name: 'THE HOLLOW', orbit: 1980, radius: 44, color: '#6b6b7a', glow: '#8a8a9c', ore: 10, data: 90, scanValue: 240, blurb: 'Dead world, a signal that should not be there.' },
];

// The three hidden sites. Each one is pointed to by scanning one named world,
// and each holds an artifact that changes how the ship flies.
export const SITES = [
  { name: 'DERELICT STATION', orbit: 1580, radius: 26, leadFrom: 'LYSSARA', bonus: 'EFFICIENT THRUSTERS', bonusText: 'Fuel burn -20%', artifactValue: 250 },
  { name: 'ANCIENT BEACON', orbit: 1980, radius: 22, leadFrom: 'NYX PRIME', bonus: 'LONG-RANGE SCANNER', bonusText: 'Scan range +60', artifactValue: 250 },
  { name: 'CRASHED PROBE', orbit: 1240, radius: 20, leadFrom: 'KORRATH', bonus: 'REINFORCED HULL', bonusText: 'Hull +40, repairs on pickup', artifactValue: 250 },
];

// Two rings of drifting rock. A big rock is a hazard; a small one is ore, or a
// fuel cell often enough to matter.
export const BELTS = [
  { inner: 950, outer: 1280, count: 30 },
  { inner: 1800, outer: 2120, count: 34 },
];
export const ASTEROID = {
  bigRadiusMin: 16,
  bigRadiusMax: 30,
  smallRadius: 9,
  damage: 10,
  oreValue: 5,
  oreScore: 5,
  fuelValue: 25,
  fuelScore: 10,
  fuelChance: 0.35,
  driftMax: 14,
};

// Loose ore and fuel cells drift toward the ship when it comes close.
export const PICKUP = { radius: 10, magnetRadius: 90, magnetPull: 220 };

// What each kind of find is worth.
export const SCORE = {
  scanBase: 100,
  discovery: 150,
  artifact: 250,
  ore: 5,
  fuelCell: 10,
  rescue: -50,
};

// The look: near-black field, purple / teal / magenta nebulae at low alpha,
// gold + teal accents, a warm star. No flat navy anywhere.
export const PALETTE = {
  spaceTop: '#04050a',
  spaceBottom: '#0a0d1a',
  nebulaPurple: 'rgba(88, 60, 160, 0.20)',
  nebulaTeal: 'rgba(32, 120, 130, 0.16)',
  nebulaMagenta: 'rgba(150, 50, 110, 0.12)',
  starWhite: '#ffffff',
  starWarm: '#ffe9c4',
  starCool: '#bcd6ff',
  shipHull: '#e8e8ee',
  shipStripe: '#f2b13c',
  shipGlow: '#39c5d8',
  thrustFlame: '#ffb347',
  thrustCore: '#fff3c4',
  hudPanel: 'rgba(6, 10, 18, 0.72)',
  hudBorder: 'rgba(120, 180, 220, 0.28)',
  hudText: '#dfe9f5',
  hudDim: '#8fa3bd',
  hudGold: '#f2b13c',
  hudTeal: '#39c5d8',
  hudDanger: '#ff5a4e',
  hudGood: '#7ee081',
  logText: '#c8d6e8',
  scanRing: '#39c5d8',
  navLine: 'rgba(242, 177, 60, 0.55)',
};

// Screen-space layout numbers for the HUD.
export const VIEW = {
  minimapSize: 168,
  minimapMargin: 16,
  logMax: 6,
  logPanelWidth: 300,
};

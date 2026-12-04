// The screenshot scenes behind ?shot=start|play|discovery|end. Each one plays
// the real rules forward from a fresh world for a fixed number of steps, steered
// by a small autopilot (turn toward the target, thrust when lined up, brake when
// close, refuel when low), so the frame is what a real game looks like — and the
// same seed always gives the same frame.
import { SHIP, STATION } from './config.js';
import { EVENT_OVER } from './world.js';
import { SCREEN_OVER, SCREEN_PLAY, SCREEN_TITLE } from './render.js';

const START_SECONDS = 6;
const PLAY_SECONDS = 34;
const DISCOVERY_LIMIT_SECONDS = 240;
const END_LIMIT_SECONDS = 320;
const STEP = 1 / 60;

function angleDiff(a, b) {
  let d = a - b;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return d;
}

/**
 * Steer the ship toward a point and stop at `standoff` from it. Returns
 * { thrust, turn, brake }: turn toward the target, thrust when roughly lined up,
 * and brake when the ship is moving faster than the approach allows. The allowed
 * approach speed shrinks as the target gets closer, so the ship can actually
 * stop on it instead of orbiting it.
 */
function steerTo(ship, tx, ty, standoff) {
  const dx = tx - ship.x;
  const dy = ty - ship.y;
  const dist = Math.hypot(dx, dy);
  const speed = Math.hypot(ship.vx, ship.vy);
  const desired = Math.atan2(dy, dx);
  const diff = angleDiff(desired, ship.angle);
  const turn = Math.abs(diff) > 0.12 ? Math.sign(diff) : 0;
  let thrust = 0;
  let brake = 0;
  const approach = Math.min(320, Math.max(50, (dist - standoff) * 0.9));
  if (speed > approach) {
    brake = 1;
  } else if (dist > standoff) {
    if (Math.abs(diff) < 0.6) thrust = 1;
  } else if (speed > 25) {
    brake = 1;
  }
  return { thrust, turn, brake };
}

/**
 * Where the autopilot wants to go next: a revealed site first, then the nearest
 * unscanned planet, then the station when the tanks run low. The target is picked
 * before any hazard avoidance, so a rock sitting next to a site cannot push the
 * ship away from the prize; dodging only steers the ship while it is still far
 * from that target.
 */
export function createAutopilot() {
  let refueling = false;
  return function autopilot(state, world) {
    const ship = state.ship;
    let tx;
    let ty;
    let standoff;
    const stationD = Math.hypot(ship.x - STATION.x, ship.y - STATION.y);
    if (refueling) {
      if (ship.fuel >= 140) refueling = false;
      else {
        tx = STATION.x;
        ty = STATION.y;
        standoff = STATION.radius + 40;
      }
    }
    if (tx === undefined && ship.fuel < 70) {
      refueling = true;
      tx = STATION.x;
      ty = STATION.y;
      standoff = STATION.radius + 40;
    }
    if (tx === undefined) {
      for (const s of state.sites) {
        if (s.revealed && !s.collected) {
          tx = s.x;
          ty = s.y;
          standoff = 40;
          break;
        }
      }
    }
    if (tx === undefined) {
      const planet = world.nearestUnscannedPlanet();
      if (planet) {
        const dx = ship.x - planet.x;
        const dy = ship.y - planet.y;
        const d = Math.hypot(dx, dy) || 1;
        const so = planet.radius + 70;
        tx = planet.x + (dx / d) * so;
        ty = planet.y + (dy / d) * so;
        standoff = 30;
      }
    }
    if (tx === undefined) {
      tx = STATION.x;
      ty = STATION.y;
      standoff = STATION.radius + 40;
    }
    const targetD = Math.hypot(ship.x - tx, ship.y - ty);
    // Committed to the final approach: steer straight at the target, no dodging.
    if (targetD < 200) return steerTo(ship, tx, ty, standoff);
    // Keep clear of the star: its corona burns. The station sits just outside
    // this radius, so the ship can still refuel.
    const starD = Math.hypot(ship.x, ship.y);
    if (starD < 300) {
      const awayX = ship.x + (ship.x / (starD || 1)) * 320;
      const awayY = ship.y + (ship.y / (starD || 1)) * 320;
      return steerTo(ship, awayX, awayY, 0);
    }
    // Dodge big rocks: if one is close, steer away from it.
    let nearestRock = null;
    let nearestD = 90;
    for (const a of state.asteroids) {
      if (!a.active || !a.big) continue;
      const d = Math.hypot(ship.x - a.x, ship.y - a.y);
      if (d < nearestD) {
        nearestD = d;
        nearestRock = a;
      }
    }
    if (nearestRock) {
      const awayX = ship.x + ((ship.x - nearestRock.x) / (nearestD || 1)) * 220;
      const awayY = ship.y + ((ship.y - nearestRock.y) / (nearestD || 1)) * 220;
      return steerTo(ship, awayX, awayY, 0);
    }
    // At the station and refueling: hold still.
    if (refueling && stationD <= STATION.radius + 60) return { thrust: 0, turn: 0, brake: 0 };
    return steerTo(ship, tx, ty, standoff);
  };
}

/**
 * Set `world` to the named scene (start, play, discovery or end; any other name
 * is start) and return the screen to draw over it and the best score to show.
 */
export function stageShot(name, world) {
  world.reset();
  const state = world.state;
  const autopilot = createAutopilot();
  if (name !== 'play' && name !== 'discovery' && name !== 'end') {
    for (let i = 0; i < START_SECONDS / STEP; i += 1) {
      world.step(STEP, { thrust: 0, turn: 0, brake: 0 });
    }
    return { screen: SCREEN_TITLE, best: 0 };
  }
  if (name === 'play') {
    for (let i = 0; i < PLAY_SECONDS / STEP; i += 1) {
      if (world.step(STEP, autopilot(state, world)) & EVENT_OVER) break;
    }
    return { screen: SCREEN_PLAY, best: state.score };
  }
  if (name === 'discovery') {
    for (let i = 0; i < DISCOVERY_LIMIT_SECONDS / STEP; i += 1) {
      const events = world.step(STEP, autopilot(state, world));
      if (events & EVENT_OVER) break;
      // Stop on the artifact moment: the slam is up and the frame shows it.
      if (state.artifacts.length > 0) break;
    }
    return { screen: SCREEN_PLAY, best: state.score };
  }
  // end: play until the survey closes, so the frame is a real final score.
  for (let i = 0; i < END_LIMIT_SECONDS / STEP; i += 1) {
    if (world.step(STEP, autopilot(state, world)) & EVENT_OVER) break;
  }
  return { screen: state.over ? SCREEN_OVER : SCREEN_PLAY, best: state.score };
}

// The ship's thrust constant, for the autopilot's speed sense.
export const SHIP_THRUST = SHIP.thrust;

// STARFALL SURVEY — the rules and the state, and nothing else.
// No drawing, no browser, no sound in here. createWorld builds the Reach,
// step() moves it one fixed step and reports what happened as bit flags, and the
// caller reacts to those flags. The world never allocates after creation: the
// particle pool lives outside it and the log is capped, so a long game stays flat.
import {
  ASTEROID, BELTS, PLANETS, SCORE, SHIP, SITES, STATION,
  STAR_HEAT_DPS, STAR_HEAT_RADIUS, SURVEY_SECONDS, WORLD_HALF,
} from './config.js';
import { range } from './random.js';

// What step() can report, as bit flags.
export const EVENT_SCAN = 1;
export const EVENT_DISCOVERY = 2;
export const EVENT_ARTIFACT = 4;
export const EVENT_HIT = 8;
export const EVENT_PICKUP = 16;
export const EVENT_OVER = 32;
export const EVENT_FUEL_EMPTY = 64;

function distance(ax, ay, bx, by) {
  const dx = ax - bx;
  const dy = ay - by;
  return Math.sqrt(dx * dx + dy * dy);
}

function wrapCoord(value) {
  if (value < -WORLD_HALF) return WORLD_HALF;
  if (value > WORLD_HALF) return -WORLD_HALF;
  return value;
}

export function createWorld(random) {
  // Worlds: one seeded angle on each fixed orbit, so a seed builds one fixed map.
  const planets = PLANETS.map((def) => {
    const angle = random() * Math.PI * 2;
    return {
      ...def,
      x: Math.cos(angle) * def.orbit,
      y: Math.sin(angle) * def.orbit,
      scanned: false,
      scanProgress: 0,
      angle,
    };
  });

  // Hidden sites: seeded angles on their own orbits, dark until a scan points
  // at them.
  const sites = SITES.map((def) => {
    const angle = random() * Math.PI * 2;
    return {
      ...def,
      x: Math.cos(angle) * def.orbit,
      y: Math.sin(angle) * def.orbit,
      revealed: false,
      collected: false,
      angle,
    };
  });

  // Two belts of drifting rock. A big rock is a hazard; a small one is ore, or
  // a fuel cell often enough to matter. The draws happen in a fixed order per
  // rock (angle, orbit, size class, drift, size or fuel, spin, seed) so a seed
  // always builds the same belt.
  const asteroids = [];
  for (const belt of BELTS) {
    for (let i = 0; i < belt.count; i += 1) {
      const angle = random() * Math.PI * 2;
      const orbit = range(random, belt.inner, belt.outer);
      const big = random() < 0.35;
      const vx = range(random, -ASTEROID.driftMax, ASTEROID.driftMax);
      const vy = range(random, -ASTEROID.driftMax, ASTEROID.driftMax);
      const radius = big
        ? range(random, ASTEROID.bigRadiusMin, ASTEROID.bigRadiusMax)
        : ASTEROID.smallRadius;
      const fuel = !big && random() < ASTEROID.fuelChance;
      const spin = range(random, -1, 1);
      const seed = random() * Math.PI * 2;
      asteroids.push({
        x: Math.cos(angle) * orbit,
        y: Math.sin(angle) * orbit,
        vx,
        vy,
        radius,
        big,
        fuel,
        active: true,
        spin,
        seed,
      });
    }
  }

  const ship = {
    x: STATION.x,
    y: STATION.y - STATION.radius - 40,
    vx: 0,
    vy: 0,
    angle: -Math.PI / 2,
    fuel: SHIP.fuelMax,
    hull: SHIP.hullMax,
    invulnerable: 0,
    thrusting: false,
  };

  const state = {
    ship,
    planets,
    sites,
    asteroids,
    score: 0,
    ore: 0,
    data: 0,
    artifacts: [],
    scannedCount: 0,
    timeLeft: SURVEY_SECONDS,
    elapsed: 0,
    log: [],
    navTarget: null,
    scanning: null,
    slam: null,
    over: false,
    won: false,
    overReason: '',
    fuelBurnMul: 1,
    scanRangeBonus: 0,
    fuelEmptyAnnounced: false,
  };

  function log(text) {
    state.log.push({ t: state.elapsed, text });
    if (state.log.length > 40) state.log.shift();
  }

  function slam(text, seconds) {
    state.slam = { text, until: state.elapsed + seconds };
  }

  function reset() {
    ship.x = STATION.x;
    ship.y = STATION.y - STATION.radius - 40;
    ship.vx = 0;
    ship.vy = 0;
    ship.angle = -Math.PI / 2;
    ship.fuel = SHIP.fuelMax;
    ship.hull = SHIP.hullMax;
    ship.invulnerable = 0;
    ship.thrusting = false;
    for (const p of planets) {
      p.scanned = false;
      p.scanProgress = 0;
    }
    for (const s of sites) {
      s.revealed = false;
      s.collected = false;
    }
    for (const a of asteroids) a.active = true;
    state.score = 0;
    state.ore = 0;
    state.data = 0;
    state.artifacts = [];
    state.scannedCount = 0;
    state.timeLeft = SURVEY_SECONDS;
    state.elapsed = 0;
    state.log = [];
    state.navTarget = null;
    state.scanning = null;
    state.slam = null;
    state.over = false;
    state.won = false;
    state.overReason = '';
    state.fuelBurnMul = 1;
    state.scanRangeBonus = 0;
    state.fuelEmptyAnnounced = false;
    log('Survey launched from HELIOS GATE. Chart the Reach.');
    log('Scan all 8 planets before the window closes.');
  }

  function setNavTarget(x, y, label) {
    state.navTarget = { x, y, label };
  }

  function clearNavTarget() {
    state.navTarget = null;
  }

  function nearestUnscannedPlanet() {
    let best = null;
    let bestD = Infinity;
    for (const p of planets) {
      if (p.scanned) continue;
      const d = distance(ship.x, ship.y, p.x, p.y);
      if (d < bestD) {
        bestD = d;
        best = p;
      }
    }
    return best;
  }

  function applyArtifactBonus(site) {
    if (site.bonus === 'EFFICIENT THRUSTERS') state.fuelBurnMul = 0.8;
    else if (site.bonus === 'LONG-RANGE SCANNER') state.scanRangeBonus = 60;
    else if (site.bonus === 'REINFORCED HULL') ship.hull = Math.min(SHIP.hullMax, ship.hull + 40);
  }

  function endSurvey(won, reason) {
    state.over = true;
    state.won = won;
    state.overReason = reason;
  }

  /**
   * One fixed step. `input` is { thrust: 0|1, turn: -1|0|1, brake: 0|1 }.
   * Returns bit flags of what happened this step.
   */
  function step(dt, input) {
    if (state.over) return 0;
    let events = 0;
    state.elapsed += dt;
    state.timeLeft = Math.max(0, state.timeLeft - dt);
    if (ship.invulnerable > 0) ship.invulnerable = Math.max(0, ship.invulnerable - dt);

    // Steering: turn first, then thrust along the nose. Fuel gates both burns.
    ship.angle += input.turn * SHIP.turnRate * dt;
    const canBurn = ship.fuel > 0;
    ship.thrusting = false;
    if (input.thrust && canBurn) {
      ship.vx += Math.cos(ship.angle) * SHIP.thrust * dt;
      ship.vy += Math.sin(ship.angle) * SHIP.thrust * dt;
      ship.fuel = Math.max(0, ship.fuel - SHIP.fuelBurnThrust * state.fuelBurnMul * dt);
      ship.thrusting = true;
    }
    if (input.brake && canBurn) {
      const speed = Math.hypot(ship.vx, ship.vy);
      if (speed > 1) {
        const cut = Math.min(speed, SHIP.brake * dt);
        ship.vx -= (ship.vx / speed) * cut;
        ship.vy -= (ship.vy / speed) * cut;
      }
      ship.fuel = Math.max(0, ship.fuel - SHIP.fuelBurnBrake * state.fuelBurnMul * dt);
    }
    if (ship.fuel <= 0 && !state.fuelEmptyAnnounced) {
      state.fuelEmptyAnnounced = true;
      log('Fuel empty. Drift to a fuel cell or the station.');
      events |= EVENT_FUEL_EMPTY;
    }
    if (ship.fuel > 1) state.fuelEmptyAnnounced = false;

    // A little drag, the speed cap, then move. The map wraps at its edge.
    ship.vx *= 1 - 0.05 * dt;
    ship.vy *= 1 - 0.05 * dt;
    const speed = Math.hypot(ship.vx, ship.vy);
    if (speed > SHIP.maxSpeed) {
      ship.vx = (ship.vx / speed) * SHIP.maxSpeed;
      ship.vy = (ship.vy / speed) * SHIP.maxSpeed;
    }
    ship.x += ship.vx * dt;
    ship.y += ship.vy * dt;
    ship.x = wrapCoord(ship.x);
    ship.y = wrapCoord(ship.y);

    // VERIDIAN burns: fly inside the corona and the hull takes heat.
    const starD = Math.hypot(ship.x, ship.y);
    if (starD < STAR_HEAT_RADIUS && ship.invulnerable === 0) {
      ship.hull -= STAR_HEAT_DPS * dt;
      if (ship.hull <= 0) {
        ship.hull = 0;
        endSurvey(false, 'SHIP LOST — burned up in the corona of VERIDIAN.');
        log('Hull failure. The ship is lost to the star.');
        return events | EVENT_OVER;
      }
    }

    // HELIOS GATE refuels any ship that comes alongside.
    if (distance(ship.x, ship.y, STATION.x, STATION.y) < STATION.radius + SHIP.refuelRadius) {
      ship.fuel = Math.min(SHIP.fuelMax, ship.fuel + SHIP.refuelRate * dt);
    }

    // The belts drift, wrap, and meet the ship.
    for (const a of asteroids) {
      if (!a.active) continue;
      a.x += a.vx * dt;
      a.y += a.vy * dt;
      a.x = wrapCoord(a.x);
      a.y = wrapCoord(a.y);
      const d = distance(ship.x, ship.y, a.x, a.y);
      if (a.big) {
        if (d < a.radius + SHIP.radius && ship.invulnerable === 0) {
          ship.hull -= ASTEROID.damage;
          ship.invulnerable = 2;
          // The impact knocks the ship clear of the rock.
          const nx = (ship.x - a.x) / (d || 1);
          const ny = (ship.y - a.y) / (d || 1);
          ship.vx += nx * 160;
          ship.vy += ny * 160;
          events |= EVENT_HIT;
          log(`Hull hit by an asteroid. -${ASTEROID.damage} hull.`);
          if (ship.hull <= 0) {
            ship.hull = 0;
            endSurvey(false, 'SHIP LOST — torn apart in the asteroid belt.');
            log('Hull failure. The ship is lost.');
            return events | EVENT_OVER;
          }
        }
      } else {
        // Small rocks drift toward the ship when it comes close, then get collected.
        if (d < 90) {
          const pull = 220 * dt;
          const nx = (ship.x - a.x) / (d || 1);
          const ny = (ship.y - a.y) / (d || 1);
          a.x += nx * pull;
          a.y += ny * pull;
        }
        if (d < a.radius + SHIP.radius) {
          a.active = false;
          if (a.fuel) {
            ship.fuel = Math.min(SHIP.fuelMax, ship.fuel + ASTEROID.fuelValue);
            state.score += ASTEROID.fuelScore;
            events |= EVENT_PICKUP;
            log(`Fuel cell recovered. +${ASTEROID.fuelValue} fuel.`);
          } else {
            state.ore += ASTEROID.oreValue;
            state.score += ASTEROID.oreScore;
            events |= EVENT_PICKUP;
          }
        }
      }
    }

    // Scanning: hold inside a planet's scan range and the survey fills in.
    const scanRange = SHIP.scanRange + state.scanRangeBonus;
    let target = null;
    let targetD = Infinity;
    for (const p of planets) {
      if (p.scanned) continue;
      const d = distance(ship.x, ship.y, p.x, p.y) - p.radius;
      if (d < scanRange && d < targetD) {
        targetD = d;
        target = p;
      }
    }
    if (target) {
      state.scanning = target;
      target.scanProgress += dt;
      if (target.scanProgress >= SHIP.scanSeconds) {
        target.scanned = true;
        state.scannedCount += 1;
        const value = target.scanValue + target.ore * 2 + target.data * 3;
        state.score += value;
        state.ore += target.ore;
        state.data += target.data;
        events |= EVENT_SCAN;
        log(`Scanned ${target.name}: ${target.blurb} (+${value})`);
        slam(`${target.name} SURVEYED`, 2.2);
        // A scan can point at a hidden site.
        for (const s of sites) {
          if (!s.revealed && s.leadFrom === target.name) {
            s.revealed = true;
            state.score += SCORE.discovery;
            events |= EVENT_DISCOVERY;
            log(`Anomaly detected: ${s.name} in the outer dark. (+${SCORE.discovery})`);
            slam('ANOMALY DETECTED', 2.2);
          }
        }
        if (state.scannedCount === planets.length) {
          endSurvey(true, 'SURVEY COMPLETE — every world in the Reach is charted.');
          log('All 8 planets surveyed. The Reach is charted.');
          return events | EVENT_OVER;
        }
      }
    } else {
      state.scanning = null;
    }

    // Artifacts: fly to a revealed site and take what it holds.
    for (const s of sites) {
      if (!s.revealed || s.collected) continue;
      if (distance(ship.x, ship.y, s.x, s.y) < 70) {
        s.collected = true;
        state.artifacts.push(s.bonus);
        state.score += SCORE.artifact;
        applyArtifactBonus(s);
        events |= EVENT_ARTIFACT;
        log(`Artifact recovered: ${s.name}. ${s.bonus} — ${s.bonusText} (+${SCORE.artifact})`);
        slam('ARTIFACT FOUND', 2.6);
      }
    }

    // The window closes.
    if (state.timeLeft <= 0) {
      const won = state.scannedCount === planets.length;
      endSurvey(
        won,
        won
          ? 'SURVEY COMPLETE — every world in the Reach is charted.'
          : `SURVEY WINDOW CLOSED — ${state.scannedCount} of 8 worlds charted.`,
      );
      log('The survey window has closed.');
      return events | EVENT_OVER;
    }
    return events;
  }

  reset();
  return {
    state,
    reset,
    step,
    setNavTarget,
    clearNavTarget,
    nearestUnscannedPlanet,
  };
}

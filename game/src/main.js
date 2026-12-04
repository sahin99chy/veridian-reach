// Boot and the one loop: input is read every frame, the world advances in fixed
// 1/60 s steps (several in a slow frame, none in a fast one), and the renderer
// paints what is there. The game moves between four screens: title, play, paused
// and game over. A mouse click sets a navigation target; the log and the minimap
// show the map.
//
// ?seed=N fixes the star system. ?shot=start|play|discovery|end (with &seed=N)
// stages that scene instead of running the loop, paints it twice and sets
// window.__shotReady for a screenshot.
import { BEST_KEY, STEP } from './config.js';
import { createRandom } from './random.js';
import { createWorld, EVENT_ARTIFACT, EVENT_DISCOVERY, EVENT_HIT, EVENT_PICKUP, EVENT_SCAN } from './world.js';
import { ACTION_CONFIRM, ACTION_MUTE, ACTION_PAUSE, createInput } from './input.js';
import { createParticles } from './particles.js';
import { createSound } from './sound.js';
import { createRenderer, SCREEN_OVER, SCREEN_PAUSED, SCREEN_PLAY, SCREEN_TITLE } from './render.js';
import { stageShot } from './shots.js';

/** The longest frame the loop catches up on; a longer stall (a hidden tab) is dropped, not replayed. */
const MAX_FRAME = 0.25;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const random = createRandom(seed);
const world = createWorld(random);
const renderer = createRenderer(canvas, random);
const particles = createParticles(400);
const sound = createSound();

function readBest() {
  try {
    return Number.parseInt(window.localStorage.getItem(BEST_KEY) ?? '0', 10) || 0;
  } catch {
    return 0;
  }
}

function saveBest(value) {
  try {
    window.localStorage.setItem(BEST_KEY, String(value));
  } catch {
    // Storage can be off (private windows): the best score then lasts this visit only.
  }
}

function runShot(name) {
  const scene = stageShot(name, world);
  // A handle for testing and for the kit's own checks: the world and the screen.
  window.__game = { world, get screen() { return scene.screen; } };
  let painted = 0;
  // The camera sits on the ship for play shots, and drifts around the system for the title.
  function cameraFor() {
    if (scene.screen === SCREEN_TITLE) {
      return { x: -renderer.width / 2 + Math.sin(0.6) * 300, y: -renderer.height / 2 + Math.cos(0.6) * 200 };
    }
    return { x: world.state.ship.x - renderer.width / 2, y: world.state.ship.y - renderer.height / 2 };
  }
  function paint() {
    renderer.draw(world.state, scene.screen, scene.best, { particles, camera: cameraFor(), time: 6, screenAge: 6 });
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function runGame() {
  const input = createInput(canvas);
  let screen = SCREEN_TITLE;
  let best = readBest();
  // A handle for testing and for the kit's own checks: the world and the screen.
  window.__game = { world, get screen() { return screen; } };
  let accumulator = 0;
  let last = performance.now();
  let time = 0;
  let screenSince = 0;
  let scanPulseTimer = 0;

  function announce(message) {
    status.textContent = message;
  }

  function setScreen(next) {
    screen = next;
    screenSince = time;
  }

  function startGame() {
    world.reset();
    accumulator = 0;
    setScreen(SCREEN_PLAY);
    announce('Surveying. Scan all 8 worlds before the window closes.');
  }

  function endGame() {
    setScreen(SCREEN_OVER);
    if (world.state.score > best) {
      best = world.state.score;
      saveBest(best);
    }
    announce(`Survey over. Score ${world.state.score}. Best ${best}.`);
  }

  function handleActions() {
    const actions = input.takeActions();
    if (actions & ACTION_MUTE) {
      const muted = sound.toggleMute();
      announce(muted ? 'Sound off.' : 'Sound on.');
    }
    if (actions & ACTION_CONFIRM && (screen === SCREEN_TITLE || screen === SCREEN_OVER)) startGame();
    else if (actions & ACTION_PAUSE && screen === SCREEN_PLAY) {
      setScreen(SCREEN_PAUSED);
      announce('Paused.');
    } else if (actions & (ACTION_PAUSE | ACTION_CONFIRM) && screen === SCREEN_PAUSED) {
      setScreen(SCREEN_PLAY);
      announce('Surveying.');
    }
  }

  /** A mouse click sets a navigation target: a planet, a site, the station, or open space. */
  function handleClick() {
    const click = input.takeClick();
    if (!click || screen !== SCREEN_PLAY) return;
    sound.unlock();
    sound.click();
    const camera = { x: world.state.ship.x - renderer.width / 2, y: world.state.ship.y - renderer.height / 2 };
    const wx = click.x + camera.x;
    const wy = click.y + camera.y;
    let label = 'COURSE SET';
    let bestD = 120;
    for (const p of world.state.planets) {
      const d = Math.hypot(wx - p.x, wy - p.y);
      if (d < p.radius + 60 && d < bestD + p.radius) {
        label = p.name;
        bestD = d;
        world.setNavTarget(p.x, p.y, label);
        return;
      }
    }
    for (const s of world.state.sites) {
      if (!s.revealed || s.collected) continue;
      const d = Math.hypot(wx - s.x, wy - s.y);
      if (d < 90) {
        world.setNavTarget(s.x, s.y, s.name);
        return;
      }
    }
    const sd = Math.hypot(wx - 0, wy - (-340));
    if (sd < 120) {
      world.setNavTarget(0, -340, 'HELIOS GATE');
      return;
    }
    world.setNavTarget(wx, wy, label);
  }

  function step() {
    if (screen === SCREEN_TITLE) {
      world.step(STEP, { thrust: 0, turn: 0, brake: 0 });
      return;
    }
    const dir = input.direction();
    const events = world.step(STEP, dir);
    const ship = world.state.ship;
    if (ship.thrusting) {
      particles.thrust(ship.x, ship.y, ship.angle, random);
      particles.thrust(ship.x, ship.y, ship.angle, random);
    }
    if (events & EVENT_HIT) {
      particles.burst(ship.x, ship.y, '#ff5a4e', 18, random);
      sound.hit();
      announce('Hull hit.');
    }
    if (events & EVENT_PICKUP) {
      particles.sparkle(ship.x, ship.y, '#f2b13c', random);
      sound.pickup();
    }
    if (events & EVENT_SCAN) {
      particles.pulse(ship.x, ship.y, '#39c5d8', 220);
      sound.scan();
      announce('Planet surveyed.');
    }
    if (events & EVENT_DISCOVERY) {
      particles.burst(ship.x, ship.y, '#7ee081', 24, random);
      sound.discovery();
      announce('Anomaly detected.');
    }
    if (events & EVENT_ARTIFACT) {
      particles.burst(ship.x, ship.y, '#f2b13c', 30, random);
      sound.discovery();
      announce('Artifact found.');
    }
    // A scan pulse ring while surveying, every half second.
    if (world.state.scanning) {
      scanPulseTimer += STEP;
      if (scanPulseTimer > 0.5) {
        scanPulseTimer = 0;
        particles.pulse(world.state.scanning.x, world.state.scanning.y, '#39c5d8', world.state.scanning.radius + 60);
      }
    } else {
      scanPulseTimer = 0;
    }
    if (events & 32) endGame();
  }

  function frame(now) {
    requestAnimationFrame(frame);
    const dt = Math.min((now - last) / 1000, MAX_FRAME);
    last = now;
    time += dt;
    handleActions();
    handleClick();
    if (screen === SCREEN_TITLE || screen === SCREEN_PLAY) {
      accumulator += dt;
      while (accumulator >= STEP && (screen === SCREEN_TITLE || screen === SCREEN_PLAY)) {
        step();
        accumulator -= STEP;
      }
    } else {
      accumulator = 0;
    }
    particles.step(dt);
    const camera = { x: world.state.ship.x - renderer.width / 2, y: world.state.ship.y - renderer.height / 2 };
    renderer.draw(world.state, screen, best, { particles, camera, time, screenAge: time - screenSince });
  }

  // Leaving the tab pauses a running game rather than letting the window close unseen.
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && screen === SCREEN_PLAY) {
      setScreen(SCREEN_PAUSED);
      announce('Paused.');
    }
  });

  announce('Starfall Survey. Press Space or click to begin.');
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();

// STARFALL SURVEY — the canvas renderer. It paints the star system, the ship,
// the planets, the HUD, the log, the minimap and the four screens (title, play,
// paused, over). Everything is procedural: no images, no loaded fonts, nothing
// over the network. The camera follows the ship; the HUD sits in screen space.
//
// Presentation notes (UI UX Pro Max — HUD / Sci-Fi FUI; Magic UI + Motion,
// adapted to a no-build-step canvas game):
//   - Gradient text (Magic UI gradient-text): the title runs gold → teal.
//   - Border beam (Magic UI border-beam): a bright segment sweeps around each
//     HUD panel's edge, so the panels feel alive instead of flat.
//   - Flickering grid (Magic UI flickering-grid): a faint dot grid shimmers
//     behind the title screen.
//   - Blur fade (Magic UI blur-fade) + Motion-style easing: title and end
//     screens fade in, and slam text pops with an ease-out-back scale.
//   - Key effects from the design system: glow, scanning animations, blinking
//     markers, fine line drawing (gold corner ticks on panels).
import { PALETTE, SHIP, STATION, VIEW, WORLD_HALF } from './config.js';

export const SCREEN_TITLE = 0;
export const SCREEN_PLAY = 1;
export const SCREEN_PAUSED = 2;
export const SCREEN_OVER = 3;

const MONO = 'ui-monospace, "SF Mono", Menlo, Consolas, monospace';
const SANS = 'system-ui, -apple-system, "Segoe UI", sans-serif';

function fmtTime(seconds) {
  const s = Math.max(0, Math.ceil(seconds));
  const m = Math.floor(s / 60);
  const r = s % 60;
  return `${String(m).padStart(2, '0')}:${String(r).padStart(2, '0')}`;
}

function fmtLogTime(seconds) {
  const s = Math.floor(seconds);
  return `T+${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
}

// Motion-style ease-out-back: overshoots slightly, then settles — the slam pop.
function easeOutBack(t) {
  const c = 1.70158;
  const u = t - 1;
  return 1 + (c + 1) * u * u * u + c * u * u;
}

// Blur-fade ramp for a screen that just appeared: 0 at age 0, 1 past 0.6 s.
function fadeIn(age) {
  if (age === undefined || age === null) return 1;
  return Math.min(1, Math.max(0, age / 0.6));
}

export function createRenderer(canvas, random) {
  const ctx = canvas.getContext('2d');
  let width = 0;
  let height = 0;
  let dpr = 1;

  // A fixed starfield across the world: three layers, dim to bright, gently twinkling.
  const stars = [];
  for (let i = 0; i < 340; i += 1) {
    const roll = random();
    stars.push({
      x: (random() * 2 - 1) * (WORLD_HALF + 300),
      y: (random() * 2 - 1) * (WORLD_HALF + 300),
      r: roll < 0.7 ? 1 : roll < 0.9 ? 1.6 : 2.4,
      a: 0.35 + random() * 0.65,
      warm: random() < 0.3,
      tw: random() * Math.PI * 2,
    });
  }
  // Nebula blobs, fixed in screen space and drifting slowly: depth behind the map.
  const nebulae = [];
  for (let i = 0; i < 6; i += 1) {
    nebulae.push({
      fx: random(),
      fy: random(),
      r: 220 + random() * 320,
      color: i % 3 === 0 ? PALETTE.nebulaPurple : i % 3 === 1 ? PALETTE.nebulaTeal : PALETTE.nebulaMagenta,
      drift: 4 + random() * 8,
      phase: random() * Math.PI * 2,
    });
  }
  // The flickering grid behind the title: a seeded field of dots, each with its
  // own phase, so the shimmer is stable from frame to frame.
  const gridDots = [];
  for (let gy = 0; gy < 18; gy += 1) {
    for (let gx = 0; gx < 32; gx += 1) {
      gridDots.push({ gx, gy, phase: random() * Math.PI * 2, speed: 0.6 + random() * 1.8 });
    }
  }

  function resize() {
    dpr = Math.min(2, window.devicePixelRatio || 1);
    width = canvas.clientWidth || window.innerWidth;
    height = canvas.clientHeight || window.innerHeight;
    canvas.width = Math.floor(width * dpr);
    canvas.height = Math.floor(height * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  window.addEventListener('resize', resize);
  resize();

  function drawBackground(camera, time) {
    const g = ctx.createLinearGradient(0, 0, 0, height);
    g.addColorStop(0, PALETTE.spaceTop);
    g.addColorStop(1, PALETTE.spaceBottom);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, width, height);
    // Nebulae, slow drift in screen space.
    for (const n of nebulae) {
      const x = n.fx * width + Math.sin(time * 0.05 + n.phase) * n.drift;
      const y = n.fy * height + Math.cos(time * 0.04 + n.phase) * n.drift;
      const rg = ctx.createRadialGradient(x, y, 0, x, y, n.r);
      rg.addColorStop(0, n.color);
      rg.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = rg;
      ctx.fillRect(x - n.r, y - n.r, n.r * 2, n.r * 2);
    }
    // Stars, fixed in world space, twinkling gently.
    for (const s of stars) {
      const sx = s.x - camera.x;
      const sy = s.y - camera.y;
      if (sx < -4 || sx > width + 4 || sy < -4 || sy > height + 4) continue;
      const twinkle = 0.75 + 0.25 * Math.sin(time * 2 + s.tw);
      ctx.globalAlpha = s.a * twinkle;
      ctx.fillStyle = s.warm ? PALETTE.starWarm : s.r < 1.5 ? PALETTE.starWhite : PALETTE.starCool;
      ctx.beginPath();
      ctx.arc(sx, sy, s.r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  // The flickering dot grid: faint, gold-tinted, shimmering behind the title.
  function drawFlickerGrid(time) {
    const stepX = width / 32;
    const stepY = height / 18;
    for (const d of gridDots) {
      const a = 0.05 + 0.09 * (0.5 + 0.5 * Math.sin(time * d.speed + d.phase));
      ctx.globalAlpha = a;
      ctx.fillStyle = PALETTE.hudGold;
      ctx.fillRect(d.gx * stepX + stepX / 2 - 1, d.gy * stepY + stepY / 2 - 1, 2, 2);
    }
    ctx.globalAlpha = 1;
  }

  function drawStar(camera) {
    const sx = 0 - camera.x;
    const sy = 0 - camera.y;
    if (sx < -400 || sx > width + 400 || sy < -400 || sy > height + 400) return;
    const glow = ctx.createRadialGradient(sx, sy, 0, sx, sy, 320);
    glow.addColorStop(0, 'rgba(255, 244, 200, 0.95)');
    glow.addColorStop(0.25, 'rgba(255, 190, 90, 0.55)');
    glow.addColorStop(0.6, 'rgba(255, 120, 40, 0.14)');
    glow.addColorStop(1, 'rgba(255, 120, 40, 0)');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(sx, sy, 320, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#fff8e0';
    ctx.beginPath();
    ctx.arc(sx, sy, 150, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(sx, sy, 118, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = PALETTE.hudGold;
    ctx.font = `600 13px ${MONO}`;
    ctx.textAlign = 'center';
    ctx.fillText('VERIDIAN', sx, sy + 178);
  }

  function drawPlanet(p, camera, time) {
    const sx = p.x - camera.x;
    const sy = p.y - camera.y;
    if (sx < -p.radius - 90 || sx > width + p.radius + 90 || sy < -p.radius - 90 || sy > height + p.radius + 90) return;
    // Atmosphere glow.
    const glow = ctx.createRadialGradient(sx, sy, p.radius * 0.6, sx, sy, p.radius * 1.9);
    glow.addColorStop(0, p.glow);
    glow.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.globalAlpha = 0.28;
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(sx, sy, p.radius * 1.9, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 1;
    // Body.
    ctx.fillStyle = p.color;
    ctx.beginPath();
    ctx.arc(sx, sy, p.radius, 0, Math.PI * 2);
    ctx.fill();
    // Surface bands and a bright patch, clipped to the disc.
    ctx.save();
    ctx.beginPath();
    ctx.arc(sx, sy, p.radius, 0, Math.PI * 2);
    ctx.clip();
    ctx.globalAlpha = 0.22;
    ctx.fillStyle = '#000000';
    for (let i = 0; i < 3; i += 1) {
      const by = sy - p.radius * 0.5 + i * p.radius * 0.45;
      ctx.fillRect(sx - p.radius, by, p.radius * 2, p.radius * 0.16);
    }
    ctx.globalAlpha = 0.18;
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(sx - p.radius * 0.3, sy - p.radius * 0.35, p.radius * 0.22, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    // Rings on the ringed giants.
    if (p.name === 'DRAKHAR' || p.name === 'SOLENNE') {
      ctx.save();
      ctx.translate(sx, sy);
      ctx.rotate(-0.35);
      ctx.strokeStyle = p.glow;
      ctx.globalAlpha = 0.75;
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.ellipse(0, 0, p.radius * 1.7, p.radius * 0.42, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.globalAlpha = 0.35;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.ellipse(0, 0, p.radius * 1.95, p.radius * 0.55, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
      ctx.globalAlpha = 1;
    }
    // Name and scan state.
    ctx.font = `600 12px ${MONO}`;
    ctx.textAlign = 'center';
    ctx.fillStyle = p.scanned ? PALETTE.hudGood : PALETTE.hudText;
    ctx.fillText(p.scanned ? `${p.name} ✓` : p.name, sx, sy + p.radius + 18);
    // Scan progress arc while surveying.
    if (p.scanProgress > 0 && !p.scanned) {
      const frac = Math.min(1, p.scanProgress / 4);
      ctx.strokeStyle = PALETTE.scanRing;
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.arc(sx, sy, p.radius + 12, -Math.PI / 2, -Math.PI / 2 + frac * Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = PALETTE.scanRing;
      ctx.font = `600 11px ${MONO}`;
      ctx.fillText(`SCANNING ${Math.floor(frac * 100)}%`, sx, sy - p.radius - 16);
    }
  }

  function drawStation(camera, time) {
    const sx = STATION.x - camera.x;
    const sy = STATION.y - camera.y;
    if (sx < -120 || sx > width + 120 || sy < -120 || sy > height + 120) return;
    // Refuel radius, faint and dashed.
    ctx.strokeStyle = 'rgba(57, 197, 216, 0.18)';
    ctx.setLineDash([6, 8]);
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(sx, sy, STATION.radius + 110, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
    // The station: a hub with a slow-spinning ring and docking arms.
    ctx.save();
    ctx.translate(sx, sy);
    ctx.rotate(time * 0.15);
    ctx.strokeStyle = PALETTE.hudTeal;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(0, 0, STATION.radius, 0, Math.PI * 2);
    ctx.stroke();
    ctx.rotate(-time * 0.15);
    ctx.fillStyle = '#1c2b3a';
    ctx.beginPath();
    ctx.arc(0, 0, 16, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = PALETTE.hudGold;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(0, 0, 16, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = PALETTE.hudGold;
    ctx.beginPath();
    ctx.arc(0, 0, 5, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    ctx.font = `600 12px ${MONO}`;
    ctx.textAlign = 'center';
    ctx.fillStyle = PALETTE.hudTeal;
    ctx.fillText('HELIOS GATE', sx, sy + STATION.radius + 20);
    ctx.fillStyle = PALETTE.hudDim;
    ctx.font = `11px ${MONO}`;
    ctx.fillText('REFUEL', sx, sy + STATION.radius + 36);
  }

  function drawSite(s, camera, time) {
    if (!s.revealed || s.collected) return;
    const sx = s.x - camera.x;
    const sy = s.y - camera.y;
    if (sx < -80 || sx > width + 80 || sy < -80 || sy > height + 80) return;
    const pulse = 0.5 + 0.5 * Math.sin(time * 3);
    ctx.strokeStyle = `rgba(126, 224, 129, ${0.4 + 0.4 * pulse})`;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(sx, sy, s.radius + 10 + pulse * 6, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = PALETTE.hudGood;
    ctx.save();
    ctx.translate(sx, sy);
    ctx.rotate(Math.PI / 4);
    ctx.fillRect(-7, -7, 14, 14);
    ctx.restore();
    ctx.font = `600 12px ${MONO}`;
    ctx.textAlign = 'center';
    ctx.fillStyle = PALETTE.hudGood;
    ctx.fillText(s.name, sx, sy + s.radius + 26);
    ctx.fillStyle = PALETTE.hudDim;
    ctx.font = `11px ${MONO}`;
    ctx.fillText('ARTIFACT', sx, sy + s.radius + 42);
  }

  function drawAsteroid(a, camera, time) {
    const sx = a.x - camera.x;
    const sy = a.y - camera.y;
    if (sx < -a.radius - 10 || sx > width + a.radius + 10 || sy < -a.radius - 10 || sy > height + a.radius + 10) return;
    ctx.save();
    ctx.translate(sx, sy);
    ctx.rotate(a.seed + time * a.spin * 0.2);
    ctx.beginPath();
    const points = 7;
    for (let i = 0; i < points; i += 1) {
      const ang = (i / points) * Math.PI * 2;
      const r = a.radius * (0.75 + 0.25 * Math.sin(a.seed * 7 + i * 2.3));
      if (i === 0) ctx.moveTo(Math.cos(ang) * r, Math.sin(ang) * r);
      else ctx.lineTo(Math.cos(ang) * r, Math.sin(ang) * r);
    }
    ctx.closePath();
    if (a.big) {
      ctx.fillStyle = '#5a5148';
      ctx.fill();
      ctx.strokeStyle = '#7a6f62';
      ctx.lineWidth = 1.5;
      ctx.stroke();
    } else if (a.fuel) {
      ctx.fillStyle = '#2e7f8f';
      ctx.fill();
      ctx.strokeStyle = PALETTE.hudTeal;
      ctx.lineWidth = 1.5;
      ctx.stroke();
    } else {
      ctx.fillStyle = '#8a6b3a';
      ctx.fill();
      ctx.strokeStyle = PALETTE.hudGold;
      ctx.lineWidth = 1.5;
      ctx.stroke();
    }
    ctx.restore();
  }

  function drawShip(ship, camera, time) {
    const sx = ship.x - camera.x;
    const sy = ship.y - camera.y;
    const blink = ship.invulnerable > 0 && Math.floor(time * 12) % 2 === 0;
    ctx.save();
    ctx.translate(sx, sy);
    ctx.rotate(ship.angle);
    ctx.globalAlpha = blink ? 0.35 : 1;
    // Engine glow and flame.
    if (ship.thrusting) {
      const flick = 0.8 + 0.2 * Math.sin(time * 40);
      ctx.fillStyle = PALETTE.thrustFlame;
      ctx.beginPath();
      ctx.moveTo(-12, -5);
      ctx.lineTo(-12 - 22 * flick, 0);
      ctx.lineTo(-12, 5);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = PALETTE.thrustCore;
      ctx.beginPath();
      ctx.moveTo(-12, -2.5);
      ctx.lineTo(-12 - 12 * flick, 0);
      ctx.lineTo(-12, 2.5);
      ctx.closePath();
      ctx.fill();
    }
    // The hull: a sleek survey dart with a gold stripe.
    ctx.fillStyle = PALETTE.shipHull;
    ctx.beginPath();
    ctx.moveTo(18, 0);
    ctx.lineTo(-10, -10);
    ctx.lineTo(-6, 0);
    ctx.lineTo(-10, 10);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = PALETTE.shipStripe;
    ctx.fillRect(-2, -1.5, 12, 3);
    ctx.fillStyle = PALETTE.shipGlow;
    ctx.beginPath();
    ctx.arc(6, 0, 2.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    ctx.globalAlpha = 1;
  }

  function drawNavLine(state, camera) {
    const nav = state.navTarget;
    if (!nav) return;
    const sx = state.ship.x - camera.x;
    const sy = state.ship.y - camera.y;
    const tx = nav.x - camera.x;
    const ty = nav.y - camera.y;
    ctx.strokeStyle = PALETTE.navLine;
    ctx.setLineDash([8, 8]);
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(sx, sy);
    ctx.lineTo(tx, ty);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.strokeStyle = PALETTE.hudGold;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(tx, ty, 10, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(tx - 14, ty);
    ctx.lineTo(tx + 14, ty);
    ctx.moveTo(tx, ty - 14);
    ctx.lineTo(tx, ty + 14);
    ctx.stroke();
    const dist = Math.hypot(nav.x - state.ship.x, nav.y - state.ship.y);
    ctx.font = `600 12px ${MONO}`;
    ctx.textAlign = 'center';
    ctx.fillStyle = PALETTE.hudGold;
    ctx.fillText(`${nav.label} — ${Math.round(dist / 10)} km`, tx, ty - 20);
  }

  // A HUD panel with the border-beam treatment: the base panel, fine gold corner
  // ticks, and one bright segment sweeping around the edge (its position is a
  // function of time, so staged frames stay deterministic).
  function panel(x, y, w, h, time) {
    ctx.fillStyle = PALETTE.hudPanel;
    ctx.strokeStyle = PALETTE.hudBorder;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, 8);
    ctx.fill();
    ctx.stroke();
    // Fine-line corner ticks, gold.
    ctx.strokeStyle = 'rgba(242, 177, 60, 0.7)';
    ctx.lineWidth = 1.5;
    const tick = 10;
    ctx.beginPath();
    ctx.moveTo(x, y + tick);
    ctx.lineTo(x, y);
    ctx.lineTo(x + tick, y);
    ctx.moveTo(x + w - tick, y);
    ctx.lineTo(x + w, y);
    ctx.lineTo(x + w, y + tick);
    ctx.moveTo(x + w, y + h - tick);
    ctx.lineTo(x + w, y + h);
    ctx.lineTo(x + w - tick, y + h);
    ctx.moveTo(x + tick, y + h);
    ctx.lineTo(x, y + h);
    ctx.lineTo(x, y + h - tick);
    ctx.stroke();
    // Border beam: a short bright run travelling the perimeter.
    const perimeter = 2 * (w + h);
    const beamLen = 46;
    const head = ((time * 90) % perimeter + perimeter) % perimeter;
    const edge = (d) => {
      const p = ((d % perimeter) + perimeter) % perimeter;
      if (p < w) return [x + p, y];
      if (p < w + h) return [x + w, y + (p - w)];
      if (p < 2 * w + h) return [x + w - (p - w - h), y + h];
      return [x, y + h - (p - 2 * w - h)];
    };
    ctx.strokeStyle = 'rgba(57, 197, 216, 0.9)';
    ctx.lineWidth = 2;
    ctx.lineCap = 'round';
    ctx.beginPath();
    const steps = 12;
    for (let i = 0; i <= steps; i += 1) {
      const [bx, by] = edge(head - (beamLen * i) / steps);
      if (i === 0) ctx.moveTo(bx, by);
      else ctx.lineTo(bx, by);
    }
    ctx.stroke();
    ctx.lineCap = 'butt';
  }

  // A segmented bar: the fill plus tick marks every tenth, so the gauge reads as
  // an instrument instead of a flat strip.
  function bar(x, y, w, h, frac, color, bg) {
    ctx.fillStyle = bg;
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, 4);
    ctx.fill();
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.roundRect(x, y, Math.max(0, Math.min(1, frac)) * w, h, 4);
    ctx.fill();
    ctx.fillStyle = 'rgba(4, 5, 10, 0.55)';
    for (let i = 1; i < 10; i += 1) {
      ctx.fillRect(x + (w * i) / 10 - 0.5, y, 1, h);
    }
  }

  function drawHud(state, time) {
    const ship = state.ship;
    // Top-left: fuel, hull, time, score, resources.
    panel(14, 14, 250, 132, time);
    ctx.textAlign = 'left';
    ctx.font = `600 12px ${MONO}`;
    ctx.fillStyle = PALETTE.hudDim;
    ctx.fillText('FUEL', 26, 34);
    bar(70, 24, 150, 12, ship.fuel / SHIP.fuelMax, ship.fuel < 30 ? PALETTE.hudDanger : PALETTE.hudTeal, 'rgba(255,255,255,0.08)');
    ctx.fillStyle = PALETTE.hudText;
    ctx.font = `600 12px ${MONO}`;
    ctx.fillText(`${Math.floor(ship.fuel)}`, 228, 34);
    ctx.fillStyle = PALETTE.hudDim;
    ctx.fillText('HULL', 26, 56);
    bar(70, 46, 150, 12, ship.hull / 100, ship.hull < 30 ? PALETTE.hudDanger : PALETTE.hudGood, 'rgba(255,255,255,0.08)');
    ctx.fillStyle = PALETTE.hudText;
    ctx.fillText(`${Math.floor(ship.hull)}`, 228, 56);
    ctx.fillStyle = PALETTE.hudDim;
    ctx.fillText('TIME', 26, 78);
    ctx.fillStyle = state.timeLeft < 60 ? PALETTE.hudDanger : PALETTE.hudText;
    ctx.font = `700 14px ${MONO}`;
    ctx.fillText(fmtTime(state.timeLeft), 70, 79);
    ctx.fillStyle = PALETTE.hudDim;
    ctx.font = `600 12px ${MONO}`;
    ctx.fillText('SCORE', 150, 78);
    ctx.fillStyle = PALETTE.hudGold;
    ctx.font = `700 14px ${MONO}`;
    ctx.fillText(String(state.score), 198, 79);
    ctx.fillStyle = PALETTE.hudDim;
    ctx.font = `600 12px ${MONO}`;
    ctx.fillText(`ORE ${state.ore}   DATA ${state.data}   ARTIFACTS ${state.artifacts.length}`, 26, 104);
    ctx.fillStyle = PALETTE.hudDim;
    ctx.fillText(`WORLDS ${state.scannedCount}/8`, 26, 126);
    if (ship.fuel < 30) {
      ctx.fillStyle = Math.floor(time * 4) % 2 === 0 ? PALETTE.hudDanger : PALETTE.hudDim;
      ctx.font = `700 12px ${MONO}`;
      ctx.fillText('LOW FUEL — RETURN TO HELIOS GATE', 26, 142);
    }
    // Survey progress along the bottom.
    const pw = 260;
    const px = (width - pw) / 2;
    const py = height - 34;
    ctx.textAlign = 'center';
    ctx.fillStyle = PALETTE.hudDim;
    ctx.font = `600 11px ${MONO}`;
    ctx.fillText('SURVEY', px + pw / 2, py - 8);
    for (let i = 0; i < 8; i += 1) {
      const dotX = px + 14 + i * ((pw - 28) / 7);
      ctx.fillStyle = i < state.scannedCount ? PALETTE.hudGold : 'rgba(255,255,255,0.16)';
      ctx.beginPath();
      ctx.arc(dotX, py + 4, 6, 0, Math.PI * 2);
      ctx.fill();
    }
    if (state.scanning) {
      ctx.fillStyle = PALETTE.scanRing;
      ctx.font = `600 12px ${MONO}`;
      ctx.fillText(`SCANNING ${state.scanning.name}…`, px + pw / 2, py - 24);
    }
    // Bottom-left: controls.
    ctx.textAlign = 'left';
    ctx.fillStyle = PALETTE.hudDim;
    ctx.font = `11px ${MONO}`;
    ctx.fillText('WASD / ARROWS fly · S brake · CLICK set course · P pause · M mute', 14, height - 14);
  }

  function drawLog(state, time) {
    const w = VIEW.logPanelWidth;
    const x = width - w - 14;
    const y = 14 + VIEW.minimapSize + 28;
    const entries = state.log.slice(-VIEW.logMax);
    const h = 30 + entries.length * 18;
    panel(x, y, w, h, time);
    ctx.textAlign = 'left';
    ctx.fillStyle = PALETTE.hudGold;
    ctx.font = `700 12px ${MONO}`;
    ctx.fillText('SURVEY LOG', x + 12, y + 20);
    ctx.font = `11px ${MONO}`;
    const maxText = w - 24;
    entries.forEach((entry, i) => {
      ctx.fillStyle = PALETTE.logText;
      let line = `${fmtLogTime(entry.t)}  ${entry.text}`;
      // Cut the line to the panel, with an ellipsis, instead of letting it run off.
      while (line.length > 4 && ctx.measureText(line).width > maxText) {
        line = `${line.slice(0, -4)}...`;
      }
      ctx.fillText(line, x + 12, y + 42 + i * 18);
    });
  }

  function drawMinimap(state, time) {
    const size = VIEW.minimapSize;
    const x = width - size - 14;
    const y = 14;
    panel(x, y, size, size, time);
    const scale = size / (WORLD_HALF * 2 + 200);
    const cx = x + size / 2;
    const cy = y + size / 2;
    const toMap = (wx, wy) => [cx + wx * scale, cy + wy * scale];
    // Star.
    ctx.fillStyle = '#fff3c4';
    ctx.beginPath();
    ctx.arc(cx, cy, 3, 0, Math.PI * 2);
    ctx.fill();
    // Planets.
    for (const p of state.planets) {
      const [mx, my] = toMap(p.x, p.y);
      ctx.fillStyle = p.scanned ? PALETTE.hudGood : p.color;
      ctx.beginPath();
      ctx.arc(mx, my, p.scanned ? 3.5 : 2.5, 0, Math.PI * 2);
      ctx.fill();
    }
    // Station.
    const [stx, sty] = toMap(STATION.x, STATION.y);
    ctx.fillStyle = PALETTE.hudTeal;
    ctx.fillRect(stx - 3, sty - 3, 6, 6);
    // Revealed sites, blinking.
    const blink = 0.55 + 0.45 * Math.sin(time * 3);
    for (const s of state.sites) {
      if (!s.revealed || s.collected) continue;
      const [mx, my] = toMap(s.x, s.y);
      ctx.globalAlpha = blink;
      ctx.fillStyle = PALETTE.hudGood;
      ctx.save();
      ctx.translate(mx, my);
      ctx.rotate(Math.PI / 4);
      ctx.fillRect(-3, -3, 6, 6);
      ctx.restore();
      ctx.globalAlpha = 1;
    }
    // Nav target, blinking.
    if (state.navTarget) {
      const [nx, ny] = toMap(state.navTarget.x, state.navTarget.y);
      ctx.globalAlpha = blink;
      ctx.strokeStyle = PALETTE.hudGold;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(nx, ny, 5, 0, Math.PI * 2);
      ctx.stroke();
      ctx.globalAlpha = 1;
    }
    // The ship.
    const [sx, sy] = toMap(state.ship.x, state.ship.y);
    ctx.fillStyle = '#ffffff';
    ctx.save();
    ctx.translate(sx, sy);
    ctx.rotate(state.ship.angle);
    ctx.beginPath();
    ctx.moveTo(6, 0);
    ctx.lineTo(-4, -4);
    ctx.lineTo(-4, 4);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
    ctx.fillStyle = PALETTE.hudDim;
    ctx.font = `600 10px ${MONO}`;
    ctx.textAlign = 'left';
    ctx.fillText('VERIDIAN REACH', x + 6, y + size - 6);
  }

  function drawSlam(state) {
    if (!state.slam) return;
    const remaining = state.slam.until - state.elapsed;
    if (remaining <= 0) return;
    const age = 2.6 - remaining;
    const scale = age < 0.25 ? easeOutBack(Math.max(0.01, age / 0.25)) * 0.6 + 0.4 : 1;
    const alpha = remaining < 0.6 ? remaining / 0.6 : 1;
    ctx.save();
    ctx.translate(width / 2, height * 0.3);
    ctx.scale(scale, scale);
    ctx.globalAlpha = alpha;
    ctx.font = `800 ${Math.floor(width / 22)}px ${SANS}`;
    ctx.textAlign = 'center';
    ctx.lineWidth = 6;
    ctx.strokeStyle = 'rgba(0,0,0,0.6)';
    ctx.strokeText(state.slam.text, 0, 0);
    ctx.fillStyle = PALETTE.hudGold;
    ctx.fillText(state.slam.text, 0, 0);
    ctx.restore();
    ctx.globalAlpha = 1;
  }

  function drawTitle(state, best, time, screenAge) {
    ctx.fillStyle = 'rgba(2, 4, 10, 0.58)';
    ctx.fillRect(0, 0, width, height);
    drawFlickerGrid(time);
    ctx.save();
    ctx.globalAlpha = fadeIn(screenAge);
    ctx.textAlign = 'center';
    // Gradient title, gold to teal (Magic UI gradient-text, drawn on canvas).
    const titleGrad = ctx.createLinearGradient(width / 2 - 320, 0, width / 2 + 320, 0);
    titleGrad.addColorStop(0, '#f2b13c');
    titleGrad.addColorStop(0.55, '#ffffff');
    titleGrad.addColorStop(1, '#39c5d8');
    ctx.fillStyle = titleGrad;
    ctx.shadowColor = 'rgba(0, 0, 0, 0.85)';
    ctx.shadowBlur = 18;
    ctx.font = `800 ${Math.floor(width / 14)}px ${SANS}`;
    ctx.fillText('STARFALL SURVEY', width / 2, height * 0.3);
    ctx.shadowBlur = 0;
    ctx.fillStyle = PALETTE.hudGold;
    ctx.font = `600 ${Math.floor(width / 48)}px ${MONO}`;
    ctx.fillText('CHART THE VERIDIAN REACH', width / 2, height * 0.3 + 34);
    ctx.fillStyle = PALETTE.hudText;
    ctx.font = `15px ${SANS}`;
    ctx.fillText('Fly the survey ship Kestrel. Scan all 8 worlds before the window closes.', width / 2, height * 0.42);
    ctx.fillText('Fuel is life: thrust burns it, HELIOS GATE refills it, ice asteroids carry more.', width / 2, height * 0.42 + 24);
    // The start prompt breathes: it brightens and dims on a slow pulse.
    const pulse = 0.65 + 0.35 * Math.sin(time * 2.4);
    ctx.globalAlpha = fadeIn(screenAge) * pulse;
    ctx.fillStyle = PALETTE.hudTeal;
    ctx.font = `700 18px ${MONO}`;
    ctx.fillText('PRESS SPACE OR CLICK TO BEGIN', width / 2, height * 0.56);
    ctx.globalAlpha = fadeIn(screenAge);
    ctx.fillStyle = PALETTE.hudDim;
    ctx.font = `13px ${MONO}`;
    ctx.fillText('WASD / ARROWS fly · S brake · CLICK set course · P pause · M mute', width / 2, height * 0.62);
    if (best > 0) {
      ctx.fillStyle = PALETTE.hudGold;
      ctx.font = `600 14px ${MONO}`;
      ctx.fillText(`BEST SURVEY: ${best}`, width / 2, height * 0.68);
    }
    ctx.restore();
  }

  function drawOver(state, best, screenAge) {
    ctx.fillStyle = 'rgba(2, 4, 10, 0.78)';
    ctx.fillRect(0, 0, width, height);
    ctx.save();
    ctx.globalAlpha = fadeIn(screenAge);
    ctx.textAlign = 'center';
    ctx.fillStyle = state.won ? PALETTE.hudGood : PALETTE.hudGold;
    ctx.font = `800 ${Math.floor(width / 18)}px ${SANS}`;
    ctx.fillText(state.won ? 'SURVEY COMPLETE' : 'SURVEY ENDED', width / 2, height * 0.26);
    ctx.fillStyle = PALETTE.hudText;
    ctx.font = `16px ${SANS}`;
    ctx.fillText(state.overReason, width / 2, height * 0.26 + 32);
    ctx.fillStyle = PALETTE.hudGold;
    ctx.font = `700 34px ${MONO}`;
    ctx.fillText(`SCORE ${state.score}`, width / 2, height * 0.4);
    ctx.fillStyle = PALETTE.hudText;
    ctx.font = `15px ${MONO}`;
    ctx.fillText(`WORLDS CHARTED ${state.scannedCount}/8   ·   ORE ${state.ore}   ·   DATA ${state.data}   ·   ARTIFACTS ${state.artifacts.length}`, width / 2, height * 0.4 + 32);
    if (state.artifacts.length > 0) {
      ctx.fillStyle = PALETTE.hudTeal;
      ctx.fillText(`BONUSES: ${state.artifacts.join(' · ')}`, width / 2, height * 0.4 + 58);
    }
    ctx.fillStyle = PALETTE.hudDim;
    ctx.font = `13px ${MONO}`;
    const entries = state.log.slice(-5);
    entries.forEach((entry, i) => {
      ctx.fillText(`${fmtLogTime(entry.t)}  ${entry.text}`, width / 2, height * 0.52 + i * 22);
    });
    ctx.fillStyle = PALETTE.hudTeal;
    ctx.font = `700 18px ${MONO}`;
    ctx.fillText('PRESS SPACE TO FLY AGAIN', width / 2, height * 0.72);
    if (best > 0) {
      ctx.fillStyle = PALETTE.hudGold;
      ctx.font = `600 14px ${MONO}`;
      ctx.fillText(`BEST SURVEY: ${best}`, width / 2, height * 0.78);
    }
    ctx.restore();
  }

  function drawPaused() {
    ctx.fillStyle = 'rgba(2, 4, 10, 0.55)';
    ctx.fillRect(0, 0, width, height);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#ffffff';
    ctx.font = `800 ${Math.floor(width / 20)}px ${SANS}`;
    ctx.fillText('PAUSED', width / 2, height * 0.42);
    ctx.fillStyle = PALETTE.hudDim;
    ctx.font = `15px ${MONO}`;
    ctx.fillText('Press P to resume', width / 2, height * 0.42 + 30);
  }

  /** Paint one frame. `screen` is one of the SCREEN_* constants. */
  function draw(state, screen, best, extras) {
    const { particles, camera, time } = extras;
    const screenAge = extras.screenAge;
    drawBackground(camera, time);
    drawStar(camera);
    for (const p of state.planets) drawPlanet(p, camera, time);
    drawStation(camera, time);
    for (const s of state.sites) drawSite(s, camera, time);
    for (const a of state.asteroids) {
      if (a.active) drawAsteroid(a, camera, time);
    }
    drawNavLine(state, camera);
    particles.draw(ctx, camera);
    drawShip(state.ship, camera, time);
    if (screen === SCREEN_PLAY || screen === SCREEN_PAUSED) {
      drawHud(state, time);
      drawMinimap(state, time);
      drawLog(state, time);
      drawSlam(state);
    }
    if (screen === SCREEN_TITLE) drawTitle(state, best, time, screenAge);
    if (screen === SCREEN_PAUSED) drawPaused();
    if (screen === SCREEN_OVER) drawOver(state, best, screenAge);
  }

  return { draw, resize, get width() { return width; }, get height() { return height; } };
}

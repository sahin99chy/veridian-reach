// A pooled particle system: thrust exhaust, impact bursts, scan pulse rings and
// pickup sparkles. One fixed pool, reused forever — nothing allocates while the
// game runs. Dots fade as circles; pulses grow as rings.
export function createParticles(capacity) {
  const pool = [];
  for (let i = 0; i < capacity; i += 1) {
    pool.push({ active: false, x: 0, y: 0, vx: 0, vy: 0, life: 0, maxLife: 1, size: 2, color: '#ffffff', ring: false, drag: 0 });
  }
  let cursor = 0;

  function spawn(x, y, vx, vy, life, size, color, ring, drag) {
    const p = pool[cursor];
    cursor = (cursor + 1) % pool.length;
    p.active = true;
    p.x = x;
    p.y = y;
    p.vx = vx;
    p.vy = vy;
    p.life = life;
    p.maxLife = life;
    p.size = size;
    p.color = color;
    p.ring = ring;
    p.drag = drag;
  }

  /** Thrust exhaust: hot motes streaming out behind the ship's nose. */
  function thrust(x, y, angle, random) {
    const back = angle + Math.PI;
    const spread = 0.5;
    const a = back + (random() - 0.5) * spread;
    const speed = 60 + random() * 90;
    spawn(
      x + Math.cos(back) * 16,
      y + Math.sin(back) * 16,
      Math.cos(a) * speed,
      Math.sin(a) * speed,
      0.35 + random() * 0.25,
      2 + random() * 2.5,
      random() < 0.5 ? '#ffb347' : '#fff3c4',
      false,
      2,
    );
  }

  /** An impact burst: bright shards flying outward, fading fast. */
  function burst(x, y, color, count, random) {
    for (let i = 0; i < count; i += 1) {
      const a = random() * Math.PI * 2;
      const speed = 60 + random() * 220;
      spawn(x, y, Math.cos(a) * speed, Math.sin(a) * speed, 0.4 + random() * 0.5, 2 + random() * 3, color, false, 3);
    }
  }

  /** A scan pulse: one expanding ring that fades as it grows. */
  function pulse(x, y, color, maxRadius) {
    spawn(x, y, 0, 0, 0.9, maxRadius, color, true, 0);
  }

  /** A pickup sparkle: a few small bright motes. */
  function sparkle(x, y, color, random) {
    for (let i = 0; i < 8; i += 1) {
      const a = random() * Math.PI * 2;
      const speed = 30 + random() * 80;
      spawn(x, y, Math.cos(a) * speed, Math.sin(a) * speed, 0.3 + random() * 0.3, 1.5 + random() * 1.5, color, false, 2);
    }
  }

  function step(dt) {
    for (const p of pool) {
      if (!p.active) continue;
      p.life -= dt;
      if (p.life <= 0) {
        p.active = false;
        continue;
      }
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      if (p.drag > 0) {
        p.vx *= 1 - p.drag * dt;
        p.vy *= 1 - p.drag * dt;
      }
    }
  }

  function draw(ctx, camera) {
    for (const p of pool) {
      if (!p.active) continue;
      const t = p.life / p.maxLife;
      const sx = p.x - camera.x;
      const sy = p.y - camera.y;
      if (p.ring) {
        const radius = p.size * (1 - t);
        ctx.globalAlpha = t * 0.8;
        ctx.strokeStyle = p.color;
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.arc(sx, sy, radius, 0, Math.PI * 2);
        ctx.stroke();
      } else {
        ctx.globalAlpha = t;
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.arc(sx, sy, p.size * t + 0.5, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.globalAlpha = 1;
  }

  return { thrust, burst, pulse, sparkle, step, draw };
}

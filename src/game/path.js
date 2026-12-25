// Walking, seeing and finding the way. Levels are { w, h, tiles, block }: tiles 0 is rock, block is props.
import { clamp } from '../core/util.js';

/** Rock, a shutter that is down, or fallen roof: block is 1 for props, and 2 for those two, which nothing sees or shoots through either. */
export const isRock = (L, x, y) => { if (x < 0 || y < 0 || x >= L.w || y >= L.h) return true; const i = (y | 0) * L.w + (x | 0); return L.tiles[i] === 0 || L.block[i] === 2; };
export const isSolid = (L, x, y) => isRock(L, x, y) || L.block[(y | 0) * L.w + (x | 0)] !== 0;

export const isFree = (L, x, y, r) => !isSolid(L, x - r, y - r) && !isSolid(L, x + r, y - r) && !isSolid(L, x - r, y + r) && !isSolid(L, x + r, y + r);

/** Moves with sliding along walls and a small nudge around corners. Returns how far it really went. */
export function moveBody(L, e, dx, dy) {
  const x0 = e.x, y0 = e.y, r = Math.min(e.r, 0.42);
  const steps = Math.max(1, Math.ceil(Math.hypot(dx, dy) / 0.3));
  dx /= steps; dy /= steps;
  for (let i = 0; i < steps; i++) {
    const okX = isFree(L, e.x + dx, e.y, r), okY = isFree(L, e.x, e.y + dy, r);
    if (okX) e.x += dx;
    if (isFree(L, e.x, e.y + dy, r)) e.y += dy;
    if (!okX && Math.abs(dx) > Math.abs(dy) * 2) nudge(L, e, 0, Math.abs(dx) * 0.6, dx, 0, r);
    else if (!okY && Math.abs(dy) > Math.abs(dx) * 2) nudge(L, e, Math.abs(dy) * 0.6, 0, 0, dy, r);
  }
  return Math.hypot(e.x - x0, e.y - y0);
}
function nudge(L, e, nx, ny, dx, dy, r) {
  for (const s of [1, -1]) {
    for (let k = 0.15; k <= 0.5; k += 0.1) {
      const ox = nx ? s * k : 0, oy = ny ? s * k : 0;
      if (isFree(L, e.x + ox + Math.sign(dx) * 0.2, e.y + oy + Math.sign(dy) * 0.2, r) && isFree(L, e.x + s * nx, e.y + s * ny, r)) { e.x += s * nx; e.y += s * ny; return; }
    }
  }
}

/**
 * True if nothing but air lies between two points. Props do not block sight or shots.
 * Walks every tile the line crosses, so a line that clips a corner by a hair counts as blocked, exactly as it does for a bullet.
 */
export function hasLOS(L, x0, y0, x1, y1) {
  const dx = x1 - x0, dy = y1 - y0, sx = Math.sign(dx), sy = Math.sign(dy), ex = x1 | 0, ey = y1 | 0;
  let x = x0 | 0, y = y0 | 0;
  const stepX = dx ? Math.abs(1 / dx) : Infinity, stepY = dy ? Math.abs(1 / dy) : Infinity;
  let tx = dx ? (sx > 0 ? x + 1 - x0 : x0 - x) * stepX : Infinity, ty = dy ? (sy > 0 ? y + 1 - y0 : y0 - y) * stepY : Infinity;
  for (let i = 0; i < 200; i++) {
    if (isRock(L, x, y)) return false;
    if ((x === ex && y === ey) || Math.min(tx, ty) > 1) return true;
    if (tx < ty) { x += sx; tx += stepX; } else { y += sy; ty += stepY; }
  }
  return false;
}
/** Solid things and how wide each one is to a shot, as a radius. What is not listed is too low to stop one. */
export const COVER = { rock: 0.42, crate: 0.42, barrel: 0.32, cart: 0.44, console: 0.4, spine: 0.34, crystal: 0.32, glowsac: 0.36, bulb: 0.32, coral: 0.36, pipe: 0.42, valve: 0.44, locker: 0.4, lamp: 0.15, chest: 0.4, shrine: 0.34, crack: 0.75, lift: 0.48, up: 0.4, sealed: 0.5, pump: 0.48,
  stall: 0.46, wagon: 0.48, conduit: 0.46, skip: 0.46, tyres: 0.36, firedrum: 0.3, neon: 0.16, heap: 0.42, timber: 0.2, lode: 0.42, main: 0.46, manger: 0.42,
  desk: 0.42, partition: 0.46, cabinet: 0.42, plant: 0.3, cooler: 0.28, vending: 0.44, sofa: 0.42, table: 0.48, shutter: 0.75, strip: 0.6,
  notice: 0.3, extinguisher: 0.3, sandbag: 0.47, hatstand: 0.26, heater: 0.36, boiler: 0.48, turbine: 0.48, furnace: 0.48, gauge: 0.22, placard: 0.3, dummy: 0.28 };
/** The solid thing a shot at this point would hit, or null. */
export function coverAt(L, x, y) {
  const tx = x | 0, ty = y | 0; if (x < 0 || y < 0 || tx >= L.w || ty >= L.h || !L.block[ty * L.w + tx]) return null;
  const o = L.objs.find((q) => q.solid && (q.x | 0) === tx && (q.y | 0) === ty), r = o && COVER[o.type];
  return r && Math.hypot(o.x - x, o.y - y) < r ? o : null;
}
/** True if a shot fired from one point would reach the other. ignore: the thing being shot at, if it is scenery. */
export function clearShot(L, x0, y0, x1, y1, ignore = null) {
  if (!hasLOS(L, x0, y0, x1, y1)) return false;
  const n = Math.ceil(Math.hypot(x1 - x0, y1 - y0) / 0.15);
  for (let i = 1; i < n; i++) { const o = coverAt(L, x0 + ((x1 - x0) * i) / n, y0 + ((y1 - y0) * i) / n); if (o && o !== ignore) return false; }
  return true;
}
/** True if a body of radius r can walk straight there without touching rock or props. */
export function walkLine(L, x0, y0, x1, y1, r) {
  const d = Math.hypot(x1 - x0, y1 - y0), n = Math.ceil(d / 0.2);
  for (let i = 1; i <= n; i++) if (!isFree(L, x0 + ((x1 - x0) * i) / n, y0 + ((y1 - y0) * i) / n, r)) return false;
  return true;
}

/** Nearest standable point to a click, so clicking a wall still walks you to it. */
export function nearestFree(L, x, y, r = 0.3, max = 6) {
  if (isFree(L, x, y, r)) return { x, y };
  for (let d = 0.5; d <= max; d += 0.5) {
    let best = null;
    for (let a = 0; a < 16; a++) {
      const px = x + Math.cos((a / 16) * Math.PI * 2) * d, py = y + Math.sin((a / 16) * Math.PI * 2) * d;
      if (isFree(L, px, py, r)) { best = { x: px, y: py }; break; }
    }
    if (best) return best;
  }
  return null;
}

const DIRS = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]];

/** A* over tiles, then pulled straight. Returns a list of points, or null. */
export function findPath(L, x0, y0, x1, y1, r = 0.3) {
  if (walkLine(L, x0, y0, x1, y1, r)) return [{ x: x1, y: y1 }];
  const W = L.w, sx = x0 | 0, sy = y0 | 0, gx = x1 | 0, gy = y1 | 0, N = W * L.h;
  const g = new Float32Array(N).fill(Infinity), from = new Int32Array(N).fill(-1), closed = new Uint8Array(N);
  const heap = [], push = (i, f) => { heap.push([f, i]); let c = heap.length - 1; while (c > 0) { const p = (c - 1) >> 1; if (heap[p][0] <= heap[c][0]) break; [heap[p], heap[c]] = [heap[c], heap[p]]; c = p; } };
  const pop = () => { const top = heap[0], last = heap.pop(); if (heap.length) { heap[0] = last; let p = 0; for (;;) { let c = p * 2 + 1; if (c >= heap.length) break; if (c + 1 < heap.length && heap[c + 1][0] < heap[c][0]) c++; if (heap[p][0] <= heap[c][0]) break; [heap[p], heap[c]] = [heap[c], heap[p]]; p = c; } } return top[1]; };
  const hx = (x, y) => { const a = Math.abs(x - gx), b = Math.abs(y - gy); return Math.max(a, b) + 0.414 * Math.min(a, b); };
  const s = sy * W + sx, goal = gy * W + gx;
  g[s] = 0; push(s, hx(sx, sy));
  let guard = 0;
  while (heap.length && guard++ < 6000) {
    const i = pop();
    if (i === goal) break;
    if (closed[i]) continue;
    closed[i] = 1;
    const x = i % W, y = (i / W) | 0;
    for (const [dx, dy] of DIRS) {
      const nx = x + dx, ny = y + dy;
      if (isSolid(L, nx, ny) || (dx && dy && (isSolid(L, nx, y) || isSolid(L, x, ny)))) continue;
      const j = ny * W + nx, c = g[i] + (dx && dy ? 1.414 : 1);
      if (c < g[j]) { g[j] = c; from[j] = i; push(j, c + hx(nx, ny)); }
    }
  }
  if (goal !== s && from[goal] < 0) return null;
  const pts = [{ x: x1, y: y1 }];
  for (let i = from[goal]; i >= 0 && i !== s; i = from[i]) pts.push({ x: (i % W) + 0.5, y: ((i / W) | 0) + 0.5 });
  pts.reverse();
  const out = [];
  let cx = x0, cy = y0, k = 0;
  while (k < pts.length) {
    let far = k;
    for (let j = Math.min(pts.length - 1, k + 14); j > k; j--) if (walkLine(L, cx, cy, pts[j].x, pts[j].y, r)) { far = j; break; }
    out.push(pts[far]); cx = pts[far].x; cy = pts[far].y; k = far + 1;
  }
  return out;
}

/** Steps to (x, y), or to the nearest of several points, from every tile. The swarm walks downhill on this. */
export function flowField(L, x, y, out, max = 60, others = []) {
  const W = L.w;
  if (!out || out.length !== W * L.h) out = new Int16Array(W * L.h);
  out.fill(-1);
  const q = [(y | 0) * W + (x | 0)];
  out[q[0]] = 0;
  for (const o of others) { const i = (o.y | 0) * W + (o.x | 0); if (out[i] < 0) { out[i] = 0; q.push(i); } }
  for (let h = 0; h < q.length; h++) {
    const i = q[h], d = out[i];
    if (d >= max) continue;
    const cx = i % W, cy = (i / W) | 0;
    for (let k = 0; k < 4; k++) {
      const nx = cx + DIRS[k][0], ny = cy + DIRS[k][1], j = ny * W + nx;
      if (isSolid(L, nx, ny) || out[j] >= 0) continue;
      out[j] = d + 1; q.push(j);
    }
  }
  return out;
}
/** Direction downhill from a point, or null if there is no way. */
export function flowDir(L, flow, x, y) {
  const cx = x | 0, cy = y | 0, here = flow[cy * L.w + cx];
  let best = here < 0 ? 9999 : here, bx = 0, by = 0, found = false;
  for (const [dx, dy] of DIRS) {
    const nx = cx + dx, ny = cy + dy;
    if (isSolid(L, nx, ny) || (dx && dy && (isSolid(L, nx, cy) || isSolid(L, cx, ny)))) continue;
    const d = flow[ny * L.w + nx];
    if (d >= 0 && d < best) { best = d; bx = nx + 0.5 - x; by = ny + 0.5 - y; found = true; }
  }
  if (!found) return null;
  const m = Math.hypot(bx, by) || 1;
  return { x: bx / m, y: by / m };
}

/** Marks tiles the player can see now (L.seen) and ever (L.explored). */
export function updateSight(L, x, y, radius) {
  L.seen.fill(0);
  const R = Math.ceil(radius), cx = x | 0, cy = y | 0;
  for (let ty = clamp(cy - R, 0, L.h - 1); ty <= clamp(cy + R, 0, L.h - 1); ty++) {
    for (let tx = clamp(cx - R, 0, L.w - 1); tx <= clamp(cx + R, 0, L.w - 1); tx++) {
      const dx = tx + 0.5 - x, dy = ty + 0.5 - y, d = Math.hypot(dx, dy);
      if (d > radius + 0.5) continue;
      let ok = true;
      const n = Math.ceil(d / 0.25);
      for (let i = 1; i < n; i++) {
        const px = x + (dx * i) / n, py = y + (dy * i) / n;
        if ((px | 0) === tx && (py | 0) === ty) break;
        if (isRock(L, px, py)) { ok = false; break; }
      }
      if (ok) { const i = ty * L.w + tx; L.seen[i] = 1; if (!L.explored[i]) { L.explored[i] = 1; L.mapDirty = true; } }
    }
  }
}

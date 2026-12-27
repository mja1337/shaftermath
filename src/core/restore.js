// Restore points: older copies of every character and the stash, for when the save itself goes bad. They live in a store of their own, so damage to one leaves the other alone.
import { snapshot } from './save.js';

/** every: how far apart they are, in milliseconds. last: how many of the newest stay. days: how many earlier days keep their last one, so a mistake can still be undone the day after. */
export const KEEP = { every: 300e3, last: 6, days: 3 };

let base = null;
const open = () => (base ||= new Promise((ok, no) => { const q = indexedDB.open('shaftermath', 1); q.onupgradeneeded = () => q.result.createObjectStore('points', { keyPath: 'at' }); q.onsuccess = () => { q.result.onversionchange = () => { q.result.close(); base = null; }; ok(q.result); }; q.onerror = () => no(q.error); q.onblocked = () => no(new Error('Blocked')); }));
const ask = async (mode, f) => { const d = await open(); return new Promise((ok, no) => { const t = d.transaction('points', mode), r = f(t.objectStore('points')); t.oncomplete = () => ok(r?.result); t.onerror = t.onabort = () => no(t.error); }); };
/** Where they are kept. Tests put something simpler here. */
export const store = { all: () => ask('readonly', (s) => s.getAll()), put: (p) => ask('readwrite', (s) => s.put(p)), drop: (at) => ask('readwrite', (s) => s.delete(at)) };

const day = (t) => new Date(t).toDateString();
/** Which of these times have had their day: all but the newest few, and the last one from each of the latest days before today. */
export function stale(ats, now = Date.now()) {
  const l = [...ats].sort((a, b) => b - a), keep = new Set(l.slice(0, KEEP.last)), days = new Set([day(now)]);
  for (const t of l) if (!days.has(day(t)) && days.size <= KEEP.days) { days.add(day(t)); keep.add(t); }
  return l.filter((t) => !keep.has(t));
}
let last = null;
/** Puts everything as it is now aside, if the last time was a while ago. force: whenever that was. Returns whether it did. */
export async function setAside(force = false, now = Date.now()) {
  try {
    if (last === null) last = Math.max(0, ...(await store.all()).map((p) => p.at)); if (!force && now >= last && now - last < KEEP.every) return false;
    const was = last; last = now; const text = snapshot(); if (!text) return false; const { heroes } = JSON.parse(text), who = Object.values(heroes).filter((h) => !h.dead).sort((a, b) => (b.savedAt || 0) - (a.savedAt || 0)).map((h) => ({ name: h.name, level: h.level, cls: h.cls }));
    if (!who.length) { last = was; return false; } await store.put({ at: now, text, who }); for (const at of stale((await store.all()).map((p) => p.at), now)) await store.drop(at); return true;
  } catch { return false; } // a browser that keeps nothing here still has the normal save
}
/** All of them, the newest first: [{ at, text, who: [{ name, level, cls }] }]. */
export async function points() { try { return (await store.all()).sort((a, b) => b.at - a.at); } catch { return []; } }

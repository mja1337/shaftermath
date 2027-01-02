import { Game } from './game/world.js';
import { createRenderer } from './render/create.js';
import { Input } from './core/input.js';
import { handheld } from './core/touch.js';
import { Controls } from './ui/controls.js';
import { UI } from './ui/ui.js';
import { dress, paintIcons } from './ui/skin.js';
import { openAlbum } from './render/icons.js';
import { initAudio, setVolume, setScore, sleep, tend } from './core/audio.js';
import { Ears } from './ui/ears.js';
import { loadHeroes, settings, saveSettings, freshStash } from './core/save.js';
import { Host, Guest } from './net/party.js';
import { Lobby, HELPER, greet, joinGame } from './net/lobby.js';
import { OnlineLobby, joinOnline } from './net/online.js';
import { Knock } from './net/knock.js';
import { machine } from './net/journal.js';
import { Invitation, answer } from './net/invite.js';
import { traces, report as trails } from './net/trace.js';
import { kindOf } from './core/code.js';
import { device, hold, playing, cutOff, awake } from './core/keep.js';
import { setAside } from './core/restore.js';
import { tell, fault } from './ui/tell.js';
import { VERSION } from './net/pack.js';
import { Perf, Bench } from './ui/perf.js';
import { Near } from './render/near.js';
import { oldSheet } from './ui/iphone.js';

oldSheet(); const canvas = document.getElementById('game');
const input = new Input(canvas); let renderer = null;
/** Invitations nobody has answered yet, and a line to other tabs of this browser, because a reply may be opened as a page of its own. */
const calls = new Map(), tabs = new BroadcastChannel('shaftermath'), hangUp = () => { for (const i of calls.values()) i.close(); calls.clear(); }; let heard = null, elsewhere = false;
tabs.onmessage = ({ data }) => { if (data?.said) heard?.(data.said); else if (data?.ask === 'open') { if (G) tabs.postMessage({ open: true }); } else if (data?.open) elsewhere = true; else if (typeof data?.reply === 'string') { let id = ''; try { id = JSON.parse(data.reply).id; } catch { return; } if (calls.has(id)) { tabs.postMessage({ said: 'taken' }); ui.answered(data.reply); } else if (G && !G.guest) tabs.postMessage({ said: 'spent' }); } };
const controls = new Controls(input, null);
let G = null, lobby = null, knock = null, bench = null, lastOnline = '';
const perf = new Perf();
/** The mouse wheel looks closer, except over a panel, where it scrolls. A trackpad says a pinch is the wheel with Ctrl held down, in small steps. */
const near = new Near(settings.near); let nearT = 0;
input.onWheel = (e) => {
  if (!G || ui.screen || bench || ui.touch || e.target.closest?.('.panel, .modal')) return; e.preventDefault(); if (Math.abs(e.deltaX) > Math.abs(e.deltaY)) return;
  const dy = e.deltaY * [1, 33, 400][e.deltaMode || 0]; if (near.turn(dy, e.ctrlKey && Math.abs(dy) < 40)) { clearTimeout(nearT); nearT = setTimeout(() => { settings.near = near.want; saveSettings(); }, 500); }
};
/** The loading screen, which index.html puts up before anything else has arrived. dressed: how much of the interface has its pictures. */
let boot = globalThis.boot, dressed = 0;
const alive = (id) => { const hero = loadHeroes().find((h) => h.id === id); return hero && !hero.dead ? hero : null; };
const start = (hero, join) => { G = new Game(hero, ui, join); ui.attach(G); asideT = 3; expose(); };
const quality = () => `${settings.graphics}${renderer.quality ? `, ${renderer.quality} now` : ', Classic 2D'}`;
const about = () => ({ name: G.hero.name, level: G.hero.level, hardcore: Boolean(G.hero.hardcore), players: G.party?.size || 1 });

const ui = new UI(input, {
  report: () => tell(G, { renderer, perf, deaths: ui.deaths, input: input.device }) + (traces.length ? `\n\nConnections\n${trails()}` : ''),
  play(id) { hold(); const hero = alive(id); if (hero) start(hero); else { ui.toast('That character is gone', '#ff9a8a'); ui.dirty = true; } },
  quit() { G?.party?.close(); lobby?.close(); lobby = null; G = null; hangUp(); expose(); },
  /** Opens your game online via Cloudflare signaling + TURN. */
  async onlineHost() {
    const game = G, l = new OnlineLobby((link) => { if (G === game && game.party) game.party.knock(link); else link.close(); }, () => { ui.toast('The online room closed', '#ffcf8a'); });
    await l.start(); if (G !== game) { l.close(); throw new Error('You left the game'); }
    lobby = l; l.online = true; G.party ||= new Host(G); return l;
  },
  /** Opens your game to the network. */
  async host() {
    const game = G, l = new Lobby((link) => { if (G === game && game.party) game.party.knock(link); else link.close(); }, () => { ui.toast('The local server stopped, so nobody new can join', '#ffcf8a'); }, ui.found?.off ? HELPER : '');
    await l.open(about()); if (G !== game) { l.close(); throw new Error('You left the game'); }
    lobby = l; const p = game.party = new Host(game); p.journal = l.journal; p.note(`Co-op game opened by ${game.hero.name}, level ${game.hero.level} ${game.hero.cls}. ${new Date().toLocaleString()}, game version ${VERSION}`); p.note(`Shift: Threat Level ${game.run.tier}, seed ${game.run.seed}, in ${game.level.floor ? `floor ${game.level.floor}` : 'town'}`); p.note(`Host's computer: ${machine(quality())}`); return l;
  },
  unhost() { G?.party?.close(); lobby?.close(); lobby = null; hangUp(); },
  /** The same without a local server: a link there, a link back. Each invitation waits here until its reply comes. */
  async invite() { const i = await new Invitation().open(); calls.set(i.id, i); return i; },
  sealed: (i, address) => i.code(about(), address),
  waiting: (id) => calls.has(String(id)),
  async letIn(d) {
    const i = calls.get(String(d?.id)), game = G; if (!i) throw new Error('That reply is for an earlier link'); calls.delete(i.id); const link = await i.accept(d);
    if (G !== game || !G) { link.close(); throw new Error('You left the game'); } (G.party ||= new Host(G)).knock(link); return link;
  },
  /** Asks the other tabs whose reply this is. Gives 'taken', 'spent' if a game is open there but that link has been used, or nothing. */
  handOver: (json) => new Promise((ok) => { let last = ''; heard = (said) => { last = said; if (said === 'taken') ok(said); }; tabs.postMessage({ reply: json }); setTimeout(() => ok(last), 900); }),
  /** A friend answers an invitation. ready() gets what they have to send back. Then it waits for the host to paste it in. */
  async answer(id, by, wanted, ready) {
    const hero = alive(id); if (!hero) throw new Error('That character is gone');
    const a = await answer(by, hero); if (!wanted()) { a.close(); return; } ready(a); const { link, welcome } = await a.joined(); if (!wanted()) { link.close(); return; }
    start(hero, (g) => new Guest(g, link, welcome)); G.party?.tell('about', machine(quality()));
  },
  /** Six digits: gets ready before they are typed, and knocks once they are. Gives the game that answered, with the line to it. */
  ready() { if (!knock || knock.link.closed || knock.win) { knock?.close(); knock = new Knock(); } },
  async knock(code) { this.ready(); const k = knock, game = await k.go(code, device().app && device().ios); if (knock === k) knock = null; return game; },
  /** What the small window said, when the player had to carry it over. Returns whether anybody was waiting for it. */
  knocked(d) { if (!knock?.paste) return false; knock.paste(d); return true; },
  away() { knock?.close(); knock = null; },
  /** Goes in with this character, over a line that is open already. */
  async enter(id, line, wanted) {
    const hero = alive(id); if (!hero) throw new Error('That character is gone'); if (line.closed) throw new Error('That game is closed');
    const { link, welcome } = await greet(line, hero); if (!wanted()) { link.close(); return; }
    start(hero, (g) => new Guest(g, link, welcome)); G.party?.tell('about', machine(quality()));
  },
  /** Joins an online room by code. */
  async joinOnline(id, code, wanted) {
    const hero = alive(id); if (!hero) throw new Error('That character is gone');
    const clean = String(code || '').trim().toUpperCase();
    const { link, welcome } = await joinOnline(clean, hero); if (!wanted()) { link.close(); return; }
    lastOnline = settings.roomCode = clean; saveSettings(); ui.rejoinCode = null;
    start(hero, (g) => new Guest(g, link, welcome)); G.party?.tell('about', machine(quality()));
  },
  /** Rejoins the last online room directly from town after a disconnect. */
  async rejoin(id, code) {
    const game = G, hero = alive(id); if (!hero) throw new Error('That character is gone');
    const clean = String(code || '').trim().toUpperCase();
    const { link, welcome } = await joinOnline(clean, hero); if (G !== game) { link.close(); return; }
    lastOnline = settings.roomCode = clean; saveSettings(); ui.rejoinCode = null; ui.screen = null; ui.dirty = true;
    start(hero, (g) => new Guest(g, link, welcome)); G.party?.tell('about', machine(quality()));
    ui.toast(`Rejoined room ${clean}`, '#9fe8ff');
  },
  /** Joins the open game on this network. wanted() is false once the player has given up waiting. */
  async join(id, wanted) {
    const hero = alive(id); if (!hero) throw new Error('That character is gone');
    const { link, welcome } = await joinGame(hero); if (!wanted()) { link.close(); return; }
    start(hero, (g) => new Guest(g, link, welcome)); G.party?.tell('about', machine(quality()));
  },
  /** The host has gone. Carry on in your own town, with everything you had. */
  alone(why) {
    const { hero } = G, canRejoin = why === 'lost' && lastOnline; if (G.p.dead) G.revive(); G.save();
    ui.rejoinCode = canRejoin ? lastOnline : null; start(hero);
    ui.banner({ removed: 'The host removed you', lost: 'Lost the connection' }[why] || 'The game has ended', canRejoin ? `You are in your own town. Open Menu to rejoin room ${lastOnline}` : why === 'lost' ? 'You are in your own town. To go back in: Menu, Save and quit, Join a friend' : 'You are back in your own town', '#ffcf8a');
  },
  graphics() { setRenderer(); layout(); }, layout() { if (renderer) layout(); },
  /** Plays the benchmark, while your own game waits. */
  bench() { if (G?.party || bench || !renderer.T) return; setVolume(0, true); bench = new Bench(renderer, (what, at) => { ui.benchAt = { what, at }; ui.dirty = true; }, benched); },
  benchStop() { bench?.end(false); },
  portrait(c, look) { if (!renderer.studio) return false; if (look.def) renderer.studio.mugshot(c, look); else if (look.npc) renderer.studio.sitter(c, look); else renderer.studio.portrait(c, look); return true; },
});
const benched = (R) => { bench = null; volume(); layout(); ui.benched(R); };
/** Called at the start, when the graphics setting changes, and if 3D stops working. */
function setRenderer() { renderer = createRenderer(canvas, (why) => { setRenderer(); layout(); if (why === 'slow') ui.toast('It runs better in Classic 2D here, so the game has switched to it. Performance in the menu has the other settings', '#9fe8ff'); if (why === 'lost') { fault(new Error(`3D was lost ${document.hidden ? 'in the background' : 'while playing'}, and is being built again`)); setTimeout(() => { if (!renderer.is3d) ui.toast('One moment, 3D is coming back', '#9fe8ff'); }, 1500); } }); controls.r = renderer; const r = renderer; r.near = near; r.moving = settings.moves ?? !matchMedia('(prefers-reduced-motion: reduce)').matches; r.loading?.then(() => { ui.dirty = true; return dress(r.studio); }).then(() => { ui.reskin(); dressed = 0.5; return paintIcons(() => (boot ? 0 : 30)); }).catch((e) => console.warn('Interface pictures unavailable:', e)).then(() => { dressed = 1; }); if (globalThis.shaftermath) expose(); }
setRenderer(); openAlbum(() => ui.reskin()).catch((e) => console.warn('Item pictures unavailable:', e));
const ears = new Ears(), volume = () => setVolume(settings.volume, settings.muted, settings.music), wake = () => { setScore(settings.score); initAudio(); volume(); };
for (const e of ['pointerdown', 'keydown']) addEventListener(e, wake);
for (const e of ['pointerup', 'touchend']) addEventListener(e, (q) => { if (q.pointerType !== 'mouse') wake(); }, true); // on a phone, sound may only start when the finger lifts

function layout() {
  renderer.resize();
  // Panels are laid out at a fixed size and scaled to fit smaller windows
  ui.scale = Math.min(1.25, innerHeight / 660, innerWidth / 900); ui.crowded(); ui.tall = ui.touch && innerHeight > innerWidth; document.body.classList.toggle('upright', ui.upright); renderer.corner = ui.touch ? ui.thumbs.layout() : null; if (ui.touch) ui.dirty = true;
  document.documentElement.style.setProperty('--ps', ui.scale);
  document.documentElement.style.setProperty('--hs', Math.min(1.15, Math.max(0.62, innerWidth / 1000)));
}
input.touch.listen({ zone: (el, x, y) => ui.thumbs.zone(el, x, y), first: () => input.use('touch'), press: (el) => ui.thumbs.press(el), tap: (x, y) => ui.thumbs.tap(x, y), flick: (...a) => ui.thumbs.flick(...a) }); if (handheld()) input.use('touch');
addEventListener('resize', layout); layout();
// Leaving the page. The browser asks first, in its own words, if anything here has been clicked or pressed. The answer may be to stay, so nothing is given up until the page really goes
let leaving = false; const keep = () => { if (G && !G.p.dead) G.save(); };
addEventListener('beforeunload', (e) => { if (!G) return; keep(); if (!leaving) { e.preventDefault(); e.returnValue = true; } });
addEventListener('pagehide', () => { leaving = true; if (G?.down && !G.hero.hardcore) { G.payDeath(G.down.lost); G.save(); } else keep(); G?.party?.close(); mark(false); });
addEventListener('pageshow', (e) => { if (e.persisted && G) { leaving = true; location.reload(); } }); // the browser kept the page and brought it back, but everybody else has gone

let last = performance.now(), trips = 0, clean = 0;
/** One mistake in one frame must not stop the game, so the next frame always comes. */
function frame(now) {
  try { step(now); if (trips && ++clean >= 60) { trips = 0; clean = 0; } } catch (e) { clean = 0; stumble(e); }
  input.clear(); requestAnimationFrame(frame);
}
/** Logs the first of a run of errors. After thirty errors without a clean second, it tries Classic 2D, and then asks for a reload. */
function stumble(e) {
  if (!trips++) { console.error(e); fault(e); G?.party?.oops(e); }
  if (trips === 30 && renderer.onLost) { G?.save(); renderer.onLost(e); ui.toast('The 3D picture stopped working, so this is Classic 2D. Reload the page to try 3D again', '#ffcf8a'); }
  if (trips === 90) { G?.save(); ui.toast('Something is stuck. Your character is saved. If you can, copy a report from the menu, then reload the page', '#ffcf8a'); }
}
function step(now) {
  if (G?.party) { const q = G.pace ||= { n: 0, sum: 0, worst: 0 }, ms = now - last; q.n++; q.sum += ms; q.worst = Math.max(q.worst, ms); }
  const ms = now - last, dt = Math.min(0.05, ms / 1000), began = performance.now(); last = now;
  input.poll(); if (boot) { input.clear(); input.pad.hit.fill(false); }
  if (input.pad.hit.some(Boolean)) wake();
  renderer.at = now; if (bench) { if (bench.r !== renderer) benched(null); else bench.frame(ms); ui.update(dt); return; }
  controls.overUi = Boolean(ui.hover) || ui.screen !== null;
  // Dropping: click the ground while holding an item
  if (G?.hero.held && input.mouse.leftHit) { G.dropItem(G.hero.held); G.hero.held = null; input.mouse.leftHit = input.mouse.left = false; ui.dirty = true; }
  if (ui.touch && ui.busy) input.touch.letGo();
  if (G && !ui.paused) {
    const steps = dt > 0.022 ? 2 : 1;
    for (let i = 0; i < steps && G; i++) { const ctl = ui.screen ? controls.none(G) : controls.read(G, dt / steps, ui.busy); G.update(dt / steps, ctl); input.mouse.leftHit = false; }
    ui.focus = controls.focus; ui.typed = controls.typed;
  }
  ears.update(G, dt, Boolean(G && ui.paused)); tend(); ui.edges(ears.pulse);
  ui.update(dt); if (ui.touch) ui.thumbs.update(controls, (x, y) => renderer.toPage(x, y));
  const ruled = performance.now(); if (G) { renderer.mapMode = ui.touch ? settings.map || 1 : settings.map === 1 && ui.noMap ? 0 : settings.map; renderer.draw(G, dt, { focus: ui.busy && ui.pad ? null : controls.focus, eyed: controls.eyed, showNumbers: settings.numbers }); } else renderer.idle(dt);
  ui.lesson.update(dt, G, (x, y, z) => renderer.toPage(x, y, z)); const done = performance.now(); renderer.script = done - began; perf.frame(ms, ruled - began, done - ruled, renderer, G);
  if (boot) loading();
  if (lobby && G && (tellT -= dt) <= 0) { tellT = 1; lobby.tell?.(about()); }
  if (G && (markT -= dt) <= 0) { markT = 4; mark(); } if ((lampT -= dt) <= 0) { lampT = 2; if (handheld()) awake(Boolean(G?.party || ui.reply || (ui.invite && ui.screen === 'friends'))); }
  if (G && !G.duel && (asideT -= dt) <= 0) { asideT = 30; setAside(); }
}
let tellT = 0, markT = 0, asideT = 0, lampT = 0;
/** What is being played, for the title screen to mention if the page goes away in the middle of it. A phone may close one that is hidden, and that is no accident. */
const mark = (on = !leaving && (!document.hidden || !handheld())) => playing(G && on ? { mins: performance.now() / 60000, floor: G.level.floor, on: quality(), team: G.party?.size || 1, host: G.guest ? G.party?.team.get(0)?.hero.name : '', id: G.hero.id, at: Date.now() } : null);
// The note may belong to a game that is still open in another tab, so that is asked first
tabs.postMessage({ ask: 'open' }); setTimeout(() => { if (elsewhere || G) return; ui.cut = cutOff(); ui.dirty = true; if (ui.cut) fault(new Error(`${handheld() ? 'The phone closed the game' : 'The game was cut off'} last time: ${ui.cut.mins} min in, on ${ui.cut.floor ? `floor ${ui.cut.floor}` : 'the town'}, ${ui.cut.on}${ui.cut.team > 1 ? `, ${ui.cut.team} players` : ''}`)); }, 300); document.addEventListener('visibilitychange', () => mark());
/** Moves the loading bar, and lifts it once the first pictures are up. Classic 2D has nothing to wait for. */
function loading() {
  const r = renderer, scene = Math.min(1, r.shown / 3); if (r.loading) boot.tell(0.25 + 0.55 * r.progress + 0.1 * scene + 0.1 * dressed, r.ready ? 'Lighting the lamps' : r.stage);
  if (r.loading && (scene < 1 || dressed < 1)) return; boot.off(); boot = null; document.getElementById('ui').inert = false;
}
// A lone game stops while its tab is hidden, so its sound does too. In co-op the fight goes on, and you should hear it
document.addEventListener('visibilitychange', () => { if (document.hidden) keep(); else { freshStash(); ui.dirty = true; } input.touch.letGo(); if (!G?.party || handheld()) sleep(document.hidden); }); // a phone stops the page anyway, and its sound only comes back if it was put to sleep
requestAnimationFrame(frame);
// In co-op the others are still playing when this window is hidden, so the rules keep running without the picture
new Worker(new URL('./core/beat.js', import.meta.url), { type: 'module' }).onmessage = () => {
  const now = performance.now(), gap = (now - last) / 1000; if (!G?.party || gap < 0.12) return; last = now;
  for (let left = Math.min(gap, 0.5); left > 0.001 && G; left -= 1 / 30) G.update(Math.min(left, 1 / 30), controls.none(G));
  if (lobby && G && (tellT -= gap) <= 0) { tellT = 1; lobby.tell?.(about()); }
};

addEventListener('error', (e) => fault(e.error || e.message)); addEventListener('unhandledrejection', (e) => fault(e.reason));
// Somebody opened a link with a character in it. It leaves the address bar at once, so loading the page again does not ask twice
const visitor = () => { const link = location.hash; if (!kindOf(link)) return; history.replaceState(null, '', location.pathname + location.search); ui.arrive(link); };
addEventListener('hashchange', visitor); visitor();

/** Handy in the browser console, and for tests. */
function expose() { globalThis.shaftermath = { get G() { return G; }, ui, input, renderer, controls, perf, get bench() { return bench; } }; }
expose();

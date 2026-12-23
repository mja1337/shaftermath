// Title screen, character creation, pause menu, controls list and the death screen.
import { CLASSES, classSkills } from '../data/classes.js';
import { loadHeroes, settings } from '../core/save.js';
import { GRAPHICS, support } from '../render/create.js';
import { glyph } from '../render/icons.js';
import { esc } from './tooltip.js';

const NAMES = ['Rook', 'Tamsin', 'Brandt', 'Ilse', 'Kovac', 'Mercer', 'Odell', 'Pike', 'Sabine', 'Teague', 'Vance', 'Wren', 'Ash', 'Cole', 'Dara', 'Finn'];
export const randomName = () => NAMES[Math.floor(Math.random() * NAMES.length)];
const b = (act, label, cls = '', d = '') => `<button class="btn ${cls}" data-nav data-act="${act}" ${d}>${label}</button>`;

/** The saved characters. fits: which of them can be picked here. */
const heroList = (ui, heroes, act, fits) => heroes.map((h) => `<div class="hero-row ${h.dead ? 'dead' : ''}"><button class="hero" data-nav data-act="${act}" data-id="${h.id}" ${fits(h) ? '' : 'aria-disabled="true"'}><i style="background:${CLASSES[h.cls].color}"></i><span><b>${esc(h.name)}</b><small>${h.dead ? 'Lost in the mine at' : ''} Level ${h.level} ${CLASSES[h.cls].name}${h.hardcore ? ' · Hardcore' : ''}</small></span></button><button class="del" data-nav data-act="delete" data-id="${h.id}" aria-label="Delete ${esc(h.name)}">${ui.confirm === h.id ? 'Sure?' : '×'}</button></div>`).join('');
const count = (n) => `${n} of 4 players`;

export function titleScreen(ui) {
  const heroes = loadHeroes(), g = ui.found?.game, list = heroList(ui, heroes, 'play', (h) => !h.dead);
  const friend = g ? `<div class="open-game">${b('joinlist', `Join ${esc(g.name)}’s game<small>${count(g.players)}${g.hardcore ? ' · Hardcore' : ''}</small>`, 'primary wide', g.players >= 4 ? 'aria-disabled="true"' : '')}</div>` : '';
  return `<div class="title"><div class="logo"><h1>SHAFTERMATH</h1><p>The mine went quiet. Go and find out why.</p></div><div class="title-body">${friend}${heroes.length ? `<div class="heroes">${list}</div>` : ''}${b('create', 'New character', heroes.length || g ? '' : 'primary')}<div class="pair">${b('controls', 'Controls')}${b('import', 'Import save')}${heroes.length ? b('export', 'Export save') : ''}</div>${graphicsRow()}</div><p class="foot">Mouse and keyboard, or an Xbox controller. Press any button to wake the controller.</p></div>`;
}
/** Pick who to bring into someone else's game. */
export function joinScreen(ui) {
  const g = ui.joining, heroes = loadHeroes(), fit = heroes.filter((h) => !h.dead && Boolean(h.hardcore) === g.hardcore), kind = g.hardcore ? 'Hardcore ' : '';
  return `<div class="title"><div class="logo small"><h1>Join ${esc(g.name)}</h1><p>${count(g.players)}${g.hardcore ? ' · Hardcore' : ''}</p></div><div class="title-body">${ui.problem ? `<p class="problem" role="alert">${esc(ui.problem)}</p>` : ''}${fit.length ? `<div class="heroes">${heroList(ui, fit, 'join', () => true)}</div>` : `<p class="note center">You need a ${kind}character on this computer to join.</p>`}${b('create', `New ${kind}character`, fit.length ? '' : 'primary')}<div class="pair">${b('title', 'Back')}${b('import', 'Import save')}</div></div><p class="foot">Characters are kept in this browser, at this address. Export a save to move them to another one.</p></div>`;
}
export const connectingScreen = (ui) => `<div class="modal small"><h2>Joining ${esc(ui.joining.name)}</h2><p>Connecting the two computers. This can take a few seconds.</p>${b('joincancel', 'Cancel', 'wide')}</div>`;
/** The host's side: open the game, show friends where to go, and see who is in. */
export function friendsScreen(ui) {
  const { G, hosting: h } = ui, team = G.party ? [...G.party.team.values()] : [];
  if (!h?.urls) return `<div class="modal small"><h2>Play with friends</h2><p>Up to four players on the same Wi-Fi, each on their own computer. Yours runs the game, so keep this page open.</p><p>Monsters get tougher for each player on the floor. Everyone gets their own loot.</p>${ui.problem ? `<p class="problem" role="alert">${esc(ui.problem)}</p>` : ''}${ui.found && !ui.found.off && ui.found.host ? `${b('host', h ? 'Opening…' : 'Open to this Wi-Fi', 'primary wide', h ? 'aria-disabled="true"' : '')}<p class="note">While it is open, anyone on this network can load the game from this computer and join. Nothing else on it is shared.</p>` : `<p class="note">${ui.found && !ui.found.off ? 'To host, start the game on your own computer. This copy came from someone else’s.' : 'This cannot be done from this page. <a href="https://github.com/mja1337/shaftermath#play-with-friends" target="_blank" rel="noopener">Download the game</a>, then double-click <b>Play on Mac</b> or <b>Play on Windows</b>.'}</p>`}${b('friendsback', 'Back', 'wide')}</div>`;
  return `<div class="modal small friends"><h2>Open to friends</h2><p>On their computer, open this address in Chrome or Edge:</p>${h.urls.map((u, i) => `${i === 1 ? '<p class="note">If that one does not load, try:</p>' : ''}<div class="address ${i ? 'other' : ''}">${esc(u)}</div>`).join('')}<h3 class="sec">${count(team.length + 1)}</h3>${team.map((a) => `<div class="friend"><i style="background:${CLASSES[a.hero.cls].color}"></i><span>${esc(a.hero.name)}<small>Level ${a.hero.level} ${CLASSES[a.hero.cls].name}</small></span>${b('kick', 'Remove', '', `data-i="${a.seat}" aria-label="Remove ${esc(a.hero.name)}"`)}</div>`).join('') || '<p class="note">Nobody has joined yet.</p>'}<div class="gap"></div>${b('friendsback', 'Back to the game', 'primary wide')}${b('unhost', 'Stop sharing', 'wide')}</div>`;
}
export function createScreen(ui) {
  const c = ui.create, cls = CLASSES[c.cls];
  return `<div class="title"><div class="logo small"><h1>Sign on</h1></div><div class="classes">${Object.entries(CLASSES).map(([k, v]) => `<button class="class ${k === c.cls ? 'sel' : ''}" data-nav data-act="pickclass" data-k="${k}" style="--cc:${v.color}"><canvas data-portrait="${k}" width="352" height="352"></canvas><b>${v.name}</b><small>${v.tag}</small></button>`).join('')}</div>
    <div class="class-info"><p>${cls.blurb}</p><div class="glyphs">${classSkills(c.cls).map((s) => `<span title="${s.name}">${glyph(s.icon, s.el)}</span>`).join('')}</div></div>
    <div class="form"><label>Name <input id="hero-name" maxlength="14" value="${esc(c.name)}" autocomplete="off" spellcheck="false"></label>${b('reroll', 'Random name')}${ui.joining ? '' : b('hardcore', `Hardcore: ${c.hardcore ? 'On' : 'Off'}`, c.hardcore ? 'danger' : '')}</div>
    ${c.hardcore ? '<p class="note center">One life. When this character dies, they stay dead.</p>' : ''}<div class="pair">${b('back', 'Back')}${b('start', ui.joining ? `Join ${esc(ui.joining.name)}` : 'Go down', 'primary')}</div></div>`;
}
export function controlsScreen() {
  const row = (a, k, p) => `<tr><td>${a}</td><td>${k}</td><td>${p}</td></tr>`;
  return `<div class="modal"><h2>Controls</h2><table><tr><th></th><th>Mouse and keyboard</th><th>Xbox controller</th></tr>${row('Move', 'W A S D, or left click and hold', 'Left stick')}${row('Attack, talk, pick up', 'Left click. F uses what is nearest', 'A')}${row('Aim', 'Cursor', 'Automatic, or right stick')}${row('Skills', 'Right click, 1 2 3 4', 'X Y B RB RT')}${row('Stim / energy cell', 'Q / E', 'LB / LT')}${row('Swap weapon set', 'X', 'Click the right stick')}${row('Recall beacon', 'T', 'D-pad up')}${row('Map', 'Tab', 'D-pad down')}${row('Inventory', 'I', 'View')}${row('Character / skills', 'C / K', 'D-pad left / right')}${row('Attack without moving', 'Shift + click', '')}${row('Equip, sell, move', 'Right click an item', 'X')}${row('Menu', 'Esc', 'Menu')}${row('Help a downed teammate', 'Stand next to them', 'Stand next to them')}</table>${b('controlsback', 'Back', 'primary')}</div>`;
}
const graphicsRow = () => `<div class="stepper"><span>Graphics</span>${b('graphics', '−', '', 'data-d="-1" aria-label="Lower graphics quality"')}<b class="wide-b">${support.ok ? GRAPHICS[settings.graphics] || 'Auto' : 'Classic 2D'}</b>${b('graphics', '+', '', 'data-d="1" aria-label="Higher graphics quality"')}</div>${support.ok ? '' : '<p class="note center">3D graphics are not available in this browser.</p>'}`;
export function pauseScreen(ui) {
  const v = Math.round(settings.volume * 10), { G } = ui, n = G.party?.size || 0, quit = G.guest ? ['Leave the game', 'Your character is saved. You can join again while the game is open.'] : n > 1 ? ['Save and quit to title', 'The game does not stop while this is open. Quitting ends it for your friends too.'] : ['Save and quit to title', 'Leaving the mine puts you back in town. The layout is kept.'];
  return `<div class="modal small"><h2>${n ? 'Menu' : 'Paused'}</h2>${b('resume', 'Resume', 'primary wide')}${G.guest ? '' : b('friends', n ? `Friends: ${count(n)}` : 'Play with friends', 'wide')}${b('controls', 'Controls', 'wide')}<div class="stepper"><span>Sound</span>${b('vol', '−', '', 'data-d="-1" aria-label="Quieter"')}<b>${settings.muted ? 'Off' : v}</b>${b('vol', '+', '', 'data-d="1" aria-label="Louder"')}</div><div class="stepper"><span>Music</span>${b('music', '−', '', 'data-d="-1" aria-label="Quieter music"')}<b>${settings.music ? Math.round(settings.music * 10) : 'Off'}</b>${b('music', '+', '', 'data-d="1" aria-label="Louder music"')}</div>${graphicsRow()}${b('numbers', `Damage numbers: ${settings.numbers ? 'On' : 'Off'}`, 'wide')}${b('export', 'Export save', 'wide')}${b('quit', quit[0], 'wide')}<p class="note center">${quit[1]}</p></div>`;
}
export function deathScreen(ui) {
  const d = ui.death;
  if (d.down) return `<div class="modal small death down"><h2>You are down</h2><p>A teammate can get you up by standing next to you.</p><div class="help"><i></i></div>${b('giveup', ui.confirm === 'giveup' ? 'Sure? This is final' : d.hardcore ? 'Give up. This character dies for good' : 'Give up and wake in town', d.hardcore ? 'danger wide' : 'wide', d.wait ? 'aria-disabled="true"' : '')}<p class="note center">${d.hardcore ? 'Hardcore characters do not come back.' : `Giving up costs ${d.lost} credits and leaves your gear on your body.`}</p></div>`;
  return `<div class="modal small death"><h2>${d.hardcore ? 'Lost to the mine' : 'You died'}</h2><p>${d.killer ? `Killed by ${esc(d.killer)}.` : 'The mine got you.'}</p>${d.hardcore ? '<p>Hardcore characters do not come back.</p>' : `<p>You lost ${d.lost} credits. Your equipped gear is on your body, where you fell.</p>`}${d.hardcore ? b('quit', 'To the title screen', 'primary wide') : b('respawn', 'Wake up in town', 'primary wide')}</div>`;
}

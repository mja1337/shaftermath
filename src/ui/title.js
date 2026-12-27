// Title screen, character creation, pause menu, controls list and the death screen.
import { CLASSES, classSkills } from '../data/classes.js';
import { loadHeroes, settings, canSave } from '../core/save.js';
import { GRAPHICS, support } from '../render/create.js';
import { glyph } from '../render/icons.js';
import { esc } from './tooltip.js';
import { nth } from '../data/depth.js';
import { memoSheet } from './book.js';
import { benchTable } from './perf.js';
import { reminder } from './saves.js';
import { device } from '../core/keep.js';
import { elsewhere, homeless, joinSteps, thing } from './iphone.js';

const NAMES = ['Rook', 'Tamsin', 'Brandt', 'Ilse', 'Kovac', 'Mercer', 'Odell', 'Pike', 'Sabine', 'Teague', 'Vance', 'Wren', 'Ash', 'Cole', 'Dara', 'Finn'];
export const randomName = () => NAMES[Math.floor(Math.random() * NAMES.length)];
const b = (act, label, cls = '', d = '') => `<button class="btn ${cls}" data-nav data-act="${act}" ${d}>${label}</button>`;

/** The saved characters. fits: which of them can be picked here. */
const heroList = (ui, heroes, act, fits) => heroes.map((h) => `<div class="hero-row ${h.dead ? 'dead' : ''}"><button class="hero" data-nav data-act="${act}" data-id="${h.id}" ${fits(h) ? '' : 'aria-disabled="true"'}><i style="background:${CLASSES[h.cls].color}"></i><span><b>${esc(h.name)}</b><small>${h.dead ? 'Lost in the mine at' : ''} Level ${h.level} ${CLASSES[h.cls].name}${h.hardcore ? ' · Hardcore' : ''}</small></span></button><button class="del" data-nav data-act="delete" data-id="${h.id}" aria-label="Delete ${esc(h.name)}">${ui.confirm === h.id ? 'Sure?' : '×'}</button></div>`).join('');
const count = (n) => `${n} of 4 players`;
const warning = () => (canSave() ? '' : '<p class="problem" role="alert">This browser will not let the game save. You can still play, but open Saves and back up before you close the page. To fix it, allow cookies and site data for this page.</p>');

/** The phone closed the game while it was being played. */
const cut = (ui) => (ui.cut ? `<p class="problem" role="alert">Your ${device().ios ? thing() : 'phone'} closed the game last time. That mostly happens when it runs short of memory. Your character is saved.</p>${['low', 'classic'].includes(settings.graphics) ? '' : b('lighter', 'Use lighter graphics')}` : '');
export function titleScreen(ui) {
  const heroes = loadHeroes(), g = ui.found?.game, list = heroList(ui, heroes, 'play', (h) => !h.dead);
  const friend = g ? `<div class="open-game">${b('joinlist', `Join ${esc(g.name)}’s game<small>${count(g.players)}${g.hardcore ? ' · Hardcore' : ''}</small>`, 'primary wide', g.players >= 4 ? 'aria-disabled="true"' : '')}</div>` : '';
  return `<div class="title"><div class="logo"><h1>SHAFTERMATH</h1><p>The mine went quiet. Go and find out why.</p></div><div class="title-body">${warning()}${cut(ui)}${friend}${heroes.length ? `<div class="heroes">${list}</div>` : ''}${reminder(heroes)}${homeless() ? b('iphone', `Fill the whole screen<small>How to play on an ${thing()}</small>`, 'wide remind') : ''}${b('create', 'New character', heroes.length || g ? '' : 'primary')}${b('joinin', 'Join a friend')}<div class="pair">${b('controls', 'Controls')}${b('saves', heroes.length ? 'Saves' : 'I have a save')}</div>${graphicsRow()}${b('perf', 'Performance', 'quiet')}</div><p class="foot">${ui.touch ? 'Your left thumb walks, and your right thumb fights.' : 'Mouse and keyboard, or an Xbox controller. Press any button to wake the controller.'}</p></div>`;
}
/** Where an invitation goes when tapping it would open it somewhere else, as it does for the game on a phone's Home Screen. */
export function joinInScreen(ui) {
  return `<div class="modal small friends"><h2>Join a friend</h2>${joinSteps() || `<p>Your friend opens the menu in their game, picks <b>Play with friends</b> and sends you a link.</p><p>${device().app ? 'Press and hold that link to copy it. Tapping it would open the browser, which keeps characters of its own. Then paste it here:' : 'Open it in this browser, or copy it and paste it here:'}</p>`}${globalThis.navigator?.clipboard?.readText ? b('pastein', 'Paste the invitation', 'primary wide') : ''}<input id="paste" type="text" inputmode="none" placeholder="${ui.touch ? 'Or press and hold here to paste' : 'Or paste it here'}" autocomplete="off" autocapitalize="off" spellcheck="false" aria-label="Paste the invitation">${trouble(ui)}${device().ios ? '' : '<p class="note">Next you pick a character, or make a new one. Both of you have to be on the same Wi-Fi.</p>'}${b('title', 'Back', 'wide')}</div>`;
}
/** Pick who to bring into someone else's game. */
export function joinScreen(ui) {
  const g = ui.joining, heroes = loadHeroes(), fit = heroes.filter((h) => !h.dead && Boolean(h.hardcore) === g.hardcore), kind = g.hardcore ? 'Hardcore ' : '';
  return `<div class="title"><div class="logo small"><h1>Join ${esc(g.name)}</h1><p>${count(g.players)}${g.hardcore ? ' · Hardcore' : ''}</p></div><div class="title-body">${trouble(ui)}${g.spent ? '' : `${fit.length ? `<div class="heroes">${heroList(ui, fit, 'join', () => true)}</div>` : `<p class="note center">You need a ${kind}character in this browser to join.</p>`}${b('create', `New ${kind}character`, fit.length ? '' : 'primary')}`}<div class="pair">${b('title', 'Back')}${b('saves', 'I have a save')}</div>${g.by ? elsewhere() : ''}</div><p class="foot">Characters are kept in this browser, at this address. To bring one from somewhere else, open Saves there and copy its link.</p></div>`;
}
export const connectingScreen = (ui) => `<div class="modal small"><h2>Joining ${esc(ui.joining.name)}</h2><p>Connecting the two computers. This can take a few seconds.</p>${b('joincancel', 'Cancel', 'wide')}</div>`;
const team = (G) => (G.party ? [...G.party.team.values()] : []);
const member = (a) => `<div class="friend"><i style="background:${CLASSES[a.hero.cls].color}"></i><span>${esc(a.hero.name)}<small>Level ${a.hero.level} ${CLASSES[a.hero.cls].name}</small></span>${b('kick', 'Remove', '', `data-i="${a.seat}" aria-label="Remove ${esc(a.hero.name)}"`)}</div>`, members = (G) => team(G).map(member).join('');
const trouble = (ui) => (ui.problem ? `<p class="problem" role="alert">${esc(ui.problem)}</p>` : ''), send = (ui, what) => `${ui.touch && navigator.share ? 'Send' : 'Copy'} ${what}`;
const ALLOW = 'If the browser or the computer asks about devices on your network, allow it.';
/** One line for each friend: who is in, or the link for somebody who is still to come. */
function seat(ui, s) {
  if (s.who) return member(s.who); const wait = s.busy || s.link, state = wait ? 'Connecting…' : s.failed ? 'No link' : !s.url ? 'One moment…' : s.sent ? 'Waiting for their reply' : 'Not invited yet';
  return `<div class="friend ${s.sent || wait ? 'sent' : 'free'}"><i></i><span>Friend ${s.n}<small>${state}</small></span>${wait ? '' : b('sendinvite', s.failed ? 'Try again' : send(ui, s.sent ? 'again' : 'link'), s.sent ? '' : 'primary', `data-i="${s.n}" aria-label="${send(ui, 'the link')} for friend ${s.n}" ${s.url || s.failed ? '' : 'aria-disabled="true"'}`)}</div>`;
}
/** Inviting by link: one for each friend, all at once. See net/invite.js. */
function inviteSteps(ui) {
  const v = ui.invite, rows = v.slots.map((s) => seat(ui, s)).join(''); if (v.slots.every((s) => s.who)) return `${rows}<p class="note">That is everybody. Four can play.</p>`;
  return `<h3 class="sec">1. Send each friend their own link</h3>${rows}<h3 class="sec">2. Open what they send back</h3>${trouble(ui)}<p>Open it in this browser and they are in. If it opens in a new tab, you can close that tab. Or paste it here:</p><input id="paste" type="text" inputmode="none" placeholder="Paste a reply" autocomplete="off" autocapitalize="off" spellcheck="false" aria-label="Paste a reply here"><p class="note">Keep this page open. Each link lets one friend in, once. Everyone has to be on the same Wi-Fi.</p><p class="note">A friend who plays from an iPhone’s Home Screen presses and holds the link to copy it, then taps Join a friend in the game.</p>
    ${v.help ? `<p class="note">Stay off guest networks, and turn off any VPN. ${ALLOW}</p><p class="note">Still nothing? Type this computer’s own address, and send the links again:</p><input id="address" type="text" inputmode="decimal" value="${esc(v.address || '')}" placeholder="For example 192.168.1.20" autocomplete="off" spellcheck="false" aria-label="This computer’s address on the network"><p class="note">On a Mac it is under System Settings, Wi-Fi, Details. On Windows, under Settings, Network, Properties, as IPv4.</p>` : `<div class="gap"></div>${b('nohelp', 'It does not connect', 'quiet wide')}`}`;
}
/** The host's side: open the game, show friends where to go, and see who is in. */
export function friendsScreen(ui) {
  const { G, hosting: h } = ui, n = team(G).length;
  if (h?.urls) return `<div class="modal small friends"><h2>Open to friends</h2><p>On their computer, open this address in Chrome or Edge:</p>${h.urls.map((u, i) => `${i === 1 ? '<p class="note">If that one does not load, try:</p>' : ''}<div class="address ${i ? 'other' : ''}">${esc(u)}</div>`).join('')}<h3 class="sec">${count(n + 1)}</h3>${members(G) || '<p class="note">Nobody has joined yet.</p>'}${h.log ? `<p class="note">If something goes wrong, the log of this game is on this computer: logs/${esc(h.log)}</p>` : ''}<div class="gap"></div>${b('friendsback', 'Back to the game', 'primary wide')}${b('unhost', 'Stop sharing', 'wide')}</div>`;
  if (ui.invite) return `<div class="modal small friends"><h2>Invite friends</h2>${inviteSteps(ui)}<div class="gap"></div>${b('friendsback', 'Back to the game', n ? 'primary wide' : 'wide')}${n ? b('unhost', 'Stop sharing', 'wide') : ''}</div>`;
  const near = ui.found && !ui.found.off && ui.found.host;
  return `<div class="modal small friends"><h2>Play with friends</h2><p>Up to four players on the same Wi-Fi, each on their own computer or phone. Yours runs the game, so keep this page open.</p><p>Monsters get tougher for each player on the floor. Everyone gets their own loot.</p>${trouble(ui)}${near ? `${b('host', h ? 'Opening…' : 'Open to this Wi-Fi', 'primary wide', h ? 'aria-disabled="true"' : '')}<p class="note">While it is open, anyone on this network can load the game from this computer and join. Nothing else on it is shared.</p>` : ''}${b('invite', 'Invite friends by link', near ? 'wide' : 'primary wide')}<p class="note">You get a link for each friend, up to three. They open it and send one back, you open that, and they are in. Nothing goes through a server.</p><div class="gap"></div>${b('friendsback', 'Back', 'wide')}</div>`;
}
/** The friend's side of an invitation: something to send back, and then a wait. */
export function replyScreen(ui) {
  const name = esc(ui.joining.name);
  return `<div class="modal small friends"><h2>Joining ${name}</h2><h3 class="sec">1. Send this back to ${name}</h3>${b('sendreply', send(ui, 'the reply'), 'primary wide')}<h3 class="sec">2. ${ui.touch ? 'Come straight back to this page' : 'Keep this page open'}</h3><p>The game starts by itself once ${name} has opened it.</p><p class="note">Both of you have to be on the same Wi-Fi. ${ALLOW}</p><div class="gap"></div>${b('joincancel', 'Cancel', 'wide')}</div>`;
}
/** A reply was opened in a tab without the game in it. By now it has been passed on, if this browser has the game open somewhere. */
export function passedScreen(ui) {
  const { said } = ui.passed; if (said === 'taken') return `<div class="modal small friends"><h2>Your friend is joining</h2><p>The reply has gone to your game in the other tab. You can close this one.</p><div class="gap"></div>${b('title', 'Stay here', 'wide')}</div>`;
  if (said === 'spent') return `<div class="modal small friends"><h2>That link was used already</h2><p>Each link lets one friend in, once. Go back to your game in the other tab, open Play with friends, and send this friend a link of their own.</p><div class="gap"></div>${b('title', 'Stay here', 'wide')}</div>`;
  return `<div class="modal small friends"><h2>Your game is not open here</h2><p>This is a friend’s reply, and it belongs in the browser where you are playing. Copy it, and paste it there under Play with friends.</p>${b('copyreply', send(ui, 'the reply'), 'primary wide')}<div class="gap"></div>${b('title', 'Back', 'wide')}</div>`;
}
export function createScreen(ui) {
  const c = ui.create, cls = CLASSES[c.cls];
  return `<div class="title"><div class="logo small"><h1>Sign on</h1></div><div class="classes">${Object.entries(CLASSES).map(([k, v]) => `<button class="class ${k === c.cls ? 'sel' : ''}" data-nav data-act="pickclass" data-k="${k}" style="--cc:${v.color}"><canvas data-portrait="${k}" width="352" height="352"></canvas><b>${v.name}</b><small>${v.tag}</small></button>`).join('')}</div>
    <div class="class-info"><p>${cls.blurb}</p><div class="glyphs">${classSkills(c.cls).map((s) => `<span title="${s.name}">${glyph(s.icon, s.el)}</span>`).join('')}</div></div>
    ${warning()}<div class="form"><label>Name <input id="hero-name" maxlength="14" value="${esc(c.name)}" autocomplete="off" spellcheck="false"></label>${b('reroll', 'Random name')}${ui.joining ? '' : b('hardcore', `Hardcore: ${c.hardcore ? 'On' : 'Off'}`, c.hardcore ? 'danger' : '')}</div>
    ${c.hardcore ? '<p class="note center">One life. When this character dies, they stay dead.</p>' : ''}<div class="pair">${b('back', 'Back')}${b('start', ui.joining ? `Join ${esc(ui.joining.name)}` : 'Go down', 'primary')}</div></div>`;
}
/** The same list for a phone, where there are no keys to name. */
const TOUCHES = [['Move', 'Left thumb, anywhere on the left side'], ['Attack', 'Hold the big button. It aims by itself'], ['Aim it yourself', 'Slide your thumb off the button'], ['Grenades, mines and machines', 'Slide to aim, let go to throw. Slide back to call it off'], ['Setting up a machine', 'Hold the button and stand still'], ['Talk, pick up, open', 'Tap the thing, or the big button when it says so'], ['Whole map', 'Tap the map'], ['Items and skills', 'Tap one to see what you can do with it']];
export function controlsScreen(touch) {
  if (touch) return `<div class="modal"><h2>Controls</h2><table>${TOUCHES.map(([a, k]) => `<tr><td>${a}</td><td>${k}</td></tr>`).join('')}</table>${b('controlsback', 'Back', 'primary')}</div>`;
  const row = (a, k, p) => `<tr><td>${a}</td><td>${k}</td><td>${p}</td></tr>`;
  return `<div class="modal"><h2>Controls</h2><table><tr><th></th><th>Mouse and keyboard</th><th>Xbox controller</th></tr>${row('Move', 'W A S D, or left click and hold', 'Left stick')}${row('Attack', 'Left click, or Space', 'A')}${row('Second attack', 'Right click, Shift or R', 'X')}${row('Talk, pick up, open', 'Left click, or F for what is nearest', 'A')}${row('Aim', 'Cursor', 'Automatic, or right stick')}${row('Other skills', '1 2 3 4', 'Y B RB RT')}${row('Stim / energy cell', 'Q / E', 'LB / LT')}${row('Swap weapon set', 'X', 'Click the right stick')}${row('Lamp on or off', 'L', 'Click the left stick')}${row('Recall beacon', 'T', 'D-pad up')}${row('Map', 'Tab', 'D-pad down')}${row('Performance display', 'P', '')}${row('Inventory', 'I', 'View')}${row('Character / skills', 'C / K', 'D-pad left / right')}${row('Attack without moving', 'Shift + click', '')}${row('Equip, sell, move', 'Right click an item', 'X')}${row('Menu', 'Esc', 'Menu')}${row('Help a downed teammate', 'Stand next to them', 'Stand next to them')}</table>${b('controlsback', 'Back', 'primary')}</div>`;
}
const graphicsRow = () => `<div class="stepper"><span>Graphics</span>${b('graphics', '−', '', 'data-d="-1" aria-label="Lower graphics quality"')}<b class="wide-b">${!support.ok ? 'Classic 2D' : settings.graphics === 'auto' && support.now ? `Auto<small>${GRAPHICS[support.now]}</small>` : GRAPHICS[settings.graphics] || 'Auto'}</b>${b('graphics', '+', '', 'data-d="1" aria-label="Higher graphics quality"')}</div>${support.ok ? '' : '<p class="note center">3D graphics are not available in this browser.</p>'}`;
/** Resolution, the display and the benchmark. */
export function perfScreen(ui) {
  const R = ui.bench, solid = support.ok && settings.graphics !== 'classic', team = Boolean(ui.G?.party);
  return `<div class="modal small perf"><h2>Performance</h2>${graphicsRow()}${solid ? `${b('pixels', `Resolution: ${settings.pixels === 'full' ? 'Always full' : 'Automatic'}`, 'wide')}<p class="note center">${settings.pixels === 'full' ? 'Every pixel is drawn, however slow that is.' : 'Draws fewer pixels when a fight gets heavy, to stay at 60 frames a second.'}</p>` : ''}${b('perfshow', `Performance display (P): ${settings.perf ? 'On' : 'Off'}`, 'wide')}${solid ? b('bench', R ? 'Run the benchmark again' : 'Run the benchmark', `wide ${R ? '' : 'primary'}`, team ? 'aria-disabled="true"' : '') : ''}<p class="note center">${!solid ? 'The benchmark needs 3D graphics.' : team ? 'The benchmark is for when you play alone.' : R ? 'Frames a second, on High.' : 'About 40 seconds. It draws the same four places on every computer, so you can compare them.'}</p>${R && solid ? `${benchTable(R)}${b('benchcopy', 'Copy the result', 'wide primary')}` : ''}${b('report', 'Copy a problem report', 'wide')}${b('perfback', 'Back', 'wide')}</div>`;
}
export const benchScreen = (ui) => `<div class="modal small"><h2>Benchmark</h2><p>${ui.benchAt?.what || ''}</p><div class="run"><i style="width:${Math.round((ui.benchAt?.at || 0) * 100)}%"></i></div>${b('benchstop', 'Stop', 'wide')}</div>`;
export function pauseScreen(ui) {
  const v = Math.round(settings.volume * 10), { G } = ui, n = G.party?.size || 0, quit = G.guest ? ['Leave the game', 'Your character is saved. You can join again while the game is open.'] : n > 1 ? ['Save and quit to title', 'The game does not stop while this is open. Quitting ends it for your friends too.'] : ['Save and quit to title', 'Leaving the mine puts you back in town. The layout is kept.'];
  return `<div class="modal small pause"><h2>${n ? 'Menu' : 'Paused'}</h2>${b('resume', 'Resume', 'primary wide')}${ui.touch && document.fullscreenEnabled ? b('t-full', document.fullscreenElement ? 'Leave full screen' : 'Full screen', 'wide') : ''}${G.guest || (ui.touch && !n) ? '' : b('friends', n ? `Friends: ${count(n)}` : 'Play with friends', 'wide')}${b('controls', 'Controls', 'wide')}<div class="stepper"><span>Sound</span>${b('vol', '−', '', 'data-d="-1" aria-label="Quieter"')}<b>${settings.muted ? 'Off' : v}</b>${b('vol', '+', '', 'data-d="1" aria-label="Louder"')}</div><div class="stepper"><span>Music</span>${b('music', '−', '', 'data-d="-1" aria-label="Quieter music"')}<b>${settings.music ? Math.round(settings.music * 10) : 'Off'}</b>${b('music', '+', '', 'data-d="1" aria-label="Louder music"')}</div>${b('score', `Soundtrack: ${settings.score === 'heavy' ? 'Heavy' : 'Baroque'}`, 'wide')}${graphicsRow()}${b('perf', 'Performance', 'wide')}${b('numbers', `Damage numbers: ${settings.numbers ? 'On' : 'Off'}`, 'wide')}${b('saves', 'Saves', 'wide')}${b('report', 'Copy a report', 'wide')}${b('quit', quit[0], 'wide')}<p class="note center">${quit[1]}</p></div>`;
}
export function deathScreen(ui) {
  const d = ui.death;
  if (d.down) return `<div class="modal small death down"><h2>You are down</h2><p>A teammate can get you up by standing next to you.</p><div class="help"><i></i></div>${b('giveup', ui.confirm === 'giveup' ? 'Sure? This is final' : d.hardcore ? 'Give up. This character dies for good' : 'Give up and wake in town', d.hardcore ? 'danger wide' : 'wide', d.wait ? 'aria-disabled="true"' : '')}<p class="note center">${d.hardcore ? 'Hardcore characters do not come back.' : `Giving up costs ${d.lost} credits and leaves your gear on your body.`}</p></div>`;
  return `<div class="modal small death ${d.memo ? 'filed' : ''}"><h2>${d.hardcore ? 'Lost to the mine' : 'You died'}</h2><p>${d.killer ? `Killed by ${esc(d.killer)}.` : 'The mine got you.'}</p>${d.hardcore ? `<p>Hardcore characters do not come back.${d.best ? ` Deepest quota met: Overtime ${d.best}.` : ''}</p>` : `<p>You lost ${d.lost} credits. ${d.over ? `Overtime is over, and your body is on its way up to town.${d.best ? ` Your record is Overtime ${d.best}.` : ''}` : 'Your equipped gear is on your body, where you fell.'}</p>${d.star ? `<p class="star">${esc(d.star)}</p>` : ''}${d.memo ? memoSheet(d.memo, ui.G.hero.name) : ''}`}${d.hardcore ? b('quit', 'To the title screen', 'primary wide') : b('respawn', 'Wake up in town', 'primary wide')}</div>`;
}

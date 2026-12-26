// The Accident Book. Every way you die gets a safety memo, and the company fits something on every floor from then on. Each has a help and a catch.
// They change the place and never a monster. What a memo does to a floor is in game/memos.js.
//   rev: 1 to 3. Dying the same way again on a later shift revises it, and both halves of it get stronger.
//   cert: a certificate from the Training Wing. The help stays and the catch goes, until you die that way again.
const num = (list) => (rev) => list[Math.min(3, Math.max(1, rev)) - 1];

/** Seconds of harm that count towards the cause of an accident, and how many different things have to bite you in that time to call it a crowd. */
export const TALLY = { back: 4, crowd: 3 };
/** The most memos in force on one floor, alone and in a group. The newest is always one of them, wherever it has something to do. */
export const MOST = 3, MOST_TOGETHER = 4;
export const REVS = 3;

/** How many of something there are on this floor, or only the name of them where no floor is meant. */
const some = (n, one) => { const many = `${one}${/x$/.test(one) ? 'es' : 's'}`; return n === undefined ? many[0].toUpperCase() + many.slice(1) : n === 1 ? `One ${one}` : `${n} ${many}`; };
/**
 * was: what happened to you. color: of the stamp. help, bad: what it gives you, how to use it and what it costs you, in plain words and numbers, by revision. n: how many are on the floor. short, but: the same in a few words, said as you arrive. say: how the memo is worded, {you}, {by} and {where}. dot: what Dot says as it is filed.
 * The numbers are read by game/memos.js.
 */
export const MEMOS = {
  boss: {
    name: 'First Aid', was: 'Dealt with by management', color: '#ff6a5a', props: ['aidbox'], bill: num([0.1, 0.14, 0.18]), least: 25, calm: num([0, 12, 20]),
    help: (r, n) => `${some(n, 'first aid cabinet')} outside the boss room. Use it for one full heal${r > 1 ? `, then ${MEMOS.boss.calm(r)} seconds in which you take 25% less damage` : ''}`,
    bad: (r) => `The heal costs you ${Math.round(MEMOS.boss.bill(r) * 100)}% of your credits`,
    tip: () => 'that cabinet is one full heal',
    short: 'first aid', but: 'it costs you credits',
    say: ['Following a frank exchange of views between {you} and {by}, a first aid cabinet will be provided outside. Contents are chargeable.', 'It has come to our attention that {you} met {by} without an appointment. Bandages are now available. Please have your payment ready.', '{by} has asked that staff stop bleeding on the way out. A cabinet has been fitted {where} for this purpose.'],
    dot: '“Management says it was an accident. Management says that a lot.”',
  },
  crowd: {
    name: 'Crowd Control', was: 'Outnumbered', color: '#ffb347', props: ['barrier'], doors: num([5, 8, 12]), slow: num([0.4, 0.33, 0.27]), more: num([1, 1, 2]),
    help: (r, n) => `${some(n, 'barrier')} across doorways. You walk straight through. Monsters have to climb over and slow to ${Math.round(MEMOS.crowd.slow(r) * 100)}% speed, so fight from behind one`,
    bad: (r) => `Every pack has ${MEMOS.crowd.more(r)} more monster${MEMOS.crowd.more(r) > 1 ? 's' : ''} in it`,
    tip: () => 'monsters have to climb those barriers, and you do not',
    short: 'barriers in doorways', but: 'bigger packs',
    say: ['Following an incident {where} in which {you} was surrounded by {by} and several colleagues, crowd barriers will be put out. Group bookings are now welcome.', 'Staff are reminded to queue. {you} did not, and neither did {by}. Barriers have been supplied.', 'The number of people standing on {you} exceeded the safe limit. The limit has been raised, and barriers fitted.'],
    dot: '“They all signed the same witness statement. Bite marks and all.”',
  },
  big: {
    name: 'Blind Corners', was: 'Beaten by one big thing', color: '#8fd0ff', props: ['mirror'], many: num([5, 7, 10]), sees: num([8, 10, 12]), lamps: num([0.35, 0.5, 0.65]),
    help: (r, n) => `${some(n, 'mirror')} on the walls. Once you have seen one, monsters near it show on your map, even round the corner`,
    bad: (r) => `${['A third', 'Half', 'Two thirds'][r - 1]} of the lamps are gone, so it is darker`,
    tip: () => 'that mirror shows you on the map what is near it',
    short: 'mirrors at corners', but: 'fewer lamps',
    say: ['Following a collision between {you} and {by}, mirrors have been put up at corners. The lamps were surplus to requirements.', '{you} says that {by} “came out of nowhere”. It came from {where}. Mirrors will be fitted.', 'Look both ways. {you} looked one way, and {by} was in the other. See poster. See mirror.'],
    dot: '“You could have walked round it. I am only saying what the form says.”',
  },
  heat: {
    name: 'Fire Safety', was: 'Burned', color: '#ff7a3c', props: ['extinguisher'], many: num([4, 6, 8]), foam: num([10, 14, 18]), reach: 2.8, last: num([1.5, 1.9, 2.3]), after: num([1.6, 1.9, 2.2]),
    help: (r, n) => `${some(n, 'extinguisher')}. Hit one to put out every fire around it and slow the monsters standing there`,
    bad: (r) => `Explosions leave the floor burning, and fire lasts ${Math.round(MEMOS.heat.last(r) * 100 - 100)}% longer`,
    tip: () => 'hit an extinguisher to put out fires and slow whoever is near',
    short: 'extinguishers', but: 'fire lasts longer',
    say: ['Following the incident {where} involving {you} and {by}, extinguishers will be provided. Staff are asked to stop being on fire during working hours.', '{you} has shown that the old flooring did not burn very well. It has been replaced.', 'If you find a fire, tell {by}. If {by} is the fire, use the extinguisher provided.'],
    dot: '“I had to file you in a jar.”',
  },
  volt: {
    name: 'Electrical Safety', was: 'Electrocuted', color: '#9fd0ff', props: ['fusebox'], many: num([1, 2, 2]), off: num([30, 38, 46]), dark: num([0.62, 0.54, 0.46]),
    help: (r, n) => `${some(n, 'fuse box')} on the walls. Use one, and for ${MEMOS.volt.off(r)} seconds nothing can shock you. Live cables, shredders and shutters stop working`,
    bad: (r) => `The lights go out for those ${MEMOS.volt.off(r)} seconds as well`,
    tip: (r) => `that fuse box turns off everything electric for ${MEMOS.volt.off(r)} seconds, live cables too`,
    short: 'a fuse box', but: 'using it puts the lights out',
    say: ['Following the incident {where} in which {you} completed a circuit with {by}, a fuse box has been fitted. It also does the lights.', '{you} was found to be an excellent conductor. A fuse box will be provided. The lamps have been told.', 'Please do not touch {by}. If you must touch {by}, please pull the fuse first. If it is dark, you have pulled it.'],
    dot: '“Your hair looks nice, though.”',
  },
  toxin: {
    name: 'Clean Air', was: 'Poisoned', color: '#b8e04a', props: ['maskbox'], many: num([1, 2, 2]), time: num([60, 75, 90]), leaks: num([3, 5, 7]),
    help: (r, n) => `${some(n, 'mask locker')} on the walls. Use one, and gas and poison cannot hurt you for ${MEMOS.toxin.time(r)} seconds`,
    bad: (r) => `${MEMOS.toxin.leaks(r)} patches of poison gas on the floor`,
    tip: (r) => `a gas mask keeps poison out for ${MEMOS.toxin.time(r)} seconds`,
    short: 'gas masks', but: 'patches of gas',
    say: ['Following the incident {where}, masks will be provided. As {you} will now be wearing one, the fans have been switched off to save power.', '{you} breathed in near {by}. Staff should not do this. Masks are available.', 'The air {where} has been tested, by {you}. Results were conclusive.'],
    dot: '“Breathe out before you sign this, please. Away from me.”',
  },
  shot: {
    name: 'Cover', was: 'Shot', color: '#d8c08a', props: ['sandbag'], many: num([3, 5, 7]),
    help: (r, n) => `${some(n, 'sandbag wall')} in the larger rooms. Shots cannot get past, so stand behind one`,
    bad: () => 'Shooters are already standing behind them when you arrive',
    tip: () => 'nothing shoots through sandbags',
    short: 'sandbags', but: 'shooters behind them',
    say: ['Following the shooting of {you} by {by} {where}, sandbags will be provided for the use of all staff. All staff includes {by}.', '{you} was standing in the open. There is now less open. First come, first served.', 'Sandbags have been supplied so that {you} and {by} can sort this out like adults.'],
    dot: '“You are supposed to stand behind something. I have a desk.”',
  },
  blast: {
    name: 'Safe Storage', was: 'Blown up', color: '#ff9a4c', props: ['cage', 'barrel'], many: num([6, 8, 10]),
    help: () => 'Every loose barrel is now in one cage, marked on your map. Wait until monsters are beside it, then shoot it',
    bad: (r) => `That is up to ${MEMOS.blast.many(r)} barrels going off at once, so stay well back`,
    tip: () => 'all the barrels are in that cage, so lead monsters to it and shoot',
    short: 'all barrels in one cage', but: 'one very big explosion',
    say: ['Following the incident {where}, barrels may no longer be left lying about. They have all been put in one place. {you} will be able to find it by the noise.', 'Parts of {you} were found {where}. The barrels have been tidied. {by} sends regards.', 'All explosive items are now stored together, for safety. Nobody here can see a problem with this.'],
    dot: '“We buried what we had. It was mostly boots.”',
  },
  crush: {
    name: 'Hard Hats', was: 'Crushed', color: '#ffd76a', props: ['hatstand'], hats: num([1, 2, 3]), fast: num([1.25, 1.4, 1.55]), weak: num([0.67, 0.5, 0.34]),
    help: (r, n) => `${some(n, 'hat stand')} near the way in. Walk past for a hard hat, which takes the next ${['hit', 'two hits', 'three hits'][r - 1]} from falling roof, spikes, shredders or shutters`,
    bad: (r) => `Spikes and shredders run ${Math.round(MEMOS.crush.fast(r) * 100 - 100)}% faster, and pit props break sooner`,
    tip: () => 'walk past the stand for a hard hat. It takes a hit from anything that falls or stabs',
    short: 'hard hats', but: 'faster spikes and shredders',
    say: ['Following contact between {you} and {by}, hard hats must be worn. This lets us run the machinery at its proper speed.', '{you} is now considerably flatter than on their staff photograph. Hats will be provided.', '{by} has been inspected and is in perfect working order. {you} was not wearing a hat.'],
    dot: '“You can keep the hat. Nobody else will want that one.”',
  },
  cold: {
    name: 'Warm Spaces', was: 'Frozen', color: '#9be4ff', props: ['heater'], many: num([4, 6, 8]), near: num([3.2, 3.9, 4.6]),
    help: (r, n) => `${some(n, 'heater')}. Stand by one, and nothing can chill or slow you with cold`,
    bad: () => 'They light you up, so monsters notice you from further away',
    tip: () => 'you cannot be chilled beside a heater',
    short: 'heaters', but: 'they light you up',
    say: ['Following the incident {where}, heaters will be provided. {you} may collect their fingers from the front desk.', '{you} has been found, and is thawing. Heaters are now fitted. Please do not sit on them.', 'It is not cold {where}. {you} disagrees, and so do the fingers. Heaters will be provided.'],
    dot: '“Put your hands on the tea urn. No. The other end of it.”',
  },
};
export const CAUSES = Object.keys(MEMOS);
/** What fills the exhibits in the Training Wing, and what the Regulator reads out, when your own book is short. */
export const STANDARD = ['crowd', 'heat', 'crush', 'shot', 'blast', 'toxin'];
/** What a hard hat is for, by the name each goes by when it kills you. */
export const HARD = ['Drill Spikes', 'Shredder', 'the Roof', 'a Shutter'];

const text = (v, max) => (typeof v === 'string' ? v.replace(/[\u0000-\u001f\u007f]/g, '').slice(0, max) : ''), whole = (v, lo, hi) => (Number.isFinite(v) ? Math.min(hi, Math.max(lo, Math.round(v))) : lo);
/** One page of a book from a save or from another player, or null. seed: the shift it was last written up in. at: its place in the order they were written. */
export function cleanMemo(d) {
  if (!d || typeof d.id !== 'string' || !Object.hasOwn(MEMOS, d.id)) return null;
  return { id: d.id, rev: whole(d.rev, 1, REVS), cert: d.cert === true, floor: whole(d.floor, 1, 999), by: text(d.by, 40), seed: whole(d.seed, 0, 2 ** 32), at: whole(d.at, 0, 1e6), n: whole(d.n, 1, 9999), w: whole(d.w, 0, 9) };
}
/** A whole book, each cause once, newest last. */
export const cleanBook = (l) => { const seen = new Set(); return (Array.isArray(l) ? l.slice(0, 40) : []).map(cleanMemo).filter((m) => m && !seen.has(m.id) && seen.add(m.id)).sort((a, b) => a.at - b.at); };
/** What is in force on a floor, from the host. */
export const cleanForce = (l) => { const seen = new Set(); return (Array.isArray(l) ? l.slice(0, MOST_TOGETHER) : []).map((d) => (d && typeof d.id === 'string' && Object.hasOwn(MEMOS, d.id) && !seen.has(d.id) && seen.add(d.id) ? { id: d.id, rev: whole(d.rev, 1, REVS), cert: d.cert === true, who: text(d.who, 60) } : null)).filter(Boolean); };

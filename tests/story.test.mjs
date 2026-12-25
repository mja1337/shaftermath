// The stories people in town tell: once by themselves, again when asked, and more as the mine opens up.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createHero } from '../src/game/hero.js';
import { cleanFolk, tale, hear, retell, chapters, reached, speak } from '../src/game/folk.js';
import { buildTown } from '../src/game/mapgen.js';
import { STORY } from '../src/data/story.js';
import { TALK } from '../src/data/talk.js';
import { FOLK } from '../src/data/folk.js';
import { ZONES } from '../src/data/depth.js';

const hero = (more = {}) => Object.assign(createHero('Ilse', 'marine'), more), people = [...buildTown().objs.filter((o) => o.type === 'npc').map((o) => o.npc), 'promoter', ...Object.keys(FOLK)];
/** Gives somebody these chapters after their first, for the length of a test. */
const extra = (t, who, ...more) => { const was = STORY[who]; STORY[who] = [was[0], ...more]; t.after(() => { STORY[who] = was; }); };

test('everyone in town has a story for each zone that is built, short enough for its panel', () => {
  assert.equal(people.length, 10); assert.deepEqual(Object.keys(STORY).sort(), [...people].sort());
  for (const who of people) {
    let z = 0; assert.deepEqual(STORY[who].slice(0, ZONES.length).map((c) => c.zone), ZONES.map((_, i) => i), who); assert.equal(new Set(STORY[who].map((c) => c.title)).size, STORY[who].length, 'the list to replay from needs different titles'); for (const c of STORY[who]) { assert.ok(c.zone >= z && c.zone <= ZONES.length, `${who}: chapters go from the top down`); z = c.zone; assert.ok(c.title && c.pages.length >= 2 && c.pages.length <= 4);
      for (const p of c.pages) { assert.ok(p.length < 330, `${who}: ${p.length} letters`); assert.ok(/^“.*”$/.test(p), p); assert.ok(!/['"]/.test(p), `straight quotes: ${p}`); assert.deepEqual((p.match(/\{\w+\}/g) || []).filter((v) => v !== '{you}'), []); } }
  }
});

test('it is told once, with your name in it, and can be heard again', () => {
  const h = hero(); assert.equal(tale(h, 'clerk'), STORY.clerk[0]); assert.deepEqual(retell(h, 'clerk'), []); assert.equal(tale(h, 'nobody'), null);
  const pages = hear(h, 'clerk', 7); assert.equal(pages.length, STORY.clerk[0].pages.length); assert.match(pages[0].text, /Ilse/); assert.ok(!pages.some((p) => p.text.includes('{'))); assert.equal(tale(h, 'clerk'), null); assert.equal(hear(h, 'clerk', 7), null);
  assert.deepEqual(retell(h, 'clerk'), pages); assert.ok(tale(h, 'medic'), 'each person has their own');
});

test('the short lines wait for the next shift, and join the story once told', () => {
  const h = hero(); hear(h, 'clerk', 7); assert.ok(!TALK.clerk.story.includes(speak(h, 'clerk', 7))); assert.equal(retell(h, 'clerk').length, 3);
  assert.equal(speak(h, 'clerk', 8), TALK.clerk.story[0]); const all = retell(h, 'clerk'); assert.equal(all.length, 4); assert.equal(all[3].text, TALK.clerk.story[0]);
  const old = hero({ told: { clerk: { n: 2, seed: 3 } } }); hear(old, 'clerk', 9); assert.equal(old.told.clerk.n, 2, 'nobody starts their story over');
});

test('later chapters open with the zones, on any Threat Level, one at a time', (t) => {
  extra(t, 'medic', { zone: 1, title: 'Wet', pages: ['“One.”', '“Two.”'] }, { zone: 2, title: 'Dry', pages: ['“Three.”', '“Four.”'] });
  const h = hero(); assert.equal(reached(h), 0); hear(h, 'medic', 1); assert.equal(tale(h, 'medic'), null, 'the Waterworks is not open yet');
  h.quests.foreman2 = true; assert.equal(reached(h), 1); assert.equal(tale(h, 'medic').title, 'Wet'); hear(h, 'medic', 1); assert.equal(tale(h, 'medic'), null);
  h.quests.officer1 = true; assert.equal(reached(h), 2); assert.equal(hear(h, 'medic', 1)[1].text, '“Four.”'); assert.equal(retell(h, 'medic').length, 7);
  const late = hero({ quests: { foreman1: true, officer1: true, board1: true } }); assert.equal(reached(late), 3); assert.equal(hear(late, 'medic', 1)[0].title, STORY.medic[0].title, 'somebody who is late still starts at the beginning'); assert.equal(tale(late, 'medic').title, 'Wet');
});

test('older characters hear everything once, and a damaged save does no harm', () => {
  const h = hero({ level: 30 }); delete h.tales; cleanFolk(h); assert.deepEqual(h.tales, {}); assert.ok(people.every((k) => tale(h, k)));
  Object.assign(h, { tales: { clerk: 99, medic: -4, broker: 'x', nobody: 3, quill: 1 } }); cleanFolk(h); assert.deepEqual(h.tales, { clerk: STORY.clerk.length, medic: 0, broker: 0, quill: 1 }); assert.equal(tale(h, 'clerk'), null); assert.ok(retell(h, 'clerk').length);
  h.tales = 'oops'; cleanFolk(h); assert.deepEqual(h.tales, {});
});

test('what you have heard is sorted into chapters to choose from', () => {
  const h = hero({ quests: { foreman1: true, officer1: true, board1: true, contractor1: true } }); assert.deepEqual(chapters(h, 'pom'), []); hear(h, 'pom', 1); assert.equal(chapters(h, 'pom').length, 1);
  for (let i = 1; i < STORY.pom.length; i++) hear(h, 'pom', 1); assert.equal(hear(h, 'pom', 1), null); assert.deepEqual(chapters(h, 'pom').map((c) => c.title), STORY.pom.map((c) => c.title)); assert.deepEqual(chapters(h, 'pom').flatMap((c) => c.pages), retell(h, 'pom'));
  h.told.pom.n = 2; const last = chapters(h, 'pom').at(-1); assert.equal(last.title, 'Since Then'); assert.equal(last.pages.length, 2);
});

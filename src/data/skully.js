// Skully, who runs compliance. His office was walled up years ago, with him in it, on one of floors 9 to 11, and it is a different one each shift.
// room: sizes to try for it, biggest first. gap: how long between the things he does, in seconds.
export const SKULLY = {
  key: 'skully', floors: [9, 10, 11], room: [[10, 9], [9, 8], [8, 7], [7, 7], [7, 6], [6, 6]], gap: 2.5, reach: 15, hears: 12,
  /** Out of date: he withdraws one of your skills for a while, and two at a time near the end. */
  sop: { time: 7 },
  /** Mandatory training: be in the circle when the time is up. hurt: the share of your life it costs if you are not. each: how much wider it is for every player after the first. */
  train: { time: 3.4, r: 1.35, each: 0.3, far: [2.6, 4.4], hurt: 0.34 },
  /** Nobody ever passes. When everybody does, he has no idea what to do, and takes this much more. */
  sulk: { time: 2.6, hurt: 1.4 },
  /** In triplicate: so many sheaves of so many sheets each, and how long between them. */
  forms: { sheaves: 3, sheets: 5, gap: 0.3, aim: 0.6, k: 0.6 },
  /** He falls to bits at these shares of his life, hardly feels a thing while he is a heap, and comes back stricter. */
  heap: { at: [0.66, 0.33], time: 1.5, hurt: 0.15 },
};
export const BONE = '#e9e2cc', PASS = '#5dff9a', FAIL = '#ff7a6a';
/** What he says as he does it. */
export const SAYS = {
  sop: ['Your Standard Operating Procedures are OUT OF DATE.', 'Revision four? We are on revision ELEVEN.', 'That procedure has been WITHDRAWN.', 'Who signed this off? WHO SIGNED THIS OFF?'],
  train: ['Your mandatory compliance training is OVERDUE.', 'Module three: Standing Where You Are Told.', 'This module is not optional. None of them are.', 'You have had FOURTEEN reminders.'],
  forms: ['In TRIPLICATE.', 'Sign here. And here. And HERE.', 'You have read and understood these. Yes?'],
  fail: ['Non-compliant. That is going on your record.', 'You will have to do that one again.'],
  pass: ['Oh. You… passed.', 'Nobody ever passes.', 'There must be something else that is overdue…'],
  heap: ['That was a NEAR MISS. There is a form for that.', 'I am FINE. I have been like this since the last audit.'],
  dead: 'I will still need… a signature…',
};
/** What you hear through the wall before you find him. */
export const MUTTERS = ['stamp', 'stamp stamp', 'out of date…', 'overdue…', 'who signed this?'];
/** Which floor he is on this shift, or 0. Not in Overtime, where nobody has an office, nor on a daily shift, which ends long before. */
export const lairOf = (run) => (run.daily || run.over ? 0 : SKULLY.floors[(Math.imul(run.seed ^ 0x5c011e, 2654435761) >>> 9) % SKULLY.floors.length]);

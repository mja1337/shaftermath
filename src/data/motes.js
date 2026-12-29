// The eight things on the ring, clockwise from the top: what people do and say to each other in multiplayer. For show only.
// say: lines, one of them at random. dur: how long the movement takes, in seconds. mark: it also points out where you are, on the map and to friends on other floors. art: its sign, drawn in lines on a 24 by 24 square.
export const MOTES = [
  { id: 'wave', name: 'Wave', dur: 2, sound: 'mote', say: ['Hello!', 'Evening, all.', 'You made it, then.'], art: 'M7.5 12V6.8a1.4 1.4 0 012.8 0V11M10.3 10.5V5a1.4 1.4 0 012.8 0v5.5M13.1 11V6.2a1.4 1.4 0 012.8 0V13M7.5 12l-1.3-1.5a1.4 1.4 0 00-2.2 1.7l3.5 5.4A6 6 0 0012.6 20c2 0 3.3-1.6 3.3-3.6V11M18.8 3.6a5 5 0 011.8 3.6M2.6 6.4A5 5 0 014 3.4' },
  { id: 'thumbs', name: 'Good work', dur: 1.7, sound: 'mote', say: ['Good work.', 'Nice one.', 'I am putting that in my report.'], art: 'M7 11v9H3.8v-9zM7 11l4.2-8c1.7 0 2.7 1.3 2.3 2.9L12.8 9h6a2 2 0 012 2.4l-1.3 6.9a2 2 0 01-2 1.7H7' },
  { id: 'here', name: 'Over here', dur: 2, sound: 'mote_call', mark: true, say: ['Over here!'], art: 'M12 21s-6.5-5.8-6.5-11a6.5 6.5 0 0113 0c0 5.2-6.5 11-6.5 11zM14.3 10a2.3 2.3 0 11-4.6 0 2.3 2.3 0 014.6 0z' },
  { id: 'help', name: 'Help', dur: 2, sound: 'mote_call', mark: true, say: ['Help!'], art: 'M12 3.5L2.6 20h18.8zM12 10v4.6M12 17.2v.1' },
  { id: 'bow', name: 'Take a bow', dur: 2.5, sound: 'mote', say: ['Thank you. Thank you.', 'I am here all shift.', 'No autographs.'], art: 'M7.5 21v-7.5c0-3 1.7-4.6 4.5-4.6l3 .4M11 21l-.6-6.5M12.5 9l1.2 5.6M20.4 11.3a2.3 2.3 0 11-4.6 0 2.3 2.3 0 014.6 0z' },
  { id: 'laugh', name: 'Laugh', dur: 2.1, sound: 'mote_laugh', say: ['Ha ha ha!', 'Oh, that is good.', 'Ha!'], art: 'M21 12a9 9 0 11-18 0 9 9 0 0118 0zM7.3 10.2c.6-1.1 2.2-1.1 2.8 0M13.9 10.2c.6-1.1 2.2-1.1 2.8 0M7.5 13.8h9a4.5 4.5 0 01-9 0z' },
  { id: 'clap', name: 'Slow clap', dur: 3, sound: 'mote_clap', say: ['Well. Done.', 'Remarkable.', 'And you did that on purpose?'], art: 'M8.5 20.5l-4-4.6a2 2 0 01.1-2.7L10.8 7M15.5 20.5l4-4.6a2 2 0 00-.1-2.7L13.2 7M10.8 7L12 11.5 13.2 7M8.5 20.5h7M12 1.8v2.4M7 2.9l1.1 2M17 2.9l-1.1 2' },
  { id: 'taunt', name: 'Taunt', dur: 2.6, sound: 'mote', say: {
    marine: ['Is that all of you?', 'I have had worse Mondays.', 'Next, please.'],
    psion: ['I knew you would do that.', 'I read your mind. It was short.', 'You may kneel now.'],
    engineer: ['That is going on the invoice.', 'I have fixed worse than you.', 'You are out of warranty.'],
    miner: ['I have hit harder rock than you.', 'Is that your whole shift?', 'Tea first. Then you.'],
  }, art: 'M4 4.5h16v11.5h-8.5L7 20v-4H4zM12 7.5v3.8M12 13.3v.1' },
];
export const linesOf = (m, cls) => (Array.isArray(m.say) ? m.say : m.say[cls] || m.say.marine);
/** gap: seconds between two of these from the same person. many, over: chat messages in so many seconds. max: letters in one. mark: how long "over here" and "help" stay on the map. */
export const TALK = { gap: 2, many: 5, over: 8, max: 140, mark: 9, keep: 50, fade: 9 };

// Hand-made items: uniques, sets, data chips and Protocols (our runewords).
const proc = (on, chance, fx, power = 1) => ({ on, chance, fx, power });

// w is the relative weight among uniques that can drop at a given item level. corker: One of a Kind, drawn separately (CORKER in game/items.js).
// knack: what it does besides adding numbers, and how strongly. See data/knacks.js. A set's works when all of it is worn.
export const UNIQUES = [
  { id: 'punchclock', name: 'Punchclock', base: 'pistol1', lvl: 1, w: 10, stats: { dmgPct: [30, 50], ias: [20, 20], might: [3, 5], cf: [30, 50] }, knack: ['punch'], flavour: 'Every shift ends the same way.' },
  { id: 'canary', name: "The Canary's Last Song", base: 'helm1', lvl: 2, w: 10, stats: { defPct: [40, 70], resToxin: [25, 40], light: [3, 3], life: [10, 18] }, knack: ['canary'], flavour: 'It stopped singing on floor three.' },
  { id: 'overtime', name: 'Unpaid Overtime', base: 'hammer1', lvl: 3, w: 10, stats: { dmgPct: [50, 80], might: [6, 10], lifeOnKill: [3, 5], move: [-5, -5] }, procs: [proc('hit', 10, 'blast')], flavour: 'Someone was going to snap eventually.' },
  { id: 'firstspark', name: 'First Spark', base: 'focus1', lvl: 2, w: 10, stats: { spell: [15, 25], heat: [4, 8], fcr: [15, 15], skillPsion: [1, 1] }, procs: [proc('hit', 8, 'blast', 0.8)], flavour: 'She only meant to light the lamp.' },
  { id: 'dadswrench', name: "Dad's Wrench", base: 'tool1', lvl: 2, w: 10, stats: { minionDmg: [20, 35], minionLife: [20, 30], skillEngineer: [1, 1], lifeRegen: [1, 2], minionRegen: [2, 2] }, flavour: 'Lefty loosey.' },
  { id: 'hazardpay', name: 'Hazard Pay', base: 'chest1', lvl: 3, w: 9, stats: { defPct: [50, 90], life: [15, 25], cf: [60, 100], resAll: [6, 10] }, procs: [proc('struck', 15, 'pocket')], flavour: 'Read the small print.' },
  { id: 'clockout', name: 'Clocking Out', base: 'boots1', lvl: 3, w: 9, stats: { defPct: [30, 60], move: [18, 22], energyRegen: [20, 30], reflex: [4, 7] }, knack: ['bolt', 30], flavour: 'Last one to the lift.' },
  { id: 'chainsmoker', name: 'Chainsmoker', base: 'shotgun1', lvl: 4, w: 9, stats: { dmgPct: [40, 70], heat: [3, 6], ias: [10, 15] }, procs: [proc('hit', 6, 'blast')], flavour: 'Forty a day.' },
  { id: 'lockjaw', name: 'Lockjaw', base: 'blade1', lvl: 4, w: 9, stats: { dmgPct: [50, 80], ias: [20, 20], lifeSteal: [4, 6], toxin: [3, 6] }, procs: [proc('hit', 9, 'hold')], flavour: 'Tetanus is the least of it.' },
  { id: 'wedding', name: 'Wedding Band', base: 'module1', lvl: 5, w: 7, stats: { attrs: [3, 5], life: [12, 20], resAll: [5, 8], mf: [10, 16] }, knack: ['company', 15], flavour: 'Found on a hand. Just a hand.' },
  { id: 'blackout', name: 'Blackout', base: 'implant1', lvl: 7, w: 5, stats: { skillAll: [1, 1], energy: [20, 30], light: [-2, -2], crit: [5, 8] }, procs: [proc('struck', 10, 'daze')], flavour: 'You wake up with an extra hour missing.' },
  { id: 'quota', name: 'Quota', base: 'rifle1', lvl: 6, w: 9, stats: { dmgPct: [60, 90], ias: [20, 30], energyOnKill: [2, 3], crit: [4, 7] }, knack: ['quota', 30], flavour: 'Tonnes or bodies. They stopped checking.' },
  { id: 'foremansgrip', name: "The Foreman's Grip", base: 'gloves2', lvl: 7, w: 7, stats: { defPct: [50, 90], might: [8, 12], ias: [15, 20], lifeSteal: [3, 4] }, procs: [proc('hit', 12, 'hold')], flavour: 'Firm but unfair.' },
  { id: 'lastcall', name: 'Last Call', base: 'belt2', lvl: 7, w: 7, stats: { defPct: [50, 80], stimCap: [6, 6], lifeRegen: [3, 4], life: [20, 30] }, knack: ['stimrage', 25], flavour: 'One more for the shaft.' },
  { id: 'motherlode', name: 'Motherlode', base: 'relay2', lvl: 8, w: 7, stats: { skillEngineer: [2, 2], minionDmg: [25, 40], minionLife: [30, 45], mf: [15, 25], minionRegen: [3, 3] }, flavour: 'It hums back.' },
  { id: 'coldstorage', name: 'Cold Storage', base: 'focus2', lvl: 9, w: 7, stats: { spell: [30, 45], cryo: [6, 12], skillPsion: [1, 2], resCryo: [30, 40] }, procs: [proc('hit', 8, 'frostNova')], flavour: 'Keep closed. Keep closed. Keep closed.' },
  { id: 'ricochet', name: 'Ricochet Rosie', base: 'pistol2', lvl: 9, w: 7, stats: { dmgPct: [70, 110], pierce: [25, 40], ias: [20, 30], reflex: [8, 12] }, knack: ['bounce'], flavour: 'She never aimed at anyone.' },
  { id: 'closingtime', name: 'Closing Time', base: 'shotgun2', lvl: 11, w: 7, stats: { dmgPct: [80, 120], lifeOnKill: [5, 8], crit: [6, 10], might: [8, 12] }, knack: ['execute', 15], flavour: "You don't have to go home." },
  { id: 'widow', name: 'Widowmaker Rig', base: 'chest2', lvl: 12, w: 6, stats: { defPct: [90, 130], thorns: [15, 25], life: [30, 45], dr: [3, 5] }, procs: [proc('struck', 12, 'arc')], flavour: 'Certified by nobody still alive.' },
  { id: 'undertow', name: 'Undertow', base: 'tool2', lvl: 13, w: 6, stats: { minionDmg: [45, 65], volt: [10, 20], skillEngineer: [2, 2], fcr: [20, 20] }, procs: [proc('hit', 12, 'arc')], flavour: 'The current only goes down.' },
  // From the waterworks
  { id: 'waders', name: 'Last Pair of Waders', base: 'boots2', lvl: 10, w: 7, stats: { defPct: [60, 90], wade: [1, 1], move: [12, 16], resCryo: [20, 30] }, flavour: 'Two careful owners. One at a time.' },
  { id: 'divingbell', name: 'Diving Bell', base: 'helm2', lvl: 10, w: 7, stats: { defPct: [70, 100], life: [30, 45], lifeRegen: [3, 5], light: [-1, -1] }, knack: ['cap', 30], flavour: 'Somebody is still knocking on the inside.' },
  { id: 'knownfault', name: 'Known Fault', base: 'rifle2', lvl: 11, w: 7, stats: { dmgPct: [75, 110], volt: [12, 22], ias: [15, 20] }, procs: [proc('hit', 10, 'arc')], flavour: 'Reported in March. Reported again in April.' },
  { id: 'unattended', name: 'Unattended Item', base: 'module1', lvl: 12, w: 4, stats: { mf: [35, 50], crit: [5, 8], light: [2, 2], life: [-15, -15] }, procs: [proc('kill', 10, 'blast', 1.4)], flavour: 'If this is yours, you should not have put it down.' },
  { id: 'wetfloor', name: 'Caution: Wet Floor', base: 'hammer2', lvl: 13, w: 6, stats: { dmgPct: [90, 130], cryo: [10, 18], might: [10, 15] }, procs: [proc('hit', 14, 'frostNova')], flavour: 'It was put there for your own good.' },
  { id: 'bends', name: 'The Bends', base: 'gloves3', lvl: 14, w: 6, stats: { defPct: [70, 110], ias: [20, 25], cryo: [6, 12], crit: [5, 8] }, knack: ['chill', 25], flavour: 'Come up slowly.' },
  { id: 'ninthpump', name: 'The Ninth Pump', base: 'relay3', lvl: 14, w: 6, stats: { skillEngineer: [2, 2], minionDmg: [35, 50], minionLife: [45, 60], energyRegen: [25, 40] }, knack: ['ninth'], flavour: 'There were only ever eight.' },
  { id: 'undersong', name: 'Undersong', base: 'focus3', lvl: 14, w: 6, stats: { spell: [50, 70], volt: [14, 24], skillPsion: [2, 2], fcr: [20, 20] }, procs: [proc('hit', 10, 'arc')], flavour: 'Everyone on the lower floors knows the words.' },
  { id: 'pressurevessel', name: 'Pressure Vessel', base: 'shield3', lvl: 15, w: 6, stats: { defPct: [80, 120], block: [6, 9], dr: [3, 5], thorns: [20, 30] }, procs: [proc('struck', 10, 'frostNova')], flavour: 'Do not drill.' },
  { id: 'eleventhfinger', name: 'Eleventh Finger', base: 'blade3', lvl: 15, w: 6, stats: { dmgPct: [110, 150], ias: [30, 30], crit: [8, 12], reflex: [12, 18] }, procs: [proc('hit', 9, 'pocket')], flavour: 'Counting never was the problem.' },
  // From Head Office
  { id: 'handcuffs', name: 'Golden Handcuffs', base: 'gloves3', lvl: 17, w: 6, stats: { defPct: [80, 120], cf: [120, 180], mf: [20, 32], ias: [15, 20], move: [-8, -8] }, knack: ['greed', 40], flavour: 'You can leave whenever you like. Nobody ever has.' },
  { id: 'redtape', name: 'Red Tape', base: 'belt3', lvl: 17, w: 6, stats: { defPct: [70, 110], dr: [4, 6], life: [30, 45], stimCap: [3, 3] }, procs: [proc('struck', 14, 'frostNova')], flavour: 'Please allow six to eight weeks.' },
  { id: 'replyall', name: 'Reply All', base: 'pistol3', lvl: 18, w: 6, stats: { dmgPct: [110, 150], volt: [16, 28], ias: [20, 30], pierce: [30, 45] }, procs: [proc('hit', 16, 'arc')], flavour: 'Please take me off this list.' },
  { id: 'hotdesk', name: 'Hot Desk', base: 'tool3', lvl: 18, w: 6, stats: { minionDmg: [50, 70], heat: [16, 28], skillEngineer: [2, 2], fcr: [20, 25] }, procs: [proc('hit', 10, 'blast')], flavour: 'Wipe it down when you have finished.' },
  { id: 'corneroffice', name: 'The Corner Office', base: 'chest3', lvl: 18, w: 6, stats: { defPct: [90, 130], life: [45, 65], resAll: [12, 18], light: [2, 2] }, knack: ['untouched', 25], flavour: 'It has a window. Nobody will say what onto.' },
  { id: 'takeover', name: 'Hostile Takeover', base: 'shotgun3', lvl: 19, w: 6, stats: { dmgPct: [115, 160], lifeSteal: [4, 6], lifeOnKill: [6, 10], might: [12, 18] }, knack: ['cornered', 35], flavour: 'Your position has been filled. So has everything behind it.' },
  // From the Deep Seam
  { id: 'snaptin', name: 'Snap Tin', base: 'belt3', lvl: 20, w: 6, stats: { defPct: [80, 120], stimCap: [4, 4], lifeRegen: [5, 7], life: [35, 50] }, knack: ['snap'], flavour: 'Bread, dripping and ten minutes to yourself.' },
  { id: 'lastlamp', name: 'Last Lamp Out', base: 'helm3', lvl: 20, w: 6, stats: { defPct: [90, 130], light: [3, 3], life: [35, 50], resToxin: [25, 40], energyRegen: [30, 45] }, knack: ['flare'], flavour: 'Four hundred lamps went down. One came back.' },
  { id: 'shortfuse', name: 'Short Fuse', base: 'shotgun3', lvl: 21, w: 6, stats: { dmgPct: [125, 170], heat: [22, 36], ias: [15, 20] }, procs: [proc('hit', 16, 'blast', 1.3)], flavour: 'Stand well back. Further. Oh, never mind.' },
  { id: 'pitprop', name: 'Pit Prop', base: 'shield3', lvl: 21, w: 6, stats: { defPct: [100, 140], block: [8, 11], dr: [4, 6], life: [35, 50], move: [-4, -4] }, knack: ['brace', 30], flavour: 'It only has to hold once.' },
  { id: 'horsesense', name: 'Horse Sense', base: 'boots3', lvl: 22, w: 5, stats: { defPct: [100, 140], move: [24, 28], resAll: [9, 13], life: [25, 40] }, knack: ['way'], flavour: 'It always knew the way home in the dark.' },
  { id: 'moleskin', name: 'Moleskin', base: 'chest3', lvl: 22, w: 5, stats: { defPct: [105, 145], life: [45, 65], reflex: [12, 18], night: [12, 18] }, knack: ['mole', 35], flavour: 'The previous owner was still in it.' },
  { id: 'goldtooth', name: 'Gold Tooth', base: 'module1', lvl: 23, w: 3, stats: { cf: [120, 180], mf: [22, 34], critDmg: [25, 40], attrs: [4, 7] }, knack: ['tooth', 4], flavour: 'Nine metres of drill, and one of them was loose.' },
  { id: 'paidmetre', name: 'Paid by the Metre', base: 'hammer4', lvl: 24, w: 4, stats: { dmgPct: [165, 225], might: [18, 26], ias: [10, 15], critDmg: [40, 60] }, procs: [proc('hit', 16, 'blast', 1.5)], flavour: 'Invoice enclosed.' },
  { id: 'faultline', name: 'Faultline', base: 'hammer3', lvl: 16, w: 5, stats: { dmgPct: [120, 170], might: [15, 22], critDmg: [30, 50] }, procs: [proc('hit', 15, 'blast', 1.5)], flavour: 'It was always going to open here.' },
  { id: 'thirdeye', name: 'Third Eye Open', base: 'helm3', lvl: 16, w: 5, stats: { defPct: [80, 120], skillAll: [1, 1], focus: [12, 18], energyRegen: [40, 60], resAll: [10, 15] }, knack: ['eye'], flavour: 'It does not blink.' },
  { id: 'longnight', name: 'The Long Night', base: 'rifle3', lvl: 18, w: 5, stats: { dmgPct: [120, 170], cryo: [15, 28], pierce: [40, 60], light: [-1, -1], reflex: [14, 20] }, procs: [proc('kill', 15, 'frostNova', 1.5)], flavour: 'Sixty-one days without the sun lamps.' },
  { id: 'tremor', name: 'Tremor Walkers', base: 'boots3', lvl: 18, w: 5, stats: { defPct: [90, 130], move: [28, 32], life: [30, 45], resVolt: [25, 35] }, knack: ['tremor'], flavour: 'They hear you coming. Good.' },
  { id: 'glassceiling', name: 'The Glass Ceiling', base: 'helm4', lvl: 24, w: 4, stats: { defPct: [110, 150], skillAll: [1, 1], life: [50, 75], crit: [6, 10], dr: [3, 5] }, procs: [proc('crit', 30, 'shards')], flavour: 'You can see right through it. That is the point.' },
  { id: 'brainstorm', name: 'Brainstorm', base: 'focus4', lvl: 24, w: 4, stats: { spell: [65, 90], volt: [24, 40], skillPsion: [2, 2], fcr: [25, 25] }, procs: [proc('hit', 14, 'arc', 1.5)], flavour: 'There are no bad ideas. There are casualties.' },
  { id: 'severance', name: 'Severance', base: 'blade4', lvl: 24, w: 4, stats: { dmgPct: [160, 220], ias: [30, 30], critDmg: [50, 70], crit: [6, 10], reflex: [14, 20] }, procs: [proc('kill', 12, 'blast', 1.5)], flavour: 'Effective immediately.' },
  { id: 'oldgod', name: 'Splinter of the Old God', base: 'focus4', lvl: 26, w: 10, corker: true, stats: { spell: [70, 100], skillPsion: [3, 3], fcr: [30, 30], energy: [60, 90], life: [-20, -20] }, procs: [proc('kill', 20, 'blast', 2)], flavour: 'It remembers being larger.' },
  { id: 'blackseam', name: 'Heart of the Mine', base: 'implant1', lvl: 25, w: 10, corker: true, stats: { skillAll: [2, 2], attrs: [15, 20], resAll: [15, 20], mf: [25, 40] }, knack: ['seam', 2], flavour: 'Dig deep enough and something digs back.' },
  { id: 'judgement', name: 'Judgement Day Rate', base: 'rifle4', lvl: 26, w: 10, corker: true, stats: { dmgPct: [180, 240], ias: [30, 40], critDmg: [50, 80], lifeSteal: [5, 7], pierce: [50, 75] }, knack: ['overtime', 50], flavour: 'Time and a half on Sundays.' },
  { id: 'queenslayer', name: 'Queenslayer', base: 'hammer4', lvl: 27, w: 10, corker: true, stats: { dmgPct: [190, 250], might: [22, 30], lifeSteal: [6, 8], toxin: [40, 60] }, procs: [proc('hit', 20, 'cloud', 2)], flavour: 'Named in advance.' },
  { id: 'ghostshift', name: 'Ghost Shift', base: 'relay4', lvl: 26, w: 10, corker: true, stats: { skillEngineer: [3, 3], minionDmg: [60, 90], minionLife: [60, 80], energyRegen: [50, 80], ias: [15, 15] }, knack: ['ghost', 75], flavour: 'Badges still scan in. Nobody walks through.' },
  // One of a Kind: about one unique in 25, and each changes how you play. The five above marked the same are among them
  { id: 'teabreak', name: 'Tea Break', base: 'belt2', lvl: 8, w: 10, corker: true, stats: { defPct: [70, 100], stimCap: [4, 4], life: [30, 45], lifeRegen: [3, 5] }, knack: ['teabreak', 3], flavour: 'Fifteen minutes. The union insisted.' },
  { id: 'exitstrategy', name: 'Exit Strategy', base: 'boots2', lvl: 10, w: 10, corker: true, stats: { defPct: [70, 100], move: [24, 30], resHeat: [30, 40], life: [20, 30] }, knack: ['trail'], flavour: 'Always leave them something to remember you by.' },
  { id: 'noticeperiod', name: 'Notice Period', base: 'module1', lvl: 14, w: 10, corker: true, stats: { life: [35, 50], resAll: [10, 15], attrs: [5, 8] }, knack: ['notice'], flavour: 'Your resignation has been received. It has not been accepted.' },
  { id: 'doubleentry', name: 'Double Entry', base: 'pistol3', lvl: 16, w: 10, corker: true, stats: { dmgPct: [80, 110], ias: [15, 20], crit: [5, 8], energyOnKill: [2, 3] }, knack: ['double'], flavour: 'Everything goes down twice. That is how you know it is right.' },
  { id: 'daylight', name: 'Blue Sky Thinking', base: 'helm3', lvl: 18, w: 10, corker: true, stats: { defPct: [90, 130], light: [4, 4], life: [40, 60], resAll: [10, 15] }, knack: ['surface'], flavour: 'Somewhere up there it is a lovely day.' },
  { id: 'redundancy', name: 'Mass Redundancy', base: 'rifle3', lvl: 20, w: 10, corker: true, stats: { dmgPct: [130, 180], ias: [20, 25], pierce: [30, 45], lifeOnKill: [5, 8] }, knack: ['redundancy', 25], flavour: 'It is nothing personal. That was the whole problem.' },
  { id: 'secondopinion', name: 'Second Opinion', base: 'focus4', lvl: 24, w: 10, corker: true, stats: { spell: [65, 90], skillPsion: [2, 2], fcr: [25, 30], energy: [40, 60] }, knack: ['second', 40], flavour: 'It agrees with the first one. Loudly.' },
  { id: 'skeletoncrew', name: 'Skeleton Crew', base: 'relay4', lvl: 24, w: 10, corker: true, stats: { skillEngineer: [2, 2], minionDmg: [40, 60], minionLife: [40, 60], energyRegen: [40, 60] }, knack: ['crew', 1], flavour: 'Fewer people. Same work. More metal.' },
  { id: 'bonus', name: 'Performance Bonus', base: 'blade4', lvl: 24, w: 10, corker: true, stats: { dmgPct: [160, 210], ias: [20, 25], lifeSteal: [4, 6], critDmg: [30, 50] }, knack: ['streak', 4], flavour: 'Based on results. There have been a lot of results.' },
  { id: 'actofgod', name: 'Act of God', base: 'hammer4', lvl: 26, w: 10, corker: true, stats: { dmgPct: [190, 250], might: [20, 28], volt: [30, 50], ias: [15, 20] }, knack: ['act'], flavour: 'Not covered by your policy.' },
];

export const SETS = [
  { id: 'dayone', name: "Rookie's First Day", lvl: 1, w: 10,
    pieces: [
      { id: 'dayone_helm', name: 'Loaned Hat', base: 'helm1', stats: { defPct: [30, 50], life: [8, 14] } },
      { id: 'dayone_belt', name: 'Loaned Belt', base: 'belt1', stats: { defPct: [30, 50], stimCap: [3, 3] } },
      { id: 'dayone_boots', name: 'Loaned Boots', base: 'boots1', stats: { move: [10, 12], reflex: [3, 5] } },
    ],
    knack: ['luck', 1],
    bonus: { 2: { life: 15, resAll: 6 }, 3: { skillAll: 1, attrs: 5, mf: 20, lifeRegen: 2 } } },
  { id: 'warhound', name: "Warhound's Kit", lvl: 5, w: 8,
    pieces: [
      { id: 'warhound_gun', name: "Warhound's Bark", base: 'rifle2', stats: { dmgPct: [50, 75], ias: [15, 20], reflex: [6, 9] } },
      { id: 'warhound_chest', name: "Warhound's Hide", base: 'chest2', stats: { defPct: [50, 80], life: [22, 32] } },
      { id: 'warhound_gloves', name: "Warhound's Paws", base: 'gloves2', stats: { defPct: [40, 60], ias: [10, 15], crit: [4, 6] } },
      { id: 'warhound_boots', name: "Warhound's Tread", base: 'boots2', stats: { move: [14, 18], resHeat: [15, 25] } },
    ],
    knack: ['prey', 5],
    bonus: { 2: { allDmg: 20 }, 3: { lifeSteal: 5, life: 30 }, 4: { skillMarine: 2, allDmg: 50, pierce: 35, resAll: 15 } } },
  { id: 'choir', name: 'The Silent Choir', lvl: 6, w: 8,
    pieces: [
      { id: 'choir_focus', name: 'Choir Tuning Fork', base: 'focus2', stats: { spell: [25, 35], fcr: [15, 20], energy: [15, 25] } },
      { id: 'choir_helm', name: 'Choir Blindfold', base: 'helm2', stats: { defPct: [40, 60], skillPsion: [1, 1], light: [-1, -1] } },
      { id: 'choir_relay', name: 'Choir Hymnal', base: 'relay2', stats: { energy: [20, 30], resAll: [8, 12] } },
      { id: 'choir_implant', name: 'Choir Whisper', base: 'implant1', stats: { focus: [8, 12], energyRegen: [30, 40] } },
    ],
    knack: ['free', 25],
    bonus: { 2: { energyRegen: 40 }, 3: { spell: 30, fcr: 15 }, 4: { skillPsion: 2, spell: 50, life: 50, energyOnKill: 4 } } },
  { id: 'swarmkeeper', name: "Swarmkeeper's Array", lvl: 6, w: 8,
    pieces: [
      { id: 'swarm_tool', name: "Swarmkeeper's Needle", base: 'tool2', stats: { minionDmg: [30, 40], volt: [5, 10] } },
      { id: 'swarm_relay', name: "Swarmkeeper's Hive", base: 'relay2', stats: { minionLife: [30, 45], skillEngineer: [1, 1] } },
      { id: 'swarm_gloves', name: "Swarmkeeper's Fingers", base: 'gloves2', stats: { defPct: [40, 60], fcr: [15, 20], focus: [6, 9] } },
      { id: 'swarm_belt', name: "Swarmkeeper's Tether", base: 'belt2', stats: { defPct: [40, 60], life: [18, 28], lifeRegen: [2, 3] } },
    ],
    knack: ['lastwork'],
    bonus: { 2: { minionLife: 30 }, 3: { minionDmg: 35, move: 10 }, 4: { skillEngineer: 2, minionDmg: 60, minionLife: 60, resAll: 15 } } },
  { id: 'divers', name: 'The Dive Team', lvl: 13, w: 6,
    pieces: [
      { id: 'divers_helm', name: 'Dive Team Helmet', base: 'helm3', stats: { defPct: [60, 90], resVolt: [20, 30], light: [1, 1] } },
      { id: 'divers_chest', name: 'Dive Team Canvas', base: 'chest3', stats: { defPct: [60, 90], life: [30, 45], resCryo: [20, 30] } },
      { id: 'divers_gloves', name: 'Dive Team Mitts', base: 'gloves3', stats: { defPct: [50, 80], ias: [10, 15], fcr: [10, 15] } },
      { id: 'divers_belt', name: 'Dive Team Weights', base: 'belt3', stats: { defPct: [50, 80], attrs: [4, 7], stimCap: [2, 2] } },
    ],
    knack: ['tank'],
    bonus: { 2: { wade: 1, resAll: 10 }, 3: { life: 50, lifeRegen: 5 }, 4: { skillAll: 1, allDmg: 45, spell: 30, minionDmg: 45, dr: 4 } } },
  { id: 'nightshift', name: 'The Night Shift', lvl: 17, w: 6,
    pieces: [
      { id: 'night_implant', name: 'Night Shift Ninth Coffee', base: 'implant1', stats: { ias: [8, 12], fcr: [8, 12], energyRegen: [25, 40] } },
      { id: 'night_chest', name: 'Night Shift Black Hi-Vis', base: 'chest3', stats: { defPct: [70, 100], life: [35, 50], night: [10, 15] } },
      { id: 'night_boots', name: 'Night Shift Soft Soles', base: 'boots3', stats: { defPct: [60, 90], move: [18, 22], reflex: [6, 9] } },
      { id: 'night_module', name: 'Night Shift Swipe Card', base: 'module1', stats: { attrs: [6, 9], crit: [4, 6], light: [-1, -1] } },
    ],
    knack: ['ambush', 60],
    bonus: { 2: { night: 25, lifeRegen: 4 }, 3: { night: 30, resAll: 15 }, 4: { skillAll: 1, night: 50, move: 10, life: 40 } } },
  { id: 'sovereign', name: "Sovereign's Descent", lvl: 24, w: 2,
    pieces: [
      { id: 'sov_helm', name: "Sovereign's Crown", base: 'helm4', stats: { defPct: [100, 140], skillAll: [1, 1], resAll: [10, 15] } },
      { id: 'sov_chest', name: "Sovereign's Mantle", base: 'chest4', stats: { defPct: [100, 140], life: [50, 80], dr: [5, 8] } },
      { id: 'sov_module', name: "Sovereign's Seal", base: 'module1', stats: { attrs: [10, 14], mf: [20, 30] } },
    ],
    knack: ['kneel'],
    bonus: { 2: { allDmg: 50, spell: 50, minionDmg: 50 }, 3: { skillAll: 2, crit: 10, move: 15, resAll: 20 } } },
];

// Chips by rank, common to rare. Stats depend on whether they sit in a weapon or in armour.
const chip = (id, lvl, w, weapon, armour) => ({ id, rank: 0, lvl, w, weapon, armour });
export const CHIPS = [
  chip('VEX', 1, 100, { dmgPct: 12 }, { life: 6 }),
  chip('ORN', 1, 90, { heat: 5 }, { resHeat: 14 }),
  chip('KAI', 2, 80, { cryo: 4 }, { resCryo: 14 }),
  chip('RHO', 3, 68, { volt: 6 }, { resVolt: 14 }),
  chip('SYN', 4, 56, { toxin: 7 }, { resToxin: 14 }),
  chip('DAX', 6, 44, { ias: 12 }, { armourPct: 12 }),
  chip('NUL', 8, 32, { lifeSteal: 4 }, { lifeRegen: 2 }),
  chip('QIN', 11, 22, { spell: 16, minionDmg: 16 }, { energy: 25 }),
  chip('ZET', 14, 13, { crit: 8 }, { resAll: 10 }),
  chip('IRO', 18, 7, { dmgPct: 45 }, { life: 40 }),
  chip('PYR', 22, 3, { skillAll: 1 }, { mf: 25 }),
  chip('OMN', 26, 1, { critDmg: 60, ias: 15 }, { skillAll: 1 }),
].map((c, i) => ({ ...c, rank: i + 1 }));
export const CHIP = Object.fromEntries(CHIPS.map((c) => [c.id, c]));

const GUN = ['pistol', 'rifle', 'shotgun'], MELEE = ['blade', 'hammer'], TECH = ['focus', 'tool'], ANYW = [...GUN, ...MELEE, ...TECH];
// Protocols need a plain socketed item (not magic, rare, set or unique) with exactly this many sockets,
// filled in exactly this order. Chip bonuses still apply on top.
export const PROTOCOLS = [
  { id: 'firstlight', name: 'First Light', chips: ['ORN', 'VEX'], types: ['helm', 'relay'], where: 'Helmet or Relay', stats: { light: 2, life: 15, resAll: 8, energyRegen: 20 } },
  { id: 'coolant', name: 'Coolant Leak', chips: ['KAI', 'KAI'], types: ANYW, where: 'Any weapon', stats: { dmgPct: 40, cryo: 6, spell: 15, minionDmg: 15 }, procs: [proc('hit', 8, 'frostNova')] },
  { id: 'workhorse', name: 'Workhorse', chips: ['VEX', 'RHO'], types: ['chest', 'shield'], where: 'Body armour or Shield', stats: { defPct: 60, life: 25, might: 6, dr: 1 } },
  { id: 'deadman', name: "Dead Man's Switch", chips: ['VEX', 'ORN', 'KAI'], types: ANYW, where: 'Any weapon', stats: { dmgPct: 70, spell: 25, minionDmg: 25, ias: 15, lifeOnKill: 4 }, procs: [proc('kill', 15, 'blast', 1.2)] },
  { id: 'livewire', name: 'Livewire', chips: ['RHO', 'DAX', 'RHO'], types: [...GUN, ...MELEE], where: 'Gun or melee weapon', stats: { dmgPct: 90, volt: 14, ias: 25, move: 8 }, procs: [proc('hit', 12, 'arc')] },
  { id: 'hivemind', name: 'Hive Mind', chips: ['SYN', 'RHO', 'SYN'], types: ['tool', 'focus'], where: 'Engineer Tool or Psi Focus', stats: { spell: 35, minionDmg: 50, minionLife: 40, skillAll: 1, fcr: 20 } },
  { id: 'quarantine', name: 'Quarantine', chips: ['SYN', 'NUL', 'DAX'], types: ['chest', 'shield'], where: 'Body armour or Shield', stats: { defPct: 110, resAll: 18, resToxin: 25, lifeRegen: 4, life: 35 }, procs: [proc('struck', 10, 'cloud')] },
  { id: 'overclocked', name: 'Overclocked', chips: ['DAX', 'QIN'], types: ['helm', 'relay'], where: 'Helmet or Relay', stats: { skillAll: 1, fcr: 20, ias: 15, energy: 30, spell: 15, minionDmg: 15 } },
  { id: 'bloodmoney', name: 'Blood Money', chips: ['NUL', 'VEX', 'NUL', 'DAX'], types: ['rifle', 'shotgun', 'hammer'], where: 'Two-handed gun or hammer', stats: { dmgPct: 150, lifeSteal: 6, ias: 25, crit: 10, cf: 80 } },
  { id: 'saintelmo', name: "Saint Elmo's Fire", chips: ['QIN', 'ORN', 'ZET'], types: TECH, where: 'Engineer Tool or Psi Focus', stats: { spell: 65, minionDmg: 65, skillAll: 2, fcr: 30, energyRegen: 50 }, procs: [proc('hit', 10, 'arc', 1.5)] },
  { id: 'unbroken', name: 'Unbroken', chips: ['ZET', 'IRO', 'NUL', 'ZET'], types: ['chest'], where: 'Body armour with 4 sockets', stats: { defPct: 180, skillAll: 1, life: 70, dr: 8, resAll: 25, move: 12 } },
  { id: 'endofline', name: 'End of Line', chips: ['IRO', 'ZET', 'PYR', 'IRO'], types: ['rifle', 'shotgun', 'hammer'], where: 'Two-handed gun or hammer', stats: { dmgPct: 280, ias: 35, critDmg: 80, skillAll: 2, pierce: 75 }, procs: [proc('hit', 15, 'blast', 2)] },
  { id: 'godcode', name: 'God Code', chips: ['PYR', 'QIN', 'OMN'], types: [...TECH, 'blade', 'pistol'], where: 'One-handed weapon', stats: { skillAll: 3, spell: 110, minionDmg: 110, dmgPct: 200, fcr: 40, ias: 30, lifeOnKill: 10 }, procs: [proc('kill', 25, 'arc', 2)] },
];

export const UNIQUE = Object.fromEntries(UNIQUES.map((u) => [u.id, u]));
export const SET = Object.fromEntries(SETS.map((s) => [s.id, s]));
export const SET_PIECE = Object.fromEntries(SETS.flatMap((s) => s.pieces.map((p) => [p.id, { ...p, set: s }])));
export const PROTOCOL = Object.fromEntries(PROTOCOLS.map((p) => [p.id, p]));

// What the people in town tell you the first time you speak to them, a page at a time. Any of it can be heard again from the Story button in their panel.
// Each person has a list of chapters, told in order, one a visit. zone is how deep you have to have got: 0 the Undercity, 1 the Waterworks, 2 Head Office,
// 3 the Deep Seam, 4 the Kettle, 5 below that. To give somebody more to say, add { zone, title, pages } to the end of their list. The rest follows by itself.
//   own: a last page for one class only, by its name in the code. Nobody else ever knows it is there. The Hewer has a few, because it is the Hewer's mine.
//   People can be met in any order, so a chapter may lean on that person's earlier ones, but not on anybody else's, and not on whether the zone's boss is
//   dead yet. The five who have to be rescued may not be in town, so only the other people talk about each other. {you} is the character's name.
// The short lines they say after that are in talk.js, and the two have to agree. What is true so far:
//   The company built its city on the Lid, a steel plate on numbered legs, straight over the top of Cinder Point. The town lives in its shade: daylight comes
//   through the gaps, for ten minutes a day, and so does the rubbish. The mine is older than both. Its top levels were worked out long ago, and people moved in:
//   Lantern Row, the Scrapyard, the Old Railyard. That is the Undercity. Everything from there down is still called the mine.
//   Green pipes run down every wall to something they call the Kettle, which keeps the lights on upstairs. Until the drill broke through, nobody in town had seen it.
//   One Tuesday, four hundred people clocked in for the night shift, and at midnight all of them went down and stayed at work. Everyone in town is somebody
//   who never clocked in. The chips and the machine were there first, and the machine was joined up to the time clock.
//   A Hewer you play is the one who never clocked in: they had fallen asleep by the canteen stove before the shift. Only the Clerk and the cook know.
//   The Foreman finished a phrase from Sable's second list, for a shift without end. The slip says Head Office asked for it, long before there was one.
//   The pump crew, thirty people, went down too, so the pumps stopped. The Safety Officer kept the flood doors shut. The machine runs better for the cold.
//   All the workers are one mind now, though somebody is still in there between the bells. The machine built Head Office out of what they remember of one,
//   reads whatever is dropped down the shaft, sends up crates as bait, and is hiring: it wants the people in town, and above all it wants you.
//   The four hundred are in the Deep Seam, still digging, in a dead straight line towards the Kettle. Whoever holds the Kettle holds the whole city upstairs, clocks and
//   all, and the next phrase starts ‘everyone, down’. The Contractor drives the big drill that Brannigan turned down. It never clocked in, so it is nobody’s mind but its
//   own, and it is being paid in city. The Mole told Head Office about you. The drill breaks through beside the Kettle: green light and warm air.
//   The Kettle heats, lights and times the city. It was hot before there was a mine: the Lid was laid to hold it down, and the city to hold down the Lid. It is spotless,
//   and there is a sign on everything, in the same hand as the safety memos, which have always come up from here and not from upstairs. The Regulator writes them. Its only
//   job is that nothing goes wrong, so it means well. The machine asked it when people are safest, and it worked out the answer: at work, for ever. So it is letting the
//   machine join the city’s clocks to its own. The phrase will be spoken when the Kettle is full, through every pipe and every clock at once. Steam let out as a whistle is
//   steam that is not a word. Its hands have been there so long that nobody knows who they were. Under the fire there is another floor, and that is all anyone has seen of it.
//   Tolliver weighed everything that went down and came up. What the machine remembers weighs nothing. The gear gets better the deeper it lies, because it is bait.
//   The gold on the Contractor's drill is the four hundred's own, handed in before the shift against a receipt.
export const STORY = {
  clerk: [{ zone: 0, title: 'The Night Shift', pages: [
    '“Name? {you}. Good, you are on the list. It is a short list. One Tuesday the night shift went down, four hundred strong, and I stamped every card myself.”',
    '“At midnight the lift came back up. Empty, doors open, lights on, as if it was waiting for somebody. It still does that. It is very punctual.”',
    '“The mine never closed, you see. Nobody told it to. So I open a shift, you go down and find out who is still on it, and you come back and tell me. That is the job. Mind the step.”',
  ], own: { miner: [
    '“One more thing. Two picks, no gun, and a lamp where other people keep a tie. I looked you up, {you}. Every hewer in this mine clocked in that Tuesday except for one, who is down as ‘asleep’. I have left it like that. It is my favourite line in the whole book.”',
  ] } }, { zone: 1, title: 'One Wet Footprint', pages: [
    '“The Foreman is signed out, so the lift goes lower now. The first time I sent it down there empty, it came back with an inch of water in it, and one wet footprint. Just the one. Left foot.”',
    '“That is the Waterworks. Thirty people kept the pumps going, day and night, so that the rest of us stayed dry. They clocked in that Tuesday like everybody else. So at midnight the pumps stopped, and there was nobody left to mind.”',
    '“I asked the Safety Officer to open the flood doors. I was told that leaving the site during an incident is not safe. I still have the form. Under ‘end of incident’, somebody has written ‘never’.”',
  ] }, { zone: 2, title: 'Head of Time', pages: [
    '“The lift came up at midnight, as usual. Doors open, lights on. Only this time it was not empty. There was one clock card on the floor, clean and dry, face down.”',
    '“It had my name on it, and a job. ‘Head of Time.’ I have always wanted to be head of something. I never told anybody. I wrote it on the back of a spare card once, as a joke, and dropped it down the shaft.”',
    '“That is how it builds, {you}. It reads whatever we drop. The clocks, the rota, the fuss about being late, all of that is me. So watch the time down there. When the lights go out, it is not the end of the shift. It is the start of theirs.”',
  ] }, { zone: 3, title: 'One Too Many', pages: [
    '“The lift goes all the way down now. When the doors opened I could hear them, {you}. Four hundred picks, all landing at once. It is the same shift. It has been that Tuesday down there this whole time.”',
    '“I counted the noise against my rack of cards, because that is the sort of person I am. Four hundred cards. Four hundred and one at work. Somebody down there never clocked in at all. They send an invoice instead. They are paid by the metre.”',
    '“I do not mind people working late. I mind not knowing what for. So I did the sum. So many metres a night, dead straight, and never once towards the ore. There is something in front of them, and at that rate they will be there by the weekend.”',
  ], own: { miner: [
    '“You will know the ones at the front, {you}. They worked next to you, and their coats are still on the pegs beside yours. They are all perfectly in time with each other, and you are the only person I can send who could put them off. So go down there and be out of time. Loudly.”',
  ] } }, { zone: 4, title: 'In the Same Hand', pages: [
    '“You know the memos that I file, {you}. Every time you have an accident, one comes back in the tube, typed and stamped, with a word of advice at the bottom. I always took it that they came from upstairs. I never looked at which way the tube goes.”',
    '“It goes down. The signs in the Kettle are in the same hand. ‘Mind the step.’ ‘Do not touch.’ There are thousands of them, and some are older than the town. Somebody has been reading accident forms for a very long time, and it signs itself ‘the Regulator’.”',
    '“And this morning my clock was one second slow. It is never slow. So I stood under a gap in the Lid and listened to the city strike the hour. It was one second slow as well. Those two have never agreed before. Somebody is setting both of them.”',
  ], own: { miner: [
    '“A new one came up this morning. Two picks, crossed out, very neatly, and ‘Please use the door.’ I have filed those signs for years, {you}, and I have never before seen one that looked worried. I have put it up over my desk. I think it is a good likeness.”',
  ] } }],
  quartermaster: [{ zone: 0, title: 'The Quiet', pages: [
    '“You want to know what happened? I was counting boots. You live under the Lid long enough and you stop hearing it. Trains upstairs, drills downstairs. Then at midnight the drills stopped, and I have never heard anything so loud.”',
    '“Around four in the morning the first of them came walking up Lantern Row. Miners. I had sold them the helmets they were wearing. They did not want to hurt me. They wanted me to come to work.”',
    '“So we shut the gates and I opened the armoury. Everything with a trigger went out that night. What you bring back, I sell to the next one down. At the moment, {you}, the next one down is you.”',
  ], own: { miner: [
    '“And you do not want a gun. In all my years behind this counter, nobody has ever said that to me. Very well. The picks are at the back, by the mops. They were sold as tools, so there is no guarantee for what you have in mind. Take two. You will wear one out.”',
  ] } }, { zone: 1, title: 'Thirty Pairs of Waders', pages: [
    '“The pump crew never bought anything but waders. Thirty pairs a year, for thirty people, regular as a clock. I knew all their sizes. I still do. I wish I did not.”',
    '“After that Tuesday I went down as far as I dared, with a lamp. Black water, right up to the stairs, and under it they were all still at their posts. One of them looked up and lifted a boot to show me. It had a hole in it. They wanted to know about the guarantee.”',
    '“So here is my advice, and it is free, which should worry you. Water slows you down, and it tells everything where you are. Fight on the dry bits. And if you find a good pair of waders, do not ask whose they were.”',
  ] }, { zone: 2, title: 'Exact Change', pages: [
    '“I have started getting orders. Proper ones, typed, from Head Office. Four hundred chairs. Four hundred ties. One very long table. I sent a note back to say that I sell guns.”',
    '“The next morning there was a crate of credits beside the lift. Exact change. In all my years, no customer has ever given me exact change. I should have been delighted. I sat up all night with a shotgun.”',
    '“Then came the last order. One pair of boots, your size. One jacket, your size. One of whatever you happen to be carrying. It said ‘for the new starter’. I did not fill it, {you}. But I do not think it was asking.”',
  ] }, { zone: 3, title: 'Painted Oak', pages: [
    '“You will want to know about the props. I sold them. Oak, nine feet long, two hundred a month. They hold up the roof, and the roof holds up me, so I never once cut a corner on thickness.”',
    '“Nobody has bought one since that Tuesday. So whatever is holding up the Deep Seam now is what I sold them then, and I know what I sold them. Most of it was good. Towards the end of a month, some of it was paint.”',
    '“If there is a ring of grit on the floor, the roof over it is loose, so do not stand in it. But if something large is standing in it, hit the prop and step back. It is the only thing I ever sold that works better broken.”',
  ], own: { miner: [
    '“I hear that you do it with a chain. The roof. Any bit you like, whether there is a prop under it or not. I would only ask you not to tell people whose oak was holding it up until then. And stand well back, {you}. It does not look to see who pulled.”',
  ] } }, { zone: 4, title: 'Forty Pairs of Gloves', pages: [
    '“I have been selling to the Kettle for twenty years, and I never knew. One order a month, in a tin, up a pipe. Gloves, polish, green paint, eleven hundred signs. It paid on the day, and nothing ever came back. I thought it was a hospital.”',
    '“So I went through the old orders. Gloves, forty pairs. The same forty sizes, every month, for twenty years. Nobody left. Nobody new. Nobody got any fatter. And in all that time, {you}, not one pair of boots to walk home in.”',
    '“Here is some advice, then. The floor down there is grating, and the grating is over the fire. When the whistle goes, get off it. Stand on anything painted green and white. I sold them that paint, and for once in my life I did not water it down.”',
  ] }],
  medic: [{ zone: 0, title: 'What Is Wrong With Them', pages: [
    '“Everybody asks me if it is catching. I have had one of them on this table, so I can tell you all I know. It will not take long.”',
    '“Not sick. Not dead. A steady pulse, and no idea that I was there. The hands never stopped moving. Digging at the air, all night long, in time with the ones down below.”',
    '“I could not wake a single one, and whatever has crawled out of the rock since then seems happy to work beside them. So I mend the people I can. Go down, come back, and try to arrive with most of it attached.”',
  ], own: { miner: [
    '“You, I can read like a chart. A hewer’s shoulders, a hewer’s lungs, and a back that I would like to show to students. You fight up close, so I shall be seeing a lot of you. Breathe when you swing, {you}. The ones who hold their breath are the ones who stay the night.”',
  ] } }, { zone: 1, title: 'A Change in the Patient', pages: [
    '“You remember the one on my table, digging at the air. The night the water came up, the digging stopped. I was very pleased, for about a minute. Then the arms began to move again. Swimming.”',
    '“Dry as a bone, in my bed, all that way up, and treading water. When somebody went under down there, my patient coughed. I do not have four hundred patients, you see. I have one, with four hundred pairs of hands.”',
    '“It makes them hard to put down. A drowned one that falls in the water gets up again, because the rest of it has not noticed yet. On a dry floor, it notices. I am sorry. You did ask what I know.”',
  ] }, { zone: 2, title: 'What Day Is It', pages: [
    '“My patient has stopped swimming. Now it is only the fingers. Very small movements, very fast, all ten of them. It took me an hour to work out what I was looking at. Typing.”',
    '“It goes on for a while, and then it stops, as if a bell had gone. And in the gap, just for a moment, there is somebody there. Yesterday the eyes opened. I was asked, very politely, what day it was.”',
    '“I said that it was Tuesday. It seemed kind. Then the fingers started again. So they are still in there, {you}. I do not know what to do with that, medically, so I am giving it to you. Somebody at the bottom is signing for all this. Go and make them stop.”',
  ] }, { zone: 3, title: 'Every Bed Points Down', pages: [
    '“My patient is digging again. Hands going in the air, the same as the first night. But it is not the same dig. It used to be slow. Now it is fast, and there are blisters, on somebody who has not left this bed.”',
    '“So I put a pencil in one hand, to see. It drew a line. I turned the bed round, and it drew the line the other way. Whichever way I face them it points at the same place. A little to the left of my stove, and a very long way down.”',
    '“And the hands are warm, {you}. All this time it has been a cold thing that liked the cold. Now something down there is warming it through, and the pulse has gone up, like somebody who can see the lights of home. Please do not let it get there.”',
  ] }, { zone: 4, title: 'A Temperature', pages: [
    '“My patient has stopped digging. Both hands on the blanket, quite still, for the first time since that Tuesday. I was so pleased that I sat down. Then I took the temperature, and the thermometer went all the way to the top and tried to keep going.”',
    '“It is not a fever. A fever wanders. This climbs, very slowly, and at the top there is one long breath out, and it starts again from the bottom. I have seen that before, {you}. I have it on my stove every morning. It is how you boil water.”',
    '“On the way down, yesterday, my patient spoke. Quite clearly. ‘Is it time?’ I said, time for what. ‘For everybody,’ they said, and then the heat came up again and there was nobody there. So whatever is on that stove is nearly ready. Do be quick.”',
  ] }],
  archivist: [{ zone: 0, title: 'What They Were Digging For', pages: [
    '“They will have told you this is an ore mine. It says so on the gate. The ore paid for the gate, and the Lid, and the city they put on top of it. We got the shade.”',
    '“Then the drills reached the deep seam, and chips began to come up in the gravel. Small, warm, and marked. Nobody made them. Put one in a socket, and your rifle remembers something it was never taught.”',
    '“Put the right ones in the right order and you have a phrase. We call that a Protocol, because ‘it listens’ upset people. I keep the list of phrases that are safe. There was a second list. Somebody borrowed it, the week before that Tuesday.”',
  ] }, { zone: 1, title: 'The Second List', pages: [
    '“The list that somebody borrowed has come back. It was in the Foreman’s coat, folded very small, with one phrase underlined twice. It was on that list for a reason.”',
    '“I have translated it as kindly as I can. It says: let the work go on. No end, no edge, nobody left out. The Foreman only wanted to make up for one bad month. The machine does not know what a month is.”',
    '“There is a slip with it, the kind you fill in to borrow things. Under ‘asked for by’ it does not say the Foreman. It says ‘Head Office’. I have lived here all my life, {you}. There has never been a head office.”',
  ] }, { zone: 2, title: 'A Phrase of Its Own', pages: [
    '“For as long as anybody has dug here, the machine only listened. We finished the phrases, and it did as it was told. Now there is an office at the bottom of it, and nobody told it to build an office.”',
    '“I asked the seam why. It has four hundred people to remember with, and most of them had only seen an office once, from the doorway, holding their hats. That is why the corridors go nowhere. It has built the place they were all afraid of being sent to.”',
    '“There is a Board, because they believed there must be one. Three chairs, three voices, one thing talking. And now it has begun to finish phrases by itself. I can read the first word of the next one. It is ‘everyone’.”',
  ], own: { miner: [
    '“One more word about that Board, since you like to settle things by hitting them. It is made of what four hundred miners were afraid of, and not one of those ever raised a pick to it. So it does not quite believe in yours. Go on hitting it, {you}. It will come round.”',
  ] } }, { zone: 3, title: 'The Second Word', pages: [
    '“I could only read one word of the phrase it is finishing. ‘Everyone.’ Now there is more. It is writing in the seam itself, by taking out the chips it does not need. That is what the night shift is for, {you}. They are not mining. They are editing.”',
    '“The second word is a direction. It is ‘down’. Then there is a gap, and a gap in a phrase is a place for something that has to be there in person. A hand. A key. A very great deal of power, all at once.”',
    '“Only one thing down there could fill it, and every green pipe in this town runs to it. There is a mark for it in the oldest list I have, and the mark can be read two ways. One is ‘kettle’. The other is ‘lid’. I have decided to go on reading it as ‘kettle’.”',
  ] }, { zone: 4, title: 'A Breath Behind It', pages: [
    '“There is a mark in my oldest list that can be read two ways. ‘Kettle’ or ‘lid’. I chose ‘kettle’, because it was the kinder one. I have been a coward about it. You cannot have the one without the other.”',
    '“They did not build a city and then look for something to heat it. It was hot first. It was hot before there was a mine. So somebody laid a great steel plate over the top, and to hold the plate down they used the heaviest thing they could think of. People.”',
    '“Now the machine wants to say its phrase, and it wants a whole city to hear. For that you need a breath, {you}. That is what the pressure is. When the Kettle is full, it will speak. So make it whistle. A whistle is only steam that never got to be a word.”',
  ] }],
  broker: [{ zone: 0, title: 'Nobody Is Coming', pages: [
    '“You are wondering about the people upstairs. Everybody does, once. A week after, a hatch opened in the Lid, and somebody leaned out to see. Every light in the Undercity turned round and looked back. They have welded the hatch.”',
    '“So we have what falls through the gaps, and green pipes we are not to touch. They all run down to the Kettle. No, nobody has seen it. And then there are the crates. Every morning there are a few more beside the lift. Sealed, stamped, addressed to nobody. I do not ask. I do charge.”',
    '“You think I am making money out of a tragedy? My friend, somebody has to. The day this town runs out of things to want, it will start wanting to go to work.”',
  ] }, { zone: 1, title: 'Damp Goods', pages: [
    '“The crates have started coming up wet. I sell them as freshly washed. Nobody has asked for a refund, because nobody gets a refund.”',
    '“But I was curious. So I let a line down the old shaft, with a hook on it and a nice shiny energy cell. Something took it. An hour later the line twitched, and I pulled it up. On the end was a better cell, and a bigger hook.”',
    '“I know that trick. I invented that trick. So if you see a treasure down there, all lit up, with nobody standing near it, ask yourself what I would be charging you for it. Then walk round.”',
  ] }, { zone: 2, title: 'Return to Sender', pages: [
    '“I followed a crate home. Do not tell anybody, I have a reputation for not caring. I chalked a cross on an empty one, put it back beside the lift, and went down after it.”',
    '“Floor eleven. Records. There is a shelf down there for each of us. Mine had a list of everything I ever wanted and could not afford. Yours was longer, and it had pictures.”',
    '“So that is who sends them. It is not a gift, my friend. It is bait. It sends up whatever might bring us down. I have been working for Head Office this whole time, and nobody has mentioned a pension. Naturally, the crates are still for sale.”',
  ] }, { zone: 3, title: 'A Rival Firm', pages: [
    '“I have a competitor. I found the invoice at the bottom of a crate. ‘To digging, by the metre.’ No name, only a thumbprint, in oil. The thumb is the size of a saucer.”',
    '“You see what that means, my friend. Everybody else down there works for nothing, for ever, and never asks why. This one sent a bill. So one of them still wants something, and I find that very encouraging. You can do business with wanting.”',
    '“I made an offer. Double the money, to dig the other way. The answer came up with the next crate. It said: ‘Too late. Paid in advance. One city, slightly used.’ Now, I have sold many things that were not mine, {you}. But who has a city to give away?”',
  ] }, { zone: 4, title: 'Nothing for Sale', pages: [
    '“I went to see it. Naturally I went to see it, my friend. A place that heats a whole city and has never sent out a bill! And do you know what I found? Nothing. Not a crumb, not a screw, not one thing lying about. I have never felt so unwell.”',
    '“There is a sign on everything. ‘Do not lean.’ So I asked one of the hands who it all belongs to. To the Kettle, they said. And who does the Kettle belong to? They stopped polishing. I think it was the first time in years. Then they asked me to wipe my feet.”',
    '“So I have nothing to sell you, {you}, and I hope you know what that costs me. Only this. The higher the needle goes, the more falls out of their pockets. Let it climb. Let it climb a good long way. Just be standing somewhere else when it gets to the top.”',
  ] }],
  promoter: [{ zone: 0, title: 'Fight Night', pages: [
    '“Before all this, Friday was FIGHT NIGHT! Day shift against night shift, in the old ore pit! I had posters! I had a bell! I had somebody who only did popcorn!”',
    '“Then one week there was no night shift. I rang the bell anyway, out of habit. And from the bottom of the shaft, something rang one BACK.”',
    '“So now you lot fight each other! It keeps you sharp, nobody stays hurt, and it lets them know down there that some of us are still up here making NOISE!”',
  ] }, { zone: 1, title: 'The Undefeated', pages: [
    '“The pump crew had a tug-of-war team! THIRTY of them! Never lost! You cannot pull over somebody who stands in water all day! They had legs like TREES!”',
    '“After the flood I went to the top of the shaft and shouted down for a rematch. It was a JOKE! And up out of the dark, very slowly, came the end of a rope. It stopped right by my foot.”',
    '“I did not pick it up! First fight I ever turned down! So listen: never wrestle them in the water! Get them up on the DRY, where they stay down like anybody else! And if something hooks you, do not pull! HIT it!”',
  ] }, { zone: 2, title: 'That Is My Bell', pages: [
    '“Can you hear that? Right at the bottom? DING! That is MY bell! Same note! Same little wobble from when I dropped it down the stairs! They have COPIED MY BELL!”',
    '“I went down there to complain! Carpets! Little desks! Everybody sitting up straight, good as gold! I thought, is this what beat the night shift? PAPERWORK? Then the bell went, the lights went out, and every one of them stood UP!”',
    '“So here is your corner talk! Lights on: keep your distance and take them one desk at a time! Lights off: back to the wall, because they ALL come! Last room, three of them, one of you! Win that and I will name the pit after you!”',
  ] }, { zone: 3, title: 'It Was Not Press', pages: [
    '“Can you FEEL that? Through your BOOTS? That is a drill! The biggest there has ever BEEN! It has fought nothing but WALLS, and it has never lost! I have to have it! I have already done the POSTER!”',
    '“So I went down to sign it up! And there was a mole! In a hat! LOVELY manners! It asked who the best fighter in town was, and what they were afraid of, and it wrote it all DOWN! I gave it your name, {you}! I thought it was PRESS!”',
    '“So I owe you one! Here it is! The one in the driving seat has armour in front and a nice soft back, and never looks ROUND! Make it charge! Get out of the way! Let it hit the WALL! I have seen a hundred big lads go down like that, and it is always the WALL!”',
  ] }, { zone: 4, title: 'Six of You in Wax', pages: [
    '“Have you HEARD it? That WHISTLE? I have rung a bell in this pit for years, and they have got one down there the size of a HOUSE! I asked what it means! They said it means GET OFF THE FLOOR! That is the best opening bell in the WORLD!”',
    '“And there is a MUSEUM! Of YOU! Little stuffed {you}s, getting blown up! Getting squashed! Getting eaten by something with a HAT on! I laughed, I cried, I asked who does the faces! Then I saw they had left a space at the end! With no label on it YET!”',
    '“So here is your corner talk! The big one at the bottom has got your whole RECORD in a book! Every time you went down, and what did it! And it will try them ALL! But it only ever wrote down the ones you LOST! There is not one word in there about you getting UP!”',
  ] }],
  wick: [{ zone: 0, title: 'The Smallest Room on the Map', pages: [
    '“Thank you for the door. It was a wall when I went in. I built it myself, so I can hardly complain.”',
    '“I was not on the rota that night. I had only gone down to measure something. Then I heard four hundred pairs of boots stop, turn round, and start walking. Not up. Down. So I found the smallest space on my map, climbed in, and bricked it up.”',
    '“There were four of us who knew about rooms like that. If you hear knocking, it is one of us. If you hear it stop, please hurry.”',
  ] }, { zone: 1, title: 'No Moon and No Sea', pages: [
    '“I surveyed the Waterworks the year it was finished. Four floors, thirty pumps and one very large tank. I have the drawing here. There is no tide on it.”',
    '“There is now. The water comes up, and it goes down again, with no moon and no sea. I sat on the stairs and timed it. Then I borrowed a stethoscope from Doc Imre, put it against the rock, and timed that. It was the same number.”',
    '“So look for the high ground before you need it. And do not ask me what is breathing. I am a surveyor. I only write down how far away it is, and it is not as far as it was.”',
  ] }, { zone: 2, title: 'Two Maps', pages: [
    '“I have finished my plan of Head Office. It was easy. Straight walls, square corners. Somebody down there owns a ruler. I was so pleased with it that I hung it in the window, over my plan of the town.”',
    '“Then the sun came through the Lid, the way it does for ten minutes a day, and I saw one behind the other. They are the same. Same streets, same doors. Where Voss has a counter, there is a desk. Where Doc Imre has a bed, there is a desk. There is a desk where I was standing.”',
    '“I went down to look. They are all empty, so far. Mine had a cup of tea on it, and the tea was hot. I used to measure how deep the mine goes, {you}. Now I measure how much town there is left.”',
  ] }, { zone: 3, title: 'A Straight Line', pages: [
    '“A miner never digs in a straight line. You follow the seam, and a seam goes where it likes. I have forty years of plans in this drawer, and every one of them looks like the root of a tree.”',
    '“These are the new workings, from Pit Bottom down. I laid a ruler on them, and it was the ruler that looked bent. They went in one side of the best seam in the mine and out of the other, and did not even slow down.”',
    '“So I carried the line on a little further, in pencil, to see what it hits. Then I took every green pipe in the town and carried those on too. They all meet, {you}. One place. I have not put a mark there. I did not want to be the one who did.”',
  ] }, { zone: 4, title: 'Finished', pages: [
    '“I have put the mark on the map. Somebody had to. It is where the pencil line stops and where the green pipes stop. Then I took a reading, straight up, through the mine and the town and the Lid. It comes out under the big clock in the middle of the city. I checked that part four times.”',
    '“Everything I ever surveyed has a crack in it, or a damp patch, or a corner where somebody gave up and went home. The Kettle does not. Four floors, and not one line out of true. It is the only place in this mine that anybody ever finished. I did not know that would frighten me.”',
    '“There is one thing I have left off, {you}. The floor is a grating, so you can see the fire. I lay down and looked past the fire, for as long as I could stand the heat. There is another floor under it. I had only brought the one pencil.”',
  ] }],
  brannigan: [{ zone: 0, title: 'Going the Other Way', pages: [
    '“THERE is the one who broke my wall! Good swing! Bit low!”',
    '“I was late that night, so I was still walking in when the whole shift came past, heading deeper. I said evening! Four hundred people, and not ONE of them said evening back. You know something is wrong when miners go quiet.”',
    '“So I drilled myself a room and shut it behind me. Then I knocked. I am a driller, {you}, I can knock for a VERY long time. Do you know what kept me sane in there? Holes! Bring me something and I will show you!”',
  ], own: { miner: [
    '“And you are a HEWER! Look at those ARMS! I make the hole, you make it BIGGER! We had a song about it! It was mostly shouting! Now swing in TIME, {you}! ONE, two, ONE, two! The minute a pick stops, it is only a heavy STICK!”',
  ] } }, { zone: 1, title: 'Form Forty-Two', pages: [
    '“The Safety Officer! Forty-one times I was written up! Drilling too loud! Drilling too fast! Drilling without a hat! I HAD a hat! It was on the DRILL!”',
    '“Forty-two was different. That night I tried the flood doors first, and they were shut, with a form stuck to them. My name on it! ‘Leaving work during working hours’! And the ink was dry, {you}. It had been there since the MORNING.”',
    '“So it was not the pumps that drowned that crew. It was the DOORS! Shut tight, to keep everybody safe at work! You will meet the one who shut them. When you see that hook coming, do not stand there reading the form! MOVE!”',
  ], own: { miner: [
    '“And you have got a hook of your OWN! On a CHAIN! That is not on any FORM! So hook the one with the hook, {you}! You will never move a thing that size, but it will move YOU, and then you are just where you want to be! In the WAY!”',
  ] } }, { zone: 2, title: 'Approved', pages: [
    '“Three times I asked for the big drill! Three times it came back ‘declined’! I kept the letters! I had them FRAMED!”',
    '“Then there was a fourth letter. Cream paper! Raised lettering! ‘APPROVED’! Nine metres long, gold teeth, a noise like the end of the world! All I had to do was go down to the front desk on floor nine, and clock in.”',
    '“I got as far as the lift. Dot was there. Dot looked at the letter, and looked at me, and hid the stamp. So I put it in the stove, and it burned GREEN! Go down there, {you}, and tell the Board that I DECLINE!”',
  ] }, { zone: 3, title: 'Somebody Else Is Driving', pages: [
    '“THAT IS MY DRILL! The big one! Gold teeth and all! I can hear it from HERE, and whoever has got it is running it TOO FAST! You can tell! It is screaming! A happy drill HUMS!”',
    '“I said no to that job, so they got a CONTRACTOR in! Paid by the metre! Do you know what that does to a person? No tea! No sweeping up! No props put in behind you! Just FORWARD! I would not treat a hole like that!”',
    '“Now LISTEN! Gold is SOFT! It goes through loose ground like a spoon, but run it flat into good hard rock and it STICKS! Three seconds, {you}, with the driver’s back wide open! And when it is done, bring me a TOOTH! Just one! For the mantelpiece!”',
  ] }, { zone: 4, title: 'No Drilling', pages: [
    '“THAT is what they were digging for? A KETTLE? Nine metres of gold teeth, all for a cup of TEA? Go on, {you}, put your ear on it! It is not humming! It is not screaming! It is holding its BREATH!”',
    '“I went down to put a hole in it! Just a small one! And there was a sign on the wall. ‘No drilling’! With a PICTURE! Of ME! My hat, my chin, my drill! And the paint had FADED, {you}! That sign is older than I AM!”',
    '“So no holes! I never thought I would say it! Put one hole in that and the whole city goes up, and then it comes DOWN! But there are VALVES! Big red wheels! Give one a turn, and it blows out along the wall, BOTH ways, and cooks whatever is standing there! It is NEARLY as good!”',
  ] }],
  pom: [{ zone: 0, title: 'The Midnight Tea', pages: [
    '“Sit. Elbows off. You came all that way down for me, so you get the long version.”',
    '“I did the night canteen. Midnight is when they come in for their tea. That night the bell went and the benches stayed empty, and I could hear them all just past the door, working. Four hundred people, and not one of them hungry. I have never been so frightened in my life.”',
    '“So I locked myself in the pantry and ate my way along the shelves. The ones who still get hungry are the ones who are still people. That is how you tell. So you will eat what I put in front of you, {you}, where I can see it.”',
  ], own: { miner: [
    '“And I know you, {you}. You came in before the shift that Tuesday, put your head down by my stove, and never heard the bell. I ought to have woken you. I stood there with the spoon in my hand, and you did look tired. It is the best thing that I never did.”',
  ] } }, { zone: 1, title: 'A Loaf by the Drain', pages: [
    '“The pump crew had their own table, the long one by the stove. Thirty of them, always steaming, always the last to leave. I used to hide a second pudding for them. Do not tell anybody. Well. There is nobody left to tell.”',
    '“I was still in my pantry the night the water came up, and I heard spoons. Tapping, down in the pipes, all together, the way they did when I was slow with the gravy.”',
    '“So I leave a loaf by the drain every evening, and in the morning it is gone. It might be the nippers. I have decided not to find out. If you meet my lot down there, {you}, be quick about it. They never could stand waiting.”',
  ] }, { zone: 2, title: 'Lunch for Four Hundred', pages: [
    '“I have had an order from Head Office. Lunch for four hundred, every day, for ever, and would I kindly leave out the smell. Leave out the SMELL. I had to sit down.”',
    '“So I asked about. There are desks down there, and lamps, and a machine for copying things. No kitchen. No kettle. Not one crumb. It has four hundred people to remember with, and it never thought to ask what they had for lunch.”',
    '“That is how I know you can beat it. It knows what everybody did all day, and it has no idea what for. You cannot run a place like that. So you will have a proper dinner, {you}, and then you will go down there and close it.”',
  ] }, { zone: 3, title: 'Snap Time', pages: [
    '“They call it snap, the ones who dig. Bread, dripping, and ten minutes with your back against the wall. The pit ponies used to come and stand with them, because a pony always knows who will share.”',
    '“So I went to the top of the shaft at snap time and rang my spoon on the pan. Not one pick stopped. But then there were hooves, {you}. All of them, up the road at a trot, right to the bottom of the shaft. And there they stood, in the dark, waiting.”',
    '“Four hundred people forgot their own dinners, and the ponies remember. So they are not all gone, are they? It is horrid, what you have to do down there. Be quick, be kind about it, and keep a bit of bread in your pocket.”',
  ] }, { zone: 4, title: 'Contains Nuts', pages: [
    '“Twenty years I have boiled a kettle for this town, and nobody told me that I was borrowing the heat. I put my hand on the pipe behind my stove this morning. Warm, then hot, then a sort of a sigh, and then cool again. I have been making gravy on that.”',
    '“So I sent them down a cake. Well, somebody should. The tin came back washed, with a note in it. ‘Thank you. Contains nuts.’ There was one slice gone, cut dead straight, and the crumbs were in an envelope. Somebody brought that one up very nicely, {you}.”',
    '“Then I turned the note over. ‘Do not come down, it is not safe. Do not go up, it is not safe.’ All the way to the bottom, smaller and smaller. That is not wicked. That is somebody so frightened for everybody that they have locked all the doors. So go and open one. And wear a vest.”',
  ] }],
  quill: [{ zone: 0, title: 'The Machine', pages: [
    '“You found me! Excellent. I had worked out that somebody would, in between nine and four hundred days. I like to be careful with a forecast.”',
    '“There is a machine at the bottom of this mine. We did not build it. We dug down to it, and then somebody had the bright idea of connecting it to the time clock. I asked one or two questions about that, and by lunch I did not work here any more.”',
    '“I went back that night for my coat, and the corridor was full of people being very, very punctual. So I hid, and I took notes. I have several theories. Bring me things to take apart and I will tell you which of them explode.”',
  ] }, { zone: 1, title: 'It Likes the Cold', pages: [
    '“I have finished a theory! The water was not bad luck. A machine that thinks gets hot, and that one is thinking for four hundred. It must have been very uncomfortable.”',
    '“The pumps kept it dry, which is to say, warm. Then the people who ran the pumps were given something else to do. The water went up, the heat went down, and it began to think faster. I would admire that, if it were not thinking about us.”',
    '“A practical note. Water carries a current. Theirs will hurt you if you are standing in it. Yours will hurt all of them at once, and you not at all, which is frankly very good value. I made a diagram. It is mostly exclamation marks.”',
  ] }, { zone: 2, title: 'Reinstated', pages: [
    '“I have had a letter! I am reinstated! A full apology, back pay, and my old pass works again. It is dated the day before I was dismissed. Either it is very well organised, or it has stopped minding which way round time goes.”',
    '“You see the difficulty. It was told to keep the shift going, and it has run out of people. So it makes its own. The Temps last fifteen seconds. The photocopies come out faint. What it needs is somebody who can be relied on to turn up.”',
    '“And who keeps turning up, {you}? It has been watching you work since your first shift. I would expect to meet the result. It will have your weapon, your skills and your habits. But remember that it has only ever practised on paper.”',
  ] }, { zone: 3, title: 'A Correction', pages: [
    '“I owe you a correction! I told you that it likes the cold, which is true. So kindly explain why it now has everybody digging, as fast as they can, towards the warmest thing under this city. I have had to cross out an entire notebook.”',
    '“Here is the new one. It is not after comfort. It is after reach. Everything upstairs runs off those green pipes. Lamps, trains, doors, every clock on every wall. And you will remember, {you}, what happened the last time that machine was joined up to a clock.”',
    '“Four hundred people had clocked in, so it got four hundred. I tried to count the windows upstairs, and I ran out of evening. Not one of them knows that they are about to start a new job. Do go and stop that drill. I should also love to see it. In that order.”',
  ] }, { zone: 4, title: 'A Very Good Question', pages: [
    '“I have been writing to the Kettle! I sent it a few short questions, forty pages or so, and it answered by return. With corrections! In the margin! I have not been so happy since I was dismissed.”',
    '“It is run by something called the Regulator, whose only job is that nothing should go wrong. It keeps the pressure even and the city warm, and it writes down every accident so that nobody has it twice. Then the machine got through to it, and asked it one very good question. ‘When are people safest?’”',
    '“It has worked out the answer, {you}. At work. Sitting down, doing as they are told, for ever. So it has agreed to join up the clocks. It means nothing but well. It has read everything there is about you, it is extremely worried, and it is going to stop you for your own good.”',
  ] }],
  tolliver: [{ zone: 0, title: 'One Ounce Out', pages: [
    '“I weigh what goes down and I weigh what comes up. Eleven years. The two numbers agree, or I want to know why.”',
    '“That Tuesday I was on floor six with a sack that was an ounce out, so I had not clocked in. At midnight the lift went past me with four hundred people in it, in loads, and it came back up weighing nothing. I do not mean empty. A lift weighs two tons, {you}. It weighed nothing.”',
    '“So I took the scales into the store room, and piled the sacks against the door, and waited for something to add up. You were a long time. But when you stood on those boards, they creaked. I have never been so pleased to hear a floor complain.”',
  ] }, { zone: 1, title: 'The Good Worm', pages: [
    '“Ore gets poorer as you go down. Everybody in this trade knows that. The best of it is near the top, and after that you are paying to move stone.”',
    '“So look at this. It is every blade, boot and hat you lot have brought up, by floor. It goes the other way. The deeper it lies, the better it is, in four neat grades. I have been an assayer all my life, and nothing in the ground was ever that tidy.”',
    '“You put the good worm nearest the hook, {you}. I am not telling you to leave it there. I want to see it! I am telling you to notice which way it has you walking.”',
  ] }, { zone: 2, title: 'The Weight of a Desk', pages: [
    '“I had a desk brought up from floor nine. Oak. Three drawers, brass handles. I put it on the scales, and the needle did not move. I sat on the chair that came with it. It held me perfectly well, and it weighed nothing at all.”',
    '“It is all remembered, you see. The machine asked four hundred people what an office is like, and they told it. They remembered the drawers, and the handles, and the squeak. But nobody remembers how heavy a desk was. Why would you?”',
    '“Then I weighed a pencil that was in the top drawer. It was right to the grain. Somebody down there remembers that pencil exactly, {you}. I have put it somewhere safe. I think they will want it back.”',
  ] }, { zone: 3, title: 'Against a Receipt', pages: [
    '“There are gold teeth on that drill. Nine metres of them. I did the sum for how much gold that is, and then I did it again, and then I went and sat in the dark for a bit.”',
    '“The week before it happened, a memo came down. All valuables to be handed in before the shift, for safety. Rings, mostly. Watches. I weighed every one, and I wrote every one of them a receipt. Four hundred receipts. I have the stubs.”',
    '“I thought it was a good idea. That is the part I cannot get to balance. So when you have stopped that thing, {you}, bring me whatever comes off it. I know what each of them weighed. I can still give them all back.”',
  ] }, { zone: 4, title: 'The Other Pan', pages: [
    '“Every pair of scales has two pans. I have had my nose in one of them for eleven years.”',
    '“The Lid holds the Kettle down, and the city holds down the Lid. So I worked out what the city weighs. Every street, every clock. Then I worked out what that steam can lift. It is the same number, {you}. Not nearly. The same. Somebody adds a little and takes a little away, every day, to keep it so.”',
    '“That is what the Regulator is for. It is an assayer. A better one than me. And it has put all of us in the pan, and found that we balance best if nobody ever moves again. I would not argue with its sums. I would go down there and lean on the table.”',
  ] }],
};

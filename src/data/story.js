// What the people in town tell you the first time you speak to them, a page at a time. Any of it can be heard again from the Story button in their panel.
// Each person has a list of chapters, told in order. zone is how deep you have to have got: 0 the mine, 1 the Waterworks, 2 Head Office, 3 below that.
// So to give somebody more to say once the Waterworks is open, add { zone: 1, title, pages } to the end of their list. The rest follows by itself.
//   People can be met in any order, so each chapter has to make sense on its own. {you} is the character's name.
// The short lines they say after that are in talk.js, and the two have to agree. What is true so far: one Tuesday, four hundred people clocked in for the night
// shift, and at midnight all of them went down and stayed at work. Everyone in town is somebody who never clocked in. The chips and the machine were there first.
export const STORY = {
  clerk: [{ zone: 0, title: 'The Night Shift', pages: [
    '“Name? {you}. Good, you are on the list. It is a short list. One Tuesday the night shift went down, four hundred strong, and I stamped every card myself.”',
    '“At midnight the lift came back up. Empty, doors open, lights on, as if it was waiting for somebody. It still does that. It is very punctual.”',
    '“The mine never closed, you see. Nobody told it to. So I open a shift, you go down and find out who is still on it, and you come back and tell me. That is the job. Mind the step.”',
  ] }],
  quartermaster: [{ zone: 0, title: 'The Quiet', pages: [
    '“You want to know what happened? I was counting boots. You live next to a mine long enough and you stop hearing it. Then at midnight it stopped, and I have never heard anything so loud.”',
    '“Around four in the morning the first of them came walking up the slope. Miners. I had sold them the helmets they were wearing. They did not want to hurt me. They wanted me to come to work.”',
    '“So we shut the gates and I opened the armoury. Everything with a trigger went out that night. What you bring back, I sell to the next one down. At the moment, {you}, the next one down is you.”',
  ] }],
  medic: [{ zone: 0, title: 'What Is Wrong With Them', pages: [
    '“Everybody asks me if it is catching. I have had one of them on this table, so I can tell you all I know. It will not take long.”',
    '“Not sick. Not dead. A steady pulse, and no idea that I was there. The hands never stopped moving. Digging at the air, all night long, in time with the ones down the hill.”',
    '“I could not wake a single one, and whatever has crawled out of the rock since then seems happy to work beside them. So I mend the people I can. Go down, come back, and try to arrive with most of it attached.”',
  ] }],
  archivist: [{ zone: 0, title: 'What They Were Digging For', pages: [
    '“They will have told you this is an ore mine. It says so on the gate. The ore paid for the gate.”',
    '“Then the drills reached the deep seam, and chips began to come up in the gravel. Small, warm, and marked. Nobody made them. Put one in a socket, and your rifle remembers something it was never taught.”',
    '“Put the right ones in the right order and you have a phrase. We call that a Protocol, because ‘it listens’ upset people. I keep the list of phrases that are safe. There was a second list. Somebody borrowed it, the week before that Tuesday.”',
  ] }],
  broker: [{ zone: 0, title: 'Nobody Is Coming', pages: [
    '“You are wondering about the supply ship. Everybody does, once. It came. It hovered. The captain looked down at the lights in the mine, the lights all turned to look back, and that was the last of the supply ship.”',
    '“So what we have is what we have. Except for the crates. Every morning there are a few more beside the lift. Sealed, stamped, addressed to nobody. I do not ask. I do charge.”',
    '“You think I am making money out of a tragedy? My friend, somebody has to. The day this town runs out of things to want, it will start wanting to go to work.”',
  ] }],
  promoter: [{ zone: 0, title: 'Fight Night', pages: [
    '“Before all this, Friday was FIGHT NIGHT! Day shift against night shift, in the old ore pit! I had posters! I had a bell! I had somebody who only did popcorn!”',
    '“Then one week there was no night shift. I rang the bell anyway, out of habit. And from the bottom of the shaft, something rang one BACK.”',
    '“So now you lot fight each other! It keeps you sharp, nobody stays hurt, and it lets them know down there that some of us are still up here making NOISE!”',
  ] }],
  wick: [{ zone: 0, title: 'The Smallest Room on the Map', pages: [
    '“Thank you for the door. It was a wall when I went in. I built it myself, so I can hardly complain.”',
    '“I was not on the rota that night. I had only gone down to measure something. Then I heard four hundred pairs of boots stop, turn round, and start walking. Not up. Down. So I found the smallest space on my map, climbed in, and bricked it up.”',
    '“There were four of us who knew about rooms like that. If you hear knocking, it is one of us. If you hear it stop, please hurry.”',
  ] }],
  brannigan: [{ zone: 0, title: 'Going the Other Way', pages: [
    '“THERE is the one who broke my wall! Good swing! Bit low!”',
    '“I was late that night, so I was still walking in when the whole shift came past, heading deeper. I said evening! Four hundred people, and not ONE of them said evening back. You know something is wrong when miners go quiet.”',
    '“So I drilled myself a room and shut it behind me. Then I knocked. I am a driller, {you}, I can knock for a VERY long time. Do you know what kept me sane in there? Holes! Bring me something and I will show you!”',
  ] }],
  pom: [{ zone: 0, title: 'The Midnight Tea', pages: [
    '“Sit. Elbows off. You came all that way down for me, so you get the long version.”',
    '“I did the night canteen. Midnight is when they come in for their tea. That night the bell went and the benches stayed empty, and I could hear them all just past the door, working. Four hundred people, and not one of them hungry. I have never been so frightened in my life.”',
    '“So I locked myself in the pantry and ate my way along the shelves. The ones who still get hungry are the ones who are still people. That is how you tell. So you will eat what I put in front of you, {you}, where I can see it.”',
  ] }],
  quill: [{ zone: 0, title: 'The Machine', pages: [
    '“You found me! Excellent. I had worked out that somebody would, in between nine and four hundred days. I like to be careful with a forecast.”',
    '“There is a machine at the bottom of this mine. We did not build it. We dug down to it, and then somebody had the bright idea of connecting it to the time clock. I asked one or two questions about that, and by lunch I did not work here any more.”',
    '“I went back that night for my coat, and the corridor was full of people being very, very punctual. So I hid, and I took notes. I have several theories. Bring me things to take apart and I will tell you which of them explode.”',
  ] }],
};

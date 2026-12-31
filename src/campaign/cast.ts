// The characters: who they are, what is said of them as the story goes on, what they wear, and what they teach the player as friends.
import type { CharacterId } from './state.ts';
import type { Character, Tricks } from './types.ts';

/** What a character wears whose own colour the player has taken. */
const SPARE_COLOR = 7;

// color: whoever's colour the player has taken wears SPARE_COLOR. trait: a rule of their own. temper: how they play when a mission is `real`, one of TEMPERS in
// ai.ts each, so whoever has played the campaign knows six of the seven kinds of rival of an ordinary war. lore: what people say about them, from the
// start or once a mission is won, and where they stand. Everyone knew each other before you came:
//   The Duchess is lovely to everyone, and means it. She invited everybody, every week, for six years, and nobody came. The Magpie, her
//   maid, took the invitations to the post, and kept the stamps, because they were shiny. The Postmaster sent them all back. So she drops
//   crates, which do bring people out, and has made up her mind to have the whole valley: then nobody can stay away.
//   The Magpie had your house before you, and the chair at tea, and the guard, until the Duchess wanted the house back. They each wear
//   one of the same pair of earrings, and the Magpie has the medal the Duchess once pinned on the Major.
//   The Mason built her palace and was never paid. She had them wall the orchard in two as well, and the Beekeeper, their twin (same nose),
//   has not spoken to them since. The Major has led her army for thirty years, for a pension that is always coming.
// Her favours all clear the way for that army, and that is what brings each of them into the story: the Mason's tower would have seen it (`hill`), it needs
// the Mason's bridge (`stones`), the Beekeeper has heard its boots (`honey`), the Postmaster knows her wax (`parcels`), and the Major leads it (`bridge`).
// The Beekeeper cannot warn the Mason, as they do not speak, until the fair (`king`): too late, as you take the bridge for her.
export const CAST: Record<CharacterId, Character> = {
  duchess: {
    name: 'The Duchess',
    short: 'Duchess',
    color: 5,
    trait: { mends: true },
    temper: 'engineer',
    lore: [
      ['', 'friend', 'Lent you a house, and left a cake. Asks for very little, so far.'],
      ['tea', 'friend', 'Keeps a chair for you. Says the invitations all went out.'],
      ['hill', 'friend', 'Owes the Mason for one palace. Changes the subject beautifully.'],
      ['king', 'friend', 'Was last to leave her own fair. You helped her tidy up.'],
      ['bridge', 'foe', 'Smiled the whole time. Wants the whole valley under her roof.'],
      ['mail', 'foe', 'Wrote to everybody, every week, for six years. Thinks nobody answered.'],
      ['masterpiece', 'neighbour', 'Rents a room above the bakery. Complains about the walls.'],
      ['friday', 'friend', 'Has visitors. Complains about the crumbs.'],
    ],
  },
  magpie: {
    name: 'The Magpie',
    short: 'Magpie',
    color: 4,
    trait: { quick: true },
    temper: 'raider',
    lore: [
      ['', 'foe', 'Steals anything that shines. That is not her earring.'],
      ['posts', 'foe', "Was the Duchess's maid. Had your house before you did."],
      ['tea', 'foe', 'Had your chair, too. Left the party with the teapot.'],
      ['parcels', 'foe', 'Says it goes: the chair, the guard, the door.'],
      ['bridge', 'foe', 'Was right about the guard.'],
      ['siege', 'friend', 'Was put out of the same house as you. Went back for it.'],
      ['mail', 'friend', 'Used to take the palace letters to the post. Went very quiet.'],
      ['medal', 'friend', 'Gave the medal back. Kept the ribbon.'],
      ['masterpiece', 'friend', 'Returned the stamps, and every spoon but one.'],
    ],
  },
  mason: {
    name: 'The Mason',
    short: 'Mason',
    color: 6,
    trait: { mends: true },
    temper: 'warden',
    lore: [
      ['', 'foe', "Built the Duchess's palace. Has never once been late, or paid."],
      ['stones', 'neighbour', 'Was promised the money for one more bridge. Shook your hand. It still hurts.'],
      ['honey', 'neighbour', 'Has a twin over the wall. Built the wall.'],
      ['king', 'neighbour', 'Has heard who the bridge is for. Went to fetch a hammer.'],
      ['bridge', 'foe', 'Tried to pull it down in time. You were in the way.'],
      ['tower', 'friend', 'Forgave you for the hill. Is still scraping off the jam.'],
      ['orchard', 'friend', 'Speaks to their twin again. Mostly about walls.'],
      ['hammer', 'friend', 'Was locked in for a week. Fixed the draught.'],
      ['masterpiece', 'friend', 'Is making a table. It seats five.'],
      ['friday', 'friend', 'Made the table longer. It seats seven.'],
    ],
  },
  bees: {
    name: 'The Beekeeper',
    short: 'Bees',
    color: 2,
    trait: { pace: 1.5 },
    temper: 'builder',
    lore: [
      ['', 'foe', "The Mason's twin. The bees hear everything, and tell them."],
      ['honey', 'neighbour', 'Heard boots behind the palace. Cannot tell the Mason: they do not speak.'],
      ['king', 'neighbour', 'Told the Mason about the boots. First words in years.'],
      ['orchard', 'friend', 'Has the Mason over on Sundays. Hides the good chairs.'],
      ['masterpiece', 'friend', "Put a hive on the Mason's roof. It was a present."],
    ],
  },
  post: {
    name: 'The Postmaster',
    short: 'Post',
    color: 1,
    trait: { hauls: true },
    temper: 'looter',
    lore: [
      ['', 'neighbour', "Sends the Duchess's letters back every week. No stamp, no post."],
      ['parcels', 'neighbour', 'Knows whose wax that is. Reads only the outside.'],
      ['siege', 'neighbour', 'Brought your eviction. Was sorry. It did have a stamp.'],
      ['mail', 'friend', 'Sent back six years of invitations. Never asked where the stamps went.'],
      ['masterpiece', 'friend', 'Has bought one stamp. It took a while to choose.'],
      ['friday', 'friend', 'Wrote back to the Duchess. Said yes.'],
    ],
  },
  major: {
    name: 'The Major',
    short: 'Major',
    color: 3,
    trait: {},
    temper: 'warlord',
    lore: [
      ['', 'friend', 'Thirty years in her army. Has lost one medal and every map.'],
      ['bridge', 'foe', 'Is evicting you. Keeps getting the wrong house.'],
      ['parade', 'foe', 'Was sacked by the Duchess. By letter.'],
      ['medal', 'friend', 'Found the medal. Lost the map again.'],
      ['masterpiece', 'friend', 'Leads a parade every Tuesday. It goes round and round.'],
    ],
  },
};

/** The colour a character wears, `mine` being the player's. */
export const hue = (who: CharacterId, mine: number): number =>
  CAST[who].color === mine ? SPARE_COLOR : CAST[who].color;

/** What friends teach you, by the mission that wins them over. You can do it from the next mission on. */
export const GIFTS: Record<string, Tricks> = {
  siege: { quick: true },
  tower: { mends: true },
  orchard: { pace: 1.15 },
  mail: { hauls: true },
  medal: { drill: true },
};

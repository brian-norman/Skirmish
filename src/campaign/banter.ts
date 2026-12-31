// What the characters say to each other when two of them meet on a map.
import type { Exchange } from './types.ts';

/**
 * What any two of them say to each other when they meet on a map: one exchange a mission, drawn by chance, so another go may bring another.
 * The names are in alphabetical order. Rare pairs are the fun of it.
 */
export const BANTER: Record<string, Exchange[]> = {
  'bees+duchess': [
    [
      ['duchess', 'Your honey is far too dear.'],
      ['bees', 'The bees set the price.'],
    ],
    [
      ['bees', 'The bees dislike your perfume.'],
      ['duchess', 'It is your honey, dear.', 'glad'],
    ],
    [
      ['duchess', 'You used to bring me honey cake.'],
      ['bees', 'You used to ask.'],
    ],
  ],
  'bees+magpie': [
    [
      ['magpie', 'Why are they staring at me?'],
      ['bees', 'They like shiny things too.', 'glad'],
    ],
    [
      ['bees', 'The bees know what you took.'],
      ['magpie', 'Which time?', 'glad'],
    ],
    [
      ['bees', 'The bees liked you in that house.'],
      ['magpie', 'They were my only visitors.'],
    ],
  ],
  'bees+major': [
    [
      ['major', 'How many troops, Beekeeper?'],
      ['bees', 'Forty thousand.'],
    ],
    [
      ['bees', 'One is on your hat.'],
      ['major', 'Then give it a rank!', 'glad'],
    ],
    [
      ['bees', 'Your boots woke the bees.'],
      ['major', 'Those were secret boots!', 'cross'],
    ],
  ],
  'bees+mason': [
    [
      ['bees', 'You look thin.'],
      ['mason', 'I am four bricks wide.'],
    ],
    [
      ['mason', 'Your fence leans.'],
      ['bees', 'So do you.', 'glad'],
    ],
    [
      ['bees', 'Mother would have liked this.'],
      ['mason', 'She would have moved it left.', 'glad'],
    ],
  ],
  'bees+post': [
    [
      ['post', 'One parcel. It is humming.'],
      ['bees', 'That is my cousin.', 'glad'],
    ],
    [
      ['bees', 'The bees read your letters.'],
      ['post', 'Only the outside, I hope.', 'cross'],
    ],
    [
      ['bees', 'Anything from my twin?'],
      ['post', 'They asked me the same.', 'glad'],
    ],
  ],
  'duchess+magpie': [
    [
      ['duchess', 'You have my earring.', 'cross'],
      ['magpie', 'You have the other one.', 'glad'],
    ],
    [
      ['magpie', 'Your silver wants polishing.'],
      ['duchess', 'You took the polish.', 'cross'],
    ],
    [
      ['magpie', 'Who dusts now?', 'glad'],
      ['duchess', 'Nobody does it like you, dear.'],
    ],
  ],
  'duchess+major': [
    [
      ['duchess', 'Not that way, Major.', 'cross'],
      ['major', 'Quite right! Which way?'],
    ],
    [
      ['major', 'About my pension…'],
      ['duchess', 'After the war, dear.', 'glad'],
    ],
    [
      ['major', 'Thirty years in your service!', 'glad'],
      ['duchess', 'Is it? You never said, dear.', 'glad'],
    ],
  ],
  'duchess+mason': [
    [
      ['mason', 'About my bill.'],
      ['duchess', 'What bill, dear?', 'glad'],
    ],
    [
      ['duchess', 'Your stairs creak.', 'cross'],
      ['mason', 'They are waiting to be paid.'],
    ],
    [
      ['duchess', 'It is a beautiful palace, you know.', 'glad'],
      ['mason', 'I know. I was there.'],
    ],
  ],
  'duchess+post': [
    [
      ['duchess', 'Any replies today?'],
      ['post', 'None, Your Grace.'],
    ],
    [
      ['post', 'You still owe me postage.'],
      ['duchess', "Put it with the Mason's bill.", 'glad'],
    ],
    [
      ['duchess', 'Did nobody open even one?'],
      ['post', 'They never got that far.'],
    ],
  ],
  'magpie+major': [
    [
      ['major', 'Have we met?'],
      ['magpie', 'Often. Nice watch.', 'glad'],
    ],
    [
      ['magpie', 'What time is it, Major?', 'glad'],
      ['major', 'I had a watch this morning!', 'cross'],
    ],
    [
      ['major', 'You used to bring my tea!', 'glad'],
      ['magpie', 'You used to have a medal.', 'glad'],
    ],
  ],
  'magpie+mason': [
    [
      ['mason', 'That is my trowel.', 'cross'],
      ['magpie', 'It looked lonely.', 'glad'],
    ],
    [
      ['magpie', 'Nice wall. Any windows?'],
      ['mason', 'Not for you.'],
    ],
    [
      ['mason', 'You left by my best window.'],
      ['magpie', 'Lovely window. Very wide.', 'glad'],
    ],
  ],
  'magpie+post': [
    [
      ['post', 'Somebody has been peeling off stamps.', 'cross'],
      ['magpie', 'How awful. The gold ones?'],
    ],
    [
      ['magpie', 'Anything valuable in that bag?', 'glad'],
      ['post', 'Words.'],
    ],
    [
      ['post', 'You used to bring the palace letters.'],
      ['magpie', 'Did I? Long time ago.'],
    ],
  ],
  'major+mason': [
    [
      ['major', 'Splendid wall!', 'glad'],
      ['mason', 'That is a door.'],
    ],
    [
      ['mason', 'You are standing in wet cement.'],
      ['major', 'So that is why we hold!', 'glad'],
    ],
    [
      ['major', 'You built my barracks!', 'glad'],
      ['mason', 'You marched out through the wall.'],
    ],
  ],
  'major+post': [
    [
      ['major', 'A letter for me? Splendid!', 'glad'],
      ['post', 'It is a bill.'],
    ],
    [
      ['post', 'This address is wrong, Major.'],
      ['major', 'I live there on Thursdays!'],
    ],
    [
      ['post', 'Same pension letter as last year.'],
      ['major', 'Any day now, then!', 'glad'],
    ],
  ],
  'mason+post': [
    [
      ['post', 'Your letter box is bricked up.'],
      ['mason', 'I know.'],
    ],
    [
      ['mason', 'From the Duchess? Is it a cheque?'],
      ['post', 'It is a calendar.'],
    ],
    [
      ['mason', 'I wrote to my twin once.'],
      ['post', 'You sent a brick. It arrived.'],
    ],
  ],
};

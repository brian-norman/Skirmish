// Is the computer cleverer than it was? Some seats at a table are played by ai.ts as it is now and the others by another version, under today's rules.
//   node tools/lab/brains.ts [players, 2,4] [--vs origin/main or now or an ai.ts] [--level hard] [--maps 60] [--set hard.pincer=false,hard.want.castle=1]
// Half the seats are new (one seat with an odd number of players), and every map is played again with the seats swapped, so two equal versions tie exactly.
// --set changes LEVELS on the new side only, and with --vs now that is all there is between them: what is this habit worth?
// Wins are shown against an even share, 1.00×. tune.ts uses this to look for better numbers by itself.
import { compareMaps, judge, otherVersion } from './brains/comparing.ts';
import { listOf, takeOption } from './options.ts';

/** Better, worse, or too few wars to tell. */
function verdict(least: number, most: number) {
  if (least > 1) return 'BETTER';
  return most < 1 ? 'WORSE' : 'same?';
}

/** Compares as the command line asks, and prints it. */
async function main() {
  const args = process.argv.slice(2);
  const ref = takeOption(args, 'vs', 'origin/main');
  const level = takeOption(args, 'level', 'normal');
  const maps = +takeOption(args, 'maps', '60');
  const newSettings = listOf(takeOption(args, 'set', ''));
  const old = otherVersion(ref);
  console.log(`now${newSettings.length ? ` with ${newSettings.join(', ')}` : ''} against ${ref}, ${level}`);
  for (const players of (args[0] || '2,4').split(',').map(Number)) {
    const results = await compareMaps(
      { players, level, newSettings, oldFolder: old.folder },
      { from: 0, to: maps },
    );
    const { share, margin, minutes } = judge(results);
    const [least, most] = [share - margin, share + margin];
    console.log(
      `  ${players} players, ${2 * maps} wars: the new one wins ${share.toFixed(2)}× an even share (could be ${least.toFixed(2)}–${most.toFixed(2)}) ${verdict(least, most)}   typical war ${minutes.toFixed(1)} min`,
    );
  }
  old.drop();
}

await main().catch((error: Error) => {
  console.error(error.message);
  process.exitCode = 1;
});

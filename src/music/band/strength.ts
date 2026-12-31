// How much of the army plays, and who plays the tune: a lone flute while it is quiet, brass once it is loud.
import type { Song } from '../../songs.ts';
import type { LeadName, Mood } from '../types.ts';

/** How strongly the band plays. All are shares. */
export interface Strength {
  /** The fighting, as far as the music goes by it: none while the game waits. */
  heat: number;
  /** How much of the army is playing. */
  force: number;
}

/** With more fighting than this the brass plays the tune. */
const BRASS_FROM = 0.45;
/** With less than this, the tune rests every third time round. */
const RESTLESS_FROM = 0.5;
/** With more of the army than this, by day, the second instrument of the piece may have its tune. */
const WARM_FROM = 0.3;

/** How strongly the band plays in this mood. The night is quieter, but not when there is fighting. */
export function strengthFor({ calm, heat, size, night = 0 }: Mood): Strength {
  if (calm) return { heat: 0, force: 0 };
  return { heat, force: Math.min(1, 0.2 + size * 0.45 + heat * 0.7) * (1 - 0.4 * night * (1 - heat)) };
}

/** Who plays the tune in this round of the piece (each is eight bars, and three make up a turn), or null while it rests. */
export function leadFor(
  { lead: [quiet, warm] }: Song,
  round: number,
  { heat, force }: Strength,
  mood: Mood,
): LeadName | null {
  const turn = round % 3;
  if (mood.calm || (turn === 2 && heat < RESTLESS_FROM)) return null;
  if (heat > BRASS_FROM) return 'brass';
  const isWarm = turn === 1 && (mood.night || 0) < 0.5 && force > WARM_FROM;
  return isWarm ? warm : quiet;
}

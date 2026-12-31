// The war as those see it who only look at it: the drawing, the sound and the page. Types only: nothing here runs.
import type { GameEvent, State } from './sim/types.ts';

type Plain = string | number | boolean | null | undefined;
/**
 * The same thing, but no field of it can be written to, nor of anything in it. Its lists still look as if they could be changed, because the
 * functions of sim.ts say they take ordinary lists, and must be able to take this.
 */
export type Seen<Whole> = Whole extends Plain
  ? Whole
  : Whole extends readonly unknown[]
    ? { [Place in keyof Whole]: Seen<Whole[Place]> }
    : { readonly [Field in keyof Whole]: Seen<Whole[Field]> };

/** What several kinds of event have in common, so that one may ask about it before looking at the kind. */
type Shared = 'x' | 'y' | 'o' | 'was' | 'by';
type Asked<Kind> = Kind extends GameEvent
  ? Kind & { [Name in Exclude<Shared, keyof Kind>]?: undefined }
  : never;
/** An event that can be asked where it was (`x`, `y`) and who had to do with it (`o`, `was`, `by`). Kinds that do not tell answer undefined. */
export type SeenEvent = Asked<GameEvent>;

/** A war to look at. Any `State` is one, and the functions of sim.ts that ask something about a war take it. */
export type SeenWar = Seen<Omit<State, 'ev'>> & { readonly ev: SeenEvent[] };

// Building the audio graph: making a part, and taking it away once it is silent.
import type { Parts, Settings } from './types.ts';

/**
 * Makes a part, sets it up and connects it to the next one. By name, so to the compiler it is anything at all until it is handed over: `Parts` says
 * what each `create…` makes, and `Settings` gives a number wherever the part has an AudioParam.
 */
export function addPart<Kind extends keyof Parts>(
  context: BaseAudioContext,
  kind: Kind,
  settings: Settings<Parts[Kind]>,
  to?: AudioNode,
): Parts[Kind] {
  const makers = context as unknown as Record<string, () => AudioNode & Record<string, unknown>>;
  const part = makers[`create${kind}`]();
  for (const name in settings) {
    const current = part[name];
    if (current instanceof AudioParam) current.value = settings[name] as number;
    else part[name] = settings[name];
  }
  if (to) part.connect(to);
  return part as unknown as Parts[Kind];
}

/** Takes these parts away once the sound that comes from `source` is over. */
export function freeAfter(source: AudioScheduledSourceNode, ...rest: AudioNode[]): void {
  source.onended = () => {
    for (const part of [source, ...rest]) part.disconnect();
  };
}

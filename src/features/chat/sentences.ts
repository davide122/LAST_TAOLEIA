/**
 * Cuts complete sentences off the front of a streaming reply so speech can
 * start before the reply is finished. Very short sentences ("Ok.", "Certo!")
 * are kept with the next one: a voice that starts and stops sounds broken.
 */
const MIN_CHARS = 28;
const BOUNDARY = /[.!?…:](?=\s)/g;

/** Returns the text ready to be spoken now, and how many characters it covers. */
export function takeSentences(pending: string): { ready: string; consumed: number } {
  let cut = -1;
  BOUNDARY.lastIndex = 0;
  for (let m = BOUNDARY.exec(pending); m; m = BOUNDARY.exec(pending)) {
    const end = m.index + 1;
    if (end >= MIN_CHARS) {
      cut = end;
      break;
    }
  }
  if (cut < 0) return { ready: "", consumed: 0 };
  return { ready: pending.slice(0, cut).trim(), consumed: cut };
}

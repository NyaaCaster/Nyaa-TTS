/**
 * Split a long TTS input into chunks the backend can synthesize quickly.
 *
 * Strategy:
 *   1. Break on strong separators first — sentence-ending punctuation
 *      (。！？!?) and blank lines.
 *   2. Greedily pack sentences into a chunk until it nears `target` chars,
 *      then flush.
 *   3. If a single "sentence" exceeds `max` (long run-on text without
 *      punctuation), fall back to splitting on weak separators (，、,) and
 *      finally to a hard length cut.
 *
 * Trim/filter empty pieces. Order is preserved so concatenating the synthesized
 * audio reproduces the original sequence.
 */

export type SplitOptions = {
  target?: number;
  max?: number;
  min?: number;
};

const STRONG_END = /[。！？!?]/;
const WEAK_BREAK = /(?<=[，、,；;:：])/;

export function splitForTts(input: string, opts: SplitOptions = {}): string[] {
  const target = opts.target ?? 150;
  const max = opts.max ?? 250;
  const min = opts.min ?? 60;

  const text = input.replace(/\r\n/g, '\n').trim();
  if (!text) return [];

  // 1. Coarse split on strong sentence enders + blank lines.
  const sentences: string[] = [];
  let cur = '';
  for (const ch of text) {
    cur += ch;
    if (STRONG_END.test(ch)) {
      sentences.push(cur);
      cur = '';
    } else if (cur.endsWith('\n\n')) {
      sentences.push(cur);
      cur = '';
    }
  }
  if (cur.trim()) sentences.push(cur);

  // 2. Greedy pack with overflow handling.
  const out: string[] = [];
  let buf = '';
  const flush = () => {
    const s = buf.trim();
    if (s) out.push(s);
    buf = '';
  };

  for (const s of sentences) {
    if (s.length > max) {
      // Sentence itself is too long — break by weak separators, then hard cut.
      flush();
      const parts = s.split(WEAK_BREAK);
      let inner = '';
      for (const p of parts) {
        if (p.length > max) {
          // Weak split also failed — hard cut at max length.
          if (inner) {
            out.push(inner.trim());
            inner = '';
          }
          for (let i = 0; i < p.length; i += max) {
            const slice = p.slice(i, i + max).trim();
            if (slice) out.push(slice);
          }
          continue;
        }
        if ((inner + p).length > target && inner.length >= min) {
          out.push(inner.trim());
          inner = '';
        }
        inner += p;
      }
      if (inner.trim()) out.push(inner.trim());
      continue;
    }

    if ((buf + s).length > target && buf.length >= min) {
      flush();
    }
    buf += s;
  }
  flush();

  return out.filter((s) => s.length > 0);
}

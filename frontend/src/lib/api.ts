export type Preset = {
  name: string;
  description: string | null;
  language: string | null;
  has_text: boolean;
};

export type SynthesizeArgs = {
  apiKey: string;
  text: string;
  language?: string;
} & (
  | { sampleAudio: File; sampleText?: string; preset?: never }
  | { preset: string; sampleText?: string; sampleAudio?: never }
);

export type SynthesizeProgress = { current: number; total: number };

export class ApiError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

async function parseError(res: Response): Promise<ApiError> {
  let detail = res.statusText || `HTTP ${res.status}`;
  try {
    const data = (await res.json()) as { detail?: string };
    if (data?.detail) detail = data.detail;
  } catch {
    // fall through
  }
  return new ApiError(res.status, detail);
}

export async function fetchPresets(apiKey: string, signal?: AbortSignal): Promise<Preset[]> {
  const res = await fetch('/api/v1/presets', {
    headers: { 'X-API-Key': apiKey },
    signal,
  });
  if (!res.ok) throw await parseError(res);
  const data = (await res.json()) as { presets: Preset[] };
  return data.presets;
}

export async function synthesize(
  args: SynthesizeArgs,
  signal?: AbortSignal,
): Promise<Blob> {
  const form = new FormData();
  form.set('text', args.text);
  if (args.language) form.set('language', args.language);
  if (args.sampleText) form.set('sample_text', args.sampleText);
  if ('sampleAudio' in args && args.sampleAudio) {
    form.set('sample_audio', args.sampleAudio, args.sampleAudio.name);
  } else if ('preset' in args && args.preset) {
    form.set('preset', args.preset);
  }

  const res = await fetch('/api/v1/tts', {
    method: 'POST',
    headers: { 'X-API-Key': args.apiKey },
    body: form,
    signal,
  });
  if (!res.ok) throw await parseError(res);
  return res.blob();
}

/**
 * Split the input text into chunks and synthesize each one serially, then
 * stitch the resulting WAVs back into a single blob. The backend can already
 * handle the full text, but a 0.6B model takes ~0.5s per output character, so
 * a 1000-char request can need 7-8 minutes wall-clock with no feedback.
 * Chunking gives the user per-segment progress and lets a single bad segment
 * be re-tried without re-running everything.
 *
 * For inputs short enough to fit in one chunk we just call `synthesize` —
 * no overhead, no header rewriting.
 */
export async function synthesizeChunked(
  args: SynthesizeArgs,
  onProgress?: (p: SynthesizeProgress) => void,
  signal?: AbortSignal,
): Promise<Blob> {
  const { splitForTts } = await import('./textSplitter');
  const { mergeWavs } = await import('./wavMerger');

  const segments = splitForTts(args.text);
  if (segments.length === 0) throw new Error('文本为空');
  onProgress?.({ current: 0, total: segments.length });

  if (segments.length === 1) {
    const blob = await synthesize(args, signal);
    onProgress?.({ current: 1, total: 1 });
    return blob;
  }

  const blobs: Blob[] = [];
  for (let i = 0; i < segments.length; i++) {
    const segArgs: SynthesizeArgs = { ...args, text: segments[i] } as SynthesizeArgs;
    const blob = await synthesize(segArgs, signal);
    blobs.push(blob);
    onProgress?.({ current: i + 1, total: segments.length });
  }
  return mergeWavs(blobs);
}

export async function checkHealth(signal?: AbortSignal): Promise<{ ok: boolean; modelLoaded: boolean }> {
  try {
    const res = await fetch('/api/v1/health', { signal });
    if (!res.ok) return { ok: false, modelLoaded: false };
    const data = (await res.json()) as { status: string; model_loaded: boolean };
    return { ok: data.status === 'ok', modelLoaded: data.model_loaded };
  } catch {
    return { ok: false, modelLoaded: false };
  }
}

/**
 * Stitch multiple PCM WAV blobs (same format) into one by parsing the RIFF
 * structure of each segment, concatenating their data chunks, and rewriting
 * the RIFF + data sizes.
 *
 * Backend produces all segments via the same soundfile.write(..., subtype="PCM_16")
 * pipeline so sample_rate / channels / bit depth are uniform — we still
 * verify and throw if a segment disagrees.
 */

type WavInfo = {
  fmtChunk: Uint8Array;
  pcm: Uint8Array;
  sampleRate: number;
  channels: number;
  bitsPerSample: number;
};

function ascii(view: DataView, offset: number, len: number): string {
  let s = '';
  for (let i = 0; i < len; i++) s += String.fromCharCode(view.getUint8(offset + i));
  return s;
}

function parseWav(buf: ArrayBuffer): WavInfo {
  const view = new DataView(buf);
  if (view.byteLength < 44) throw new Error('WAV too short');
  if (ascii(view, 0, 4) !== 'RIFF' || ascii(view, 8, 4) !== 'WAVE') {
    throw new Error('Not a RIFF/WAVE file');
  }

  let offset = 12;
  let fmtStart = -1;
  let fmtEnd = -1;
  let dataStart = -1;
  let dataSize = -1;

  while (offset + 8 <= view.byteLength) {
    const id = ascii(view, offset, 4);
    const size = view.getUint32(offset + 4, true);
    const padded = size + (size % 2);
    if (id === 'fmt ') {
      fmtStart = offset;
      fmtEnd = offset + 8 + padded;
    } else if (id === 'data') {
      dataStart = offset + 8;
      dataSize = size;
      break;
    }
    offset += 8 + padded;
  }

  if (fmtStart < 0 || dataStart < 0 || dataSize < 0) {
    throw new Error('WAV missing fmt or data chunk');
  }

  return {
    fmtChunk: new Uint8Array(buf, fmtStart, fmtEnd - fmtStart),
    pcm: new Uint8Array(buf, dataStart, dataSize),
    channels: view.getUint16(fmtStart + 10, true),
    sampleRate: view.getUint32(fmtStart + 12, true),
    bitsPerSample: view.getUint16(fmtStart + 22, true),
  };
}

export async function mergeWavs(blobs: Blob[]): Promise<Blob> {
  if (blobs.length === 0) throw new Error('No segments to merge');
  if (blobs.length === 1) return blobs[0];

  const infos = await Promise.all(
    blobs.map(async (b) => parseWav(await b.arrayBuffer())),
  );

  const ref = infos[0];
  for (const i of infos) {
    if (
      i.sampleRate !== ref.sampleRate ||
      i.channels !== ref.channels ||
      i.bitsPerSample !== ref.bitsPerSample
    ) {
      throw new Error(
        `Segment format mismatch (sr=${i.sampleRate}/${ref.sampleRate}, ` +
          `ch=${i.channels}/${ref.channels}, bps=${i.bitsPerSample}/${ref.bitsPerSample})`,
      );
    }
  }

  const totalPcm = infos.reduce((sum, i) => sum + i.pcm.byteLength, 0);
  const headerLen = 12 + ref.fmtChunk.byteLength + 8;
  const out = new Uint8Array(headerLen + totalPcm);
  const view = new DataView(out.buffer);
  const enc = new TextEncoder();

  out.set(enc.encode('RIFF'), 0);
  view.setUint32(4, out.byteLength - 8, true);
  out.set(enc.encode('WAVE'), 8);
  out.set(ref.fmtChunk, 12);

  const dataHeader = 12 + ref.fmtChunk.byteLength;
  out.set(enc.encode('data'), dataHeader);
  view.setUint32(dataHeader + 4, totalPcm, true);

  let cursor = headerLen;
  for (const i of infos) {
    out.set(i.pcm, cursor);
    cursor += i.pcm.byteLength;
  }

  return new Blob([out], { type: 'audio/wav' });
}

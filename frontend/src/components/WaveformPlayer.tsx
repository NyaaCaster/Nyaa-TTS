import { useEffect, useRef, useState } from 'react';
import WaveSurfer from 'wavesurfer.js';
import { Download, Pause, Play } from 'lucide-react';
import { downloadBlob, formatDuration } from '../lib/format';

type Props = {
  blob: Blob;
  filename?: string;
};

export function WaveformPlayer({ blob, filename = 'nyaa-tts.wav' }: Props) {
  const containerRef = useRef<HTMLDivElement>(null);
  const wavesurferRef = useRef<WaveSurfer | null>(null);
  const [duration, setDuration] = useState(0);
  const [current, setCurrent] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    if (!containerRef.current) return;
    const ws = WaveSurfer.create({
      container: containerRef.current,
      waveColor: 'rgba(148, 163, 184, 0.45)',
      progressColor: '#a78bfa',
      cursorColor: '#ec4899',
      cursorWidth: 2,
      barWidth: 2,
      barGap: 2,
      barRadius: 2,
      height: 72,
      normalize: true,
    });
    wavesurferRef.current = ws;

    const url = URL.createObjectURL(blob);
    void ws.load(url);

    ws.on('ready', () => {
      setReady(true);
      setDuration(ws.getDuration());
    });
    ws.on('audioprocess', (t) => setCurrent(t));
    ws.on('seeking', (t) => setCurrent(t));
    ws.on('play', () => setPlaying(true));
    ws.on('pause', () => setPlaying(false));
    ws.on('finish', () => {
      setPlaying(false);
      setCurrent(ws.getDuration());
    });

    return () => {
      ws.destroy();
      wavesurferRef.current = null;
      URL.revokeObjectURL(url);
    };
  }, [blob]);

  const toggle = () => {
    const ws = wavesurferRef.current;
    if (!ws || !ready) return;
    void ws.playPause();
  };

  return (
    <div className="rounded-2xl border border-slate-700/70 bg-slate-900/60 p-4 shadow-lg shadow-black/20">
      <div className="flex items-center gap-3">
        <button
          type="button"
          onClick={toggle}
          disabled={!ready}
          className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-violet-500 to-fuchsia-500 text-white shadow-md transition hover:brightness-110 disabled:opacity-50"
          aria-label={playing ? '暂停' : '播放'}
        >
          {playing ? <Pause className="h-5 w-5" /> : <Play className="h-5 w-5 translate-x-[1px]" />}
        </button>
        <div className="min-w-0 flex-1">
          <div ref={containerRef} className="w-full" />
          <div className="mt-2 flex items-center justify-between text-xs font-mono text-slate-400">
            <span>{formatDuration(current)}</span>
            <span>{formatDuration(duration)}</span>
          </div>
        </div>
        <button
          type="button"
          onClick={() => downloadBlob(blob, filename)}
          className="flex h-10 items-center gap-2 rounded-xl border border-slate-700/70 bg-slate-800/60 px-3 text-sm text-slate-200 transition hover:border-violet-500/60 hover:bg-slate-800"
          aria-label="下载"
        >
          <Download className="h-4 w-4" />
          下载
        </button>
      </div>
    </div>
  );
}

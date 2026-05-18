import { useEffect, useRef, useState } from 'react';
import { FileAudio, Pause, Play, Trash2, Upload } from 'lucide-react';
import { formatBytes, formatDuration } from '../lib/format';

type Props = {
  file: File | null;
  onChange: (file: File | null) => void;
};

export function SampleUploader({ file, onChange }: Props) {
  const inputRef = useRef<HTMLInputElement>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const [dragOver, setDragOver] = useState(false);
  const [duration, setDuration] = useState<number | null>(null);
  const [playing, setPlaying] = useState(false);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);

  useEffect(() => {
    if (!file) {
      setPreviewUrl(null);
      setDuration(null);
      return;
    }
    const url = URL.createObjectURL(file);
    setPreviewUrl(url);
    setPlaying(false);

    const probe = new Audio();
    probe.preload = 'metadata';
    probe.src = url;
    const onMeta = () => setDuration(Number.isFinite(probe.duration) ? probe.duration : null);
    probe.addEventListener('loadedmetadata', onMeta);

    return () => {
      probe.removeEventListener('loadedmetadata', onMeta);
      URL.revokeObjectURL(url);
    };
  }, [file]);

  const accept = (selected: File | null) => {
    if (!selected) return;
    if (!selected.type.startsWith('audio/') && !/\.(wav|mp3|m4a|flac|ogg)$/i.test(selected.name)) {
      alert('请选择音频文件 (wav / mp3 / m4a / flac / ogg)');
      return;
    }
    onChange(selected);
  };

  const togglePlay = () => {
    const el = audioRef.current;
    if (!el) return;
    if (el.paused) {
      el.play();
      setPlaying(true);
    } else {
      el.pause();
      setPlaying(false);
    }
  };

  return (
    <div className="flex flex-col gap-2">
      <span className="flex items-center gap-2 text-sm font-medium text-slate-200">
        <FileAudio className="h-4 w-4 text-violet-400" />
        样本音频
      </span>

      {!file ? (
        <button
          type="button"
          onClick={() => inputRef.current?.click()}
          onDragOver={(e) => {
            e.preventDefault();
            setDragOver(true);
          }}
          onDragLeave={() => setDragOver(false)}
          onDrop={(e) => {
            e.preventDefault();
            setDragOver(false);
            accept(e.dataTransfer.files[0] ?? null);
          }}
          className={
            'flex w-full flex-col items-center justify-center gap-2 rounded-xl border-2 border-dashed px-4 py-8 text-sm transition ' +
            (dragOver
              ? 'border-violet-500 bg-violet-500/10 text-violet-200'
              : 'border-slate-700/70 bg-slate-900/40 text-slate-400 hover:border-violet-500/60 hover:text-slate-200')
          }
        >
          <Upload className="h-6 w-6" />
          <span>点击选择 / 拖拽音频文件到此</span>
          <span className="text-xs text-slate-500">建议 3–15 秒清晰的人声片段</span>
        </button>
      ) : (
        <div className="flex items-center gap-3 rounded-xl border border-slate-700/70 bg-slate-900/60 px-4 py-3">
          <button
            type="button"
            onClick={togglePlay}
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-violet-500/20 text-violet-200 transition hover:bg-violet-500/30"
            aria-label={playing ? '暂停' : '播放'}
          >
            {playing ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4 translate-x-[1px]" />}
          </button>
          <div className="min-w-0 flex-1">
            <div className="truncate text-sm text-slate-100">{file.name}</div>
            <div className="mt-0.5 text-xs text-slate-500">
              {formatBytes(file.size)}
              {duration != null ? ` · ${formatDuration(duration)}` : ''}
            </div>
          </div>
          <button
            type="button"
            onClick={() => onChange(null)}
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-slate-400 transition hover:bg-slate-800 hover:text-rose-400"
            aria-label="移除"
          >
            <Trash2 className="h-4 w-4" />
          </button>
          {previewUrl && (
            <audio
              ref={audioRef}
              src={previewUrl}
              onEnded={() => setPlaying(false)}
              hidden
            />
          )}
        </div>
      )}

      <input
        ref={inputRef}
        type="file"
        accept="audio/*,.wav,.mp3,.m4a,.flac,.ogg"
        className="hidden"
        onChange={(e) => accept(e.target.files?.[0] ?? null)}
      />
    </div>
  );
}

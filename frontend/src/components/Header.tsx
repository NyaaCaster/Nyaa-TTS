import { AudioLines } from 'lucide-react';

type Props = {
  online: boolean;
  modelLoaded: boolean;
};

export function Header({ online, modelLoaded }: Props) {
  const status = !online
    ? { dot: 'bg-rose-500', text: '后端未连接', tone: 'text-rose-300' }
    : !modelLoaded
      ? { dot: 'bg-amber-400 animate-pulse', text: '模型加载中', tone: 'text-amber-200' }
      : { dot: 'bg-emerald-400', text: '在线', tone: 'text-emerald-300' };

  return (
    <header className="flex items-center justify-between gap-4 px-1">
      <div className="flex items-center gap-3">
        <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-violet-500 to-pink-500 shadow-lg shadow-violet-500/20">
          <AudioLines className="h-5 w-5 text-white" />
        </div>
        <div>
          <h1 className="text-lg font-semibold tracking-tight text-white">Nyaa-TTS</h1>
          <p className="text-xs text-slate-400">基于 Qwen3-TTS 的音色克隆 TTS 工具</p>
        </div>
      </div>
      <div className="flex items-center gap-2 rounded-full border border-slate-700/70 bg-slate-900/60 px-3 py-1.5 text-xs">
        <span className={'h-1.5 w-1.5 rounded-full ' + status.dot} />
        <span className={status.tone}>{status.text}</span>
      </div>
    </header>
  );
}

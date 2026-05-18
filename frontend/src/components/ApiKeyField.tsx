import { useState } from 'react';
import { Eye, EyeOff, KeyRound } from 'lucide-react';

type Props = {
  value: string;
  onChange: (next: string) => void;
};

export function ApiKeyField({ value, onChange }: Props) {
  const [reveal, setReveal] = useState(false);
  return (
    <label className="flex flex-col gap-2">
      <span className="flex items-center gap-2 text-sm font-medium text-slate-200">
        <KeyRound className="h-4 w-4 text-violet-400" />
        API Key
      </span>
      <div className="relative">
        <input
          type={reveal ? 'text' : 'password'}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          placeholder="在此填入服务的 apikey"
          autoComplete="off"
          spellCheck={false}
          className="w-full rounded-xl border border-slate-700/70 bg-slate-900/60 px-4 py-2.5 pr-11 text-sm text-slate-100 placeholder:text-slate-500 outline-none transition focus:border-violet-500 focus:bg-slate-900/80 focus:ring-2 focus:ring-violet-500/30"
        />
        <button
          type="button"
          onClick={() => setReveal((r) => !r)}
          className="absolute right-2 top-1/2 -translate-y-1/2 rounded-lg p-1.5 text-slate-400 transition hover:bg-slate-800 hover:text-slate-200"
          aria-label={reveal ? '隐藏' : '显示'}
        >
          {reveal ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
        </button>
      </div>
      <span className="text-xs text-slate-500">
        Key 仅保存在浏览器 localStorage，请求时通过 <code className="rounded bg-slate-800/80 px-1 py-0.5 text-[11px]">X-API-Key</code> 头发送。
      </span>
    </label>
  );
}

import { Sparkles } from 'lucide-react';
import type { Preset } from '../lib/api';

type Props = {
  presets: Preset[];
  value: string | null;
  onChange: (next: string | null) => void;
  disabled?: boolean;
};

export function PresetSelector({ presets, value, onChange, disabled }: Props) {
  if (presets.length === 0) {
    return (
      <div className="flex items-center gap-2 rounded-xl border border-slate-700/70 bg-slate-900/40 px-4 py-3 text-sm text-slate-500">
        <Sparkles className="h-4 w-4" />
        预设音色暂未上线，请先上传样本音频。
      </div>
    );
  }
  return (
    <label className="flex flex-col gap-2">
      <span className="flex items-center gap-2 text-sm font-medium text-slate-200">
        <Sparkles className="h-4 w-4 text-violet-400" />
        预设音色
      </span>
      <select
        value={value ?? ''}
        onChange={(e) => onChange(e.target.value || null)}
        disabled={disabled}
        className="w-full rounded-xl border border-slate-700/70 bg-slate-900/60 px-4 py-2.5 text-sm text-slate-100 outline-none transition focus:border-violet-500 focus:ring-2 focus:ring-violet-500/30 disabled:opacity-50"
      >
        <option value="">— 不使用预设 —</option>
        {presets.map((p) => (
          <option key={p.name} value={p.name}>
            {p.name}
            {p.description ? ` · ${p.description}` : ''}
            {p.language ? ` (${p.language})` : ''}
          </option>
        ))}
      </select>
    </label>
  );
}

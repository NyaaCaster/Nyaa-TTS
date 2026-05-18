import { Type } from 'lucide-react';

type Props = {
  value: string;
  onChange: (next: string) => void;
  maxLength: number;
};

export function TextArea({ value, onChange, maxLength }: Props) {
  return (
    <label className="flex flex-col gap-2">
      <span className="flex items-center justify-between text-sm font-medium text-slate-200">
        <span className="flex items-center gap-2">
          <Type className="h-4 w-4 text-violet-400" />
          要朗读的文本
        </span>
        <span
          className={
            value.length > maxLength
              ? 'text-xs font-mono text-rose-400'
              : 'text-xs font-mono text-slate-500'
          }
        >
          {value.length} / {maxLength}
        </span>
      </span>
      <textarea
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder="在此输入你想让 AI 朗读的内容，可以是中文、英文、日文等多语种。"
        rows={5}
        className="w-full resize-y rounded-xl border border-slate-700/70 bg-slate-900/60 px-4 py-3 text-sm leading-relaxed text-slate-100 placeholder:text-slate-500 outline-none transition focus:border-violet-500 focus:bg-slate-900/80 focus:ring-2 focus:ring-violet-500/30"
      />
    </label>
  );
}

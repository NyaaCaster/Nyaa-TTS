import { MessageSquareText } from 'lucide-react';

type Props = {
  value: string;
  onChange: (next: string) => void;
  disabled?: boolean;
};

export function SampleTextInput({ value, onChange, disabled }: Props) {
  return (
    <label className="flex flex-col gap-2">
      <span className="flex items-center gap-2 text-sm font-medium text-slate-200">
        <MessageSquareText className="h-4 w-4 text-violet-400" />
        样本文本 <span className="text-xs font-normal text-slate-500">（选填，提供后克隆质量更高）</span>
      </span>
      <input
        type="text"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        disabled={disabled}
        placeholder="样本音频中说的内容（与音频一致）"
        className="w-full rounded-xl border border-slate-700/70 bg-slate-900/60 px-4 py-2.5 text-sm text-slate-100 placeholder:text-slate-500 outline-none transition focus:border-violet-500 focus:ring-2 focus:ring-violet-500/30 disabled:opacity-50"
      />
    </label>
  );
}

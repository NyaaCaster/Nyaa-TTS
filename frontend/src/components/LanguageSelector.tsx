import { Languages } from 'lucide-react';

const LANGUAGES = [
  { value: 'Auto', label: '自动检测' },
  { value: 'Chinese', label: '中文' },
  { value: 'English', label: 'English' },
  { value: 'Japanese', label: '日本語' },
  { value: 'Korean', label: '한국어' },
  { value: 'German', label: 'Deutsch' },
  { value: 'French', label: 'Français' },
  { value: 'Russian', label: 'Русский' },
  { value: 'Portuguese', label: 'Português' },
  { value: 'Spanish', label: 'Español' },
  { value: 'Italian', label: 'Italiano' },
] as const;

type Props = {
  value: string;
  onChange: (next: string) => void;
};

export function LanguageSelector({ value, onChange }: Props) {
  return (
    <label className="flex flex-col gap-2">
      <span className="flex items-center gap-2 text-sm font-medium text-slate-200">
        <Languages className="h-4 w-4 text-violet-400" />
        目标语言
      </span>
      <select
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="w-full rounded-xl border border-slate-700/70 bg-slate-900/60 px-4 py-2.5 text-sm text-slate-100 outline-none transition focus:border-violet-500 focus:ring-2 focus:ring-violet-500/30"
      >
        {LANGUAGES.map((l) => (
          <option key={l.value} value={l.value}>
            {l.label}
          </option>
        ))}
      </select>
    </label>
  );
}

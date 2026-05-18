import { Loader2, Wand2 } from 'lucide-react';
import { motion } from 'motion/react';

type Props = {
  loading: boolean;
  disabled: boolean;
  onClick: () => void;
  progress?: { current: number; total: number } | null;
};

export function GenerateButton({ loading, disabled, onClick, progress }: Props) {
  const showSegmented = loading && progress && progress.total > 1;
  return (
    <motion.button
      type="button"
      onClick={onClick}
      disabled={disabled || loading}
      whileHover={!disabled && !loading ? { scale: 1.01 } : undefined}
      whileTap={!disabled && !loading ? { scale: 0.985 } : undefined}
      className="group relative flex w-full items-center justify-center gap-2 overflow-hidden rounded-xl bg-gradient-to-r from-violet-500 via-fuchsia-500 to-pink-500 px-6 py-3.5 text-base font-semibold text-white shadow-lg shadow-violet-500/20 transition disabled:cursor-not-allowed disabled:opacity-50 disabled:shadow-none"
    >
      <span className="absolute inset-0 -translate-x-full bg-white/15 transition group-hover:translate-x-0 group-disabled:hidden" />
      <span className="relative flex items-center gap-2">
        {loading ? (
          <>
            <Loader2 className="h-5 w-5 animate-spin" />
            {showSegmented
              ? `正在合成… ${progress.current}/${progress.total}`
              : '正在合成…'}
          </>
        ) : (
          <>
            <Wand2 className="h-5 w-5" />
            生成语音
          </>
        )}
      </span>
    </motion.button>
  );
}


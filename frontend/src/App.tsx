import { useCallback, useEffect, useMemo, useState } from 'react';
import type { ReactNode } from 'react';
import { AlertCircle, Mic, Sparkles } from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';

import { ApiKeyField } from './components/ApiKeyField';
import { TextArea } from './components/TextArea';
import { SampleUploader } from './components/SampleUploader';
import { SampleTextInput } from './components/SampleTextInput';
import { PresetSelector } from './components/PresetSelector';
import { GenerateButton } from './components/GenerateButton';
import { WaveformPlayer } from './components/WaveformPlayer';
import { ApiDocsPanel } from './components/ApiDocsPanel';
import { LanguageSelector } from './components/LanguageSelector';
import { Header } from './components/Header';

import { useLocalStorage } from './hooks/useLocalStorage';
import { ApiError, checkHealth, fetchPresets, synthesizeChunked, type Preset, type SynthesizeProgress } from './lib/api';

const MAX_TEXT_CHARS = 1000;

type VoiceMode = 'sample' | 'preset';

export default function App() {
  const [apiKey, setApiKey] = useLocalStorage('nyaa-tts.apikey', '');
  const [text, setText] = useLocalStorage('nyaa-tts.text', '');
  const [sampleText, setSampleText] = useLocalStorage('nyaa-tts.sampleText', '');
  const [language, setLanguage] = useLocalStorage('nyaa-tts.language', 'Auto');
  const [voiceMode, setVoiceMode] = useLocalStorage<VoiceMode>('nyaa-tts.voiceMode', 'sample');

  const [sampleAudio, setSampleAudio] = useState<File | null>(null);
  const [preset, setPreset] = useState<string | null>(null);
  const [presets, setPresets] = useState<Preset[]>([]);
  const [generating, setGenerating] = useState(false);
  const [progress, setProgress] = useState<SynthesizeProgress | null>(null);
  const [result, setResult] = useState<Blob | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [health, setHealth] = useState({ ok: false, modelLoaded: false });

  // Poll health every 10s — light, gives the user feedback while the model loads.
  useEffect(() => {
    const ctrl = new AbortController();
    let alive = true;
    const tick = async () => {
      const h = await checkHealth(ctrl.signal);
      if (alive) setHealth(h);
    };
    void tick();
    const id = setInterval(tick, 10_000);
    return () => {
      alive = false;
      ctrl.abort();
      clearInterval(id);
    };
  }, []);

  // Fetch presets when API key changes (debounced).
  useEffect(() => {
    if (!apiKey) {
      setPresets([]);
      return;
    }
    const ctrl = new AbortController();
    const id = setTimeout(async () => {
      try {
        const list = await fetchPresets(apiKey, ctrl.signal);
        setPresets(list);
      } catch {
        // Silent — invalid key surfaces during synthesis.
      }
    }, 400);
    return () => {
      clearTimeout(id);
      ctrl.abort();
    };
  }, [apiKey]);

  const canGenerate = useMemo(() => {
    if (!apiKey.trim()) return false;
    if (!text.trim() || text.length > MAX_TEXT_CHARS) return false;
    if (voiceMode === 'sample') return sampleAudio != null;
    return preset != null && preset !== '';
  }, [apiKey, text, voiceMode, sampleAudio, preset]);

  const onGenerate = useCallback(async () => {
    if (!canGenerate) return;
    setGenerating(true);
    setProgress(null);
    setError(null);
    setResult(null);
    try {
      const args =
        voiceMode === 'sample'
          ? {
              apiKey,
              text,
              language,
              sampleAudio: sampleAudio!,
              sampleText: sampleText.trim() || undefined,
            }
          : {
              apiKey,
              text,
              language,
              preset: preset!,
              sampleText: sampleText.trim() || undefined,
            };
      const blob = await synthesizeChunked(args, setProgress);
      setResult(blob);
    } catch (e) {
      const msg =
        e instanceof ApiError
          ? `[${e.status}] ${e.message}`
          : e instanceof Error
            ? e.message
            : '合成失败';
      setError(msg);
    } finally {
      setGenerating(false);
      setProgress(null);
    }
  }, [apiKey, text, language, voiceMode, sampleAudio, sampleText, preset, canGenerate]);

  return (
    <div className="mx-auto flex min-h-screen max-w-3xl flex-col gap-6 px-4 py-8 sm:py-12">
      <Header online={health.ok} modelLoaded={health.modelLoaded} />

      <main className="flex flex-col gap-5">
        <Card>
          <ApiKeyField value={apiKey} onChange={setApiKey} />
        </Card>

        <Card>
          <TextArea value={text} onChange={setText} maxLength={MAX_TEXT_CHARS} />
        </Card>

        <Card>
          <div className="flex flex-col gap-4">
            <div className="grid grid-cols-2 gap-2 rounded-xl border border-slate-700/70 bg-slate-950/40 p-1 text-sm">
              <ModeTab
                active={voiceMode === 'sample'}
                onClick={() => setVoiceMode('sample')}
                icon={<Mic className="h-4 w-4" />}
                label="上传样本"
              />
              <ModeTab
                active={voiceMode === 'preset'}
                onClick={() => setVoiceMode('preset')}
                icon={<Sparkles className="h-4 w-4" />}
                label="选择预设"
              />
            </div>

            {voiceMode === 'sample' ? (
              <>
                <SampleUploader file={sampleAudio} onChange={setSampleAudio} />
                <SampleTextInput value={sampleText} onChange={setSampleText} />
              </>
            ) : (
              <PresetSelector presets={presets} value={preset} onChange={setPreset} />
            )}

            <LanguageSelector value={language} onChange={setLanguage} />
          </div>
        </Card>

        <GenerateButton
          loading={generating}
          disabled={!canGenerate}
          onClick={onGenerate}
          progress={progress}
        />

        <AnimatePresence>
          {error && (
            <motion.div
              initial={{ opacity: 0, y: -4 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -4 }}
              className="flex items-start gap-2 rounded-xl border border-rose-500/40 bg-rose-500/10 px-4 py-3 text-sm text-rose-200"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
              <span className="break-all">{error}</span>
            </motion.div>
          )}
        </AnimatePresence>

        <AnimatePresence>
          {result && (
            <motion.div
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0 }}
            >
              <WaveformPlayer blob={result} />
            </motion.div>
          )}
        </AnimatePresence>

        <ApiDocsPanel />
      </main>

      <footer className="pt-4 text-center text-xs text-slate-500">
        <span>
          Powered by{' '}
          <a
            href="https://github.com/QwenLM/Qwen3-TTS"
            target="_blank"
            rel="noreferrer"
            className="text-violet-400 hover:text-violet-300"
          >
            Qwen3-TTS
          </a>
          .
        </span>
      </footer>
    </div>
  );
}

function Card({ children }: { children: ReactNode }) {
  return (
    <section className="rounded-2xl border border-slate-700/70 bg-slate-900/40 p-5 shadow-sm shadow-black/20 backdrop-blur-sm">
      {children}
    </section>
  );
}

function ModeTab({
  active,
  onClick,
  icon,
  label,
}: {
  active: boolean;
  onClick: () => void;
  icon: ReactNode;
  label: string;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={
        'relative flex items-center justify-center gap-2 rounded-lg px-3 py-2 text-sm font-medium transition ' +
        (active
          ? 'bg-gradient-to-r from-violet-500/30 to-pink-500/30 text-white shadow-inner'
          : 'text-slate-400 hover:text-slate-200')
      }
    >
      {icon}
      {label}
    </button>
  );
}

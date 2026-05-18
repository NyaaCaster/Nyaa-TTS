import { useState } from 'react';
import type { ReactNode } from 'react';
import { ChevronDown, Code2, Copy, Check } from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';

const CURL_EXAMPLE = `curl -X POST "http://localhost:3093/api/v1/tts" \\
  -H "X-API-Key: your-api-key" \\
  -F "text=你好，欢迎使用 Nyaa-TTS。" \\
  -F "language=Chinese" \\
  -F "sample_audio=@/path/to/sample.wav" \\
  -F "sample_text=样本中的内容（选填）" \\
  --output output.wav`;

const PYTHON_EXAMPLE = `import requests

with open("sample.wav", "rb") as f:
    res = requests.post(
        "http://localhost:3093/api/v1/tts",
        headers={"X-API-Key": "your-api-key"},
        data={
            "text": "你好，欢迎使用 Nyaa-TTS。",
            "language": "Chinese",
            "sample_text": "样本中的内容（选填）",
        },
        files={"sample_audio": ("sample.wav", f, "audio/wav")},
    )
res.raise_for_status()
with open("output.wav", "wb") as out:
    out.write(res.content)`;

function CodeBlock({ code, label }: { code: string; label: string }) {
  const [copied, setCopied] = useState(false);
  const onCopy = async () => {
    try {
      await navigator.clipboard.writeText(code);
      setCopied(true);
      setTimeout(() => setCopied(false), 1400);
    } catch {
      // ignore
    }
  };
  return (
    <div className="relative">
      <div className="absolute right-2 top-2 z-10">
        <button
          type="button"
          onClick={onCopy}
          className="flex items-center gap-1 rounded-md border border-slate-700/70 bg-slate-900/80 px-2 py-1 text-xs text-slate-300 transition hover:border-violet-500/60 hover:text-white"
          aria-label="复制"
        >
          {copied ? <Check className="h-3 w-3 text-emerald-400" /> : <Copy className="h-3 w-3" />}
          {copied ? '已复制' : '复制'}
        </button>
      </div>
      <div className="mb-1 text-xs font-medium text-slate-400">{label}</div>
      <pre className="overflow-x-auto rounded-xl border border-slate-700/70 bg-slate-950/70 p-4 text-xs leading-relaxed text-slate-200">
        <code>{code}</code>
      </pre>
    </div>
  );
}

export function ApiDocsPanel() {
  const [open, setOpen] = useState(false);
  return (
    <div className="rounded-2xl border border-slate-700/70 bg-slate-900/40">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        className="flex w-full items-center justify-between gap-2 px-5 py-4 text-left"
      >
        <span className="flex items-center gap-2 text-sm font-medium text-slate-200">
          <Code2 className="h-4 w-4 text-violet-400" />
          API 用法
        </span>
        <ChevronDown
          className={'h-4 w-4 text-slate-400 transition ' + (open ? 'rotate-180' : '')}
        />
      </button>
      <AnimatePresence initial={false}>
        {open && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: 'auto', opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.18, ease: 'easeOut' }}
            className="overflow-hidden"
          >
            <div className="space-y-5 border-t border-slate-700/70 px-5 py-5">
              <Section title="鉴权">
                <p>
                  所有调用都必须通过 <Kbd>X-API-Key</Kbd> 请求头携带服务端配置的 key。Key 在
                  <Kbd>config/config.yaml</Kbd> 的 <Kbd>api_keys</Kbd> 列表中维护，无网页管理界面。
                </p>
              </Section>

              <Section title="POST /api/v1/tts">
                <p>同步合成。<code className="text-slate-300">multipart/form-data</code> 请求，成功时返回 <Kbd>audio/wav</Kbd>。</p>
                <ul className="ml-5 list-disc space-y-1 text-sm">
                  <li><Kbd>text</Kbd>（必填）：要朗读的文本。</li>
                  <li><Kbd>sample_audio</Kbd>（与 <Kbd>preset</Kbd> 二选一）：样本音频文件。</li>
                  <li><Kbd>preset</Kbd>（与 <Kbd>sample_audio</Kbd> 二选一）：预设音色名。</li>
                  <li><Kbd>sample_text</Kbd>（选填）：样本音频对应的文本，提供后克隆质量更好。</li>
                  <li><Kbd>language</Kbd>（选填）：目标语言提示，<code className="text-slate-300">Auto</code> 或 Chinese / English / Japanese / Korean / German / French / Russian / Portuguese / Spanish / Italian。</li>
                </ul>
                <CodeBlock code={CURL_EXAMPLE} label="curl" />
                <CodeBlock code={PYTHON_EXAMPLE} label="Python (requests)" />
              </Section>

              <Section title="GET /api/v1/presets">
                <p>列出服务端可用的预设音色。返回 <Kbd>{'{ presets: Preset[] }'}</Kbd>。</p>
              </Section>

              <Section title="GET /api/v1/health">
                <p>无需鉴权的健康检查。返回模型加载状态。</p>
              </Section>

              <Section title="错误码">
                <ul className="ml-5 list-disc space-y-1 text-sm">
                  <li><Kbd>401</Kbd>：缺少 <Kbd>X-API-Key</Kbd> 头。</li>
                  <li><Kbd>403</Kbd>：API key 无效。</li>
                  <li><Kbd>400</Kbd>：参数缺失 / 文本超长 / 音频不合法。</li>
                  <li><Kbd>503</Kbd>：模型仍在加载，稍后重试。</li>
                </ul>
              </Section>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="space-y-2 text-sm text-slate-300">
      <h3 className="text-sm font-semibold text-slate-100">{title}</h3>
      <div className="space-y-2">{children}</div>
    </section>
  );
}

function Kbd({ children }: { children: ReactNode }) {
  return (
    <code className="rounded bg-slate-800/80 px-1.5 py-0.5 font-mono text-[12px] text-violet-200">
      {children}
    </code>
  );
}

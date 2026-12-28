'use client';

import { useEffect, useRef, useState, type ComponentProps } from 'react';
import { Check, Copy } from 'lucide-react';
import { t } from '@/lib/i18n';
import { Button } from '../actions/button';
import { cn } from '../cn';
import { KIT_FOCUS_INSET } from '../states';

const syntax = {
  keyword: 'text-kit-syntax-keyword', function: 'text-kit-syntax-function',
  string: 'text-kit-syntax-string', number: 'text-kit-syntax-number',
};
type Token = string | { kind: keyof typeof syntax; text: string };
const COPY_NOTICE_MS = 1800;

export interface CodeBlockProps extends Omit<ComponentProps<'div'>, 'onCopy'> {
  variant?: 'default' | 'short' | 'with-line-numbers';
  code: string | readonly Token[];
  language?: string;
  onCopy?: (code: string) => Promise<void>;
}

export function CodeBlock({ code, language, variant, onCopy, className, ...props }: CodeBlockProps) {
  const pre = useRef<HTMLPreElement>(null);
  const [overflow, setOverflow] = useState(false);
  const [notice, setNotice] = useState<{ raw: string; result: 'copied' | 'failed' }>();
  const raw = typeof code === 'string' ? code : code.map(part => typeof part === 'string' ? part : part.text).join('');
  const result = raw === notice?.raw ? notice.result : undefined;
  const short = variant === 'short';
  useEffect(() => {
    const node = pre.current!;
    const measure = () => setOverflow(node.scrollWidth > node.clientWidth);
    measure();
    const observer = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(measure) : null;
    observer?.observe(node);
    return () => observer?.disconnect();
  }, [raw, variant]);
  useEffect(() => {
    if (!notice) return;
    const timer = setTimeout(() => setNotice(undefined), COPY_NOTICE_MS);
    return () => clearTimeout(timer);
  }, [notice]);
  async function copy() {
    try {
      await (onCopy ? onCopy(raw) : navigator.clipboard.writeText(raw));
      setNotice({ raw, result: 'copied' });
    } catch {
      setNotice({ raw, result: 'failed' });
    }
  }
  const button = (
    <Button size="sm" variant="ghost" onClick={copy} icon={result === 'copied' ? <Check /> : <Copy />}
      className={cn(short && 'absolute right-1 top-1 opacity-0 [--kit-fill:var(--kit-surface-sunken)] focus-visible:opacity-100 group-hover:opacity-100 kit-coarse:opacity-100', short && result && 'opacity-100')}>
      <span aria-live="polite">{result === 'copied' ? t('kitConversation.copied') : t('kitConversation.copy')}</span>
    </Button>
  );
  const failure = result === 'failed' && <p role="alert" className={cn('text-kit-small text-kit-destructive', !short && 'px-4')}>{t('kitConversation.copyFailed')}</p>;
  const content = typeof code === 'string' ? code : code.map((part, i) => typeof part === 'string' ? part :
    <span key={i} className={syntax[part.kind]}>{part.text}</span>);
  // One command: a box of its own, wrapped so that nothing of what will run is out of sight.
  if (short) return (
    <div {...props} className={cn('group relative min-w-0 max-w-full rounded-kit-item bg-kit-surface-sunken px-3 py-2.5 text-kit-foreground-2 kit-coarse:pr-16', className)}>
      {/* code-font: a command line. */}
      <pre ref={pre} className="whitespace-pre-wrap font-mono text-kit-small font-normal leading-[18px] [overflow-wrap:anywhere]"><code>{content}</code></pre>
      {button}
      {failure}
    </div>
  );
  return (
    <div {...props} className={cn('min-w-0 max-w-full overflow-hidden rounded-kit-card bg-kit-surface-sunken text-kit-foreground-2', className)}>
      <div className="flex items-center justify-between gap-2 pl-4 pr-1.5 pt-1.5 text-kit-small text-kit-muted-foreground">
        <span className="truncate">{language}</span>
        {button}
      </div>
      {failure}
      {/* code-font: preserve columns in code and command output. */}
      <pre ref={pre} tabIndex={overflow ? 0 : undefined} className={cn(KIT_FOCUS_INSET, 'flex overflow-x-auto rounded-kit-card px-4 pb-4 pt-2 font-mono text-kit-ui font-normal leading-5')}>
        {variant === 'with-line-numbers' && <span aria-hidden="true" className="min-w-6 shrink-0 select-none pr-3 tabular-nums text-kit-faint-foreground">
          {raw.split('\n').map((_, i) => i + 1).join('\n')}
        </span>}
        <code>{content}</code>
      </pre>
    </div>
  );
}

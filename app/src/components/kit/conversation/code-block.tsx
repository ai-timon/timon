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
  return (
    <div {...props} className={cn('min-w-0 max-w-full rounded-kit-card bg-kit-surface-sunken p-4 text-kit-ui text-kit-foreground-2', className)}>
      <div className={cn('flex items-center justify-end gap-2 text-kit-small text-kit-muted-foreground', variant !== 'short' && 'mb-2')}>
        <span className="truncate">{language}</span>
        <Button size="sm" variant="ghost" onClick={copy} icon={result === 'copied' ? <Check /> : <Copy />}>
          <span aria-live="polite">{result === 'copied' ? t('kitConversation.copied') : t('kitConversation.copy')}</span>
        </Button>
      </div>
      {result === 'failed' && <p role="alert" className="text-kit-destructive">{t('kitConversation.copyFailed')}</p>}
      {/* code-font: preserve columns in code and command output. */}
      <pre ref={pre} tabIndex={overflow ? 0 : undefined} className={cn(KIT_FOCUS_INSET, 'flex gap-4 overflow-x-auto font-mono text-kit-ui')}>
        {variant === 'with-line-numbers' && <span aria-hidden="true" className="select-none text-right text-kit-faint-foreground">
          {raw.split('\n').map((_, i) => i + 1).join('\n')}
        </span>}
        <code>{typeof code === 'string' ? code : code.map((part, i) => typeof part === 'string' ? part :
          <span key={i} className={syntax[part.kind]}>{part.text}</span>)}</code>
      </pre>
    </div>
  );
}

'use client';

/** The files a model changed, under the words that say what it did. */
import { useMemo, type ReactElement } from 'react';
// The kit's own: the other one takes a kit text size for a colour, and drops it.
import { cn } from '@/components/kit/cn';
import { Disclosure } from '@/components/kit/settings/disclosure';
import { t } from '@/lib/i18n';
import type { ChangedFile, Changes } from '@/lib/model-comparison';

/** Past it, the list starts folded: it would push what follows out of sight. */
const OPEN_UP_TO = 10;

const NAME = /[^/]+$/;
const PARENT_AND_NAME = /[^/]+\/[^/]+$/;

function lines({ status, added, removed }: ChangedFile): string[] {
  const counts = [
    ...(added === null || status === 'deleted' ? [] : [`+${added}`]),
    ...(removed === null || status === 'added' ? [] : [`−${removed}`]),
  ];
  return status === 'modified' && counts.length > 0 ? counts : [t(`modelCompare.work.status.${status}`), ...counts];
}

export function ChangedFiles({ count, changes, inline = false, className }: {
  count: number;
  /** `null`: only how many there were is known. */
  changes: Changes | null;
  /** In the thread: what changed right after each name, not at the far end of a wide line. */
  inline?: boolean;
  className?: string;
}): ReactElement {
  const title = count === 0 ? t('modelCompare.work.noFile') : t('modelCompare.work.files', { count });
  const names = useMemo(() => {
    const paths = (changes?.files ?? []).map(({ path }) => path);
    const alone = (all: readonly string[], i: number) => all.indexOf(all[i]!) === all.lastIndexOf(all[i]!);
    const short = paths.map((path) => NAME.exec(path)?.[0] ?? path);
    // `index.ts` in two folders: the folder tells them apart, or the whole path when both folders are `src`.
    const inFolder = paths.map((path) => PARENT_AND_NAME.exec(path)?.[0] ?? path);
    return paths.map((path, i) => (alone(short, i) ? short[i]! : alone(inFolder, i) ? inFolder[i]! : path));
  }, [changes]);
  if (count === 0 || !changes) {
    return <p className={cn('text-kit-small text-muted-foreground', className)}>{title}</p>;
  }
  return (
    <Disclosure
      title={title}
      defaultOpen={changes.files.length <= OPEN_UP_TO}
      className={cn('gap-0.5 [&>button]:self-start [&>button]:font-semibold [&>button]:text-foreground', className)}
    >
      <ul className="flex flex-col gap-1.5 ps-6">
        {changes.files.map((file, i) => (
          <li key={file.path} title={file.path} className="flex min-w-0 items-baseline gap-2 text-kit-ui text-foreground">
            {/* A whole path is shown to be told from another: cut, both could read the same. */}
            <span className={cn('min-w-0', names[i] === file.path ? '[overflow-wrap:anywhere]' : 'truncate', !inline && 'flex-1')}>{names[i]}</span>
            <span className="flex shrink-0 gap-2 text-kit-small tabular-nums text-muted-foreground">
              {lines(file).map((part) => <span key={part}>{part}</span>)}
            </span>
          </li>
        ))}
      </ul>
      {changes.truncated && (
        <p className="ps-6 pt-2 text-kit-small text-muted-foreground">
          {t('modelCompare.work.cut', { shown: changes.files.length, total: changes.total })}
        </p>
      )}
    </Disclosure>
  );
}

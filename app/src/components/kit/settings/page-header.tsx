import type { ComponentProps, ReactElement, ReactNode } from 'react';
import { ChevronLeft } from 'lucide-react';
import { IconButton } from '../actions/icon-button';
import { cn } from '../cn';
import { KIT_FOCUS } from '../states';
import { t } from '@/lib/i18n';

export interface PageHeaderProps extends Omit<ComponentProps<'header'>, 'title'> {
  title: string;
  /** The page this one was opened from, named before the title where there is room. */
  parent?: string;
  onBack?: () => void;
  /** A quiet word ("Saved") or one action at the end. */
  status?: ReactNode;
}

/** The title of a page inside an island, with the way back from a sub-page. */
export function PageHeader({ title, parent, onBack, status, className, ...props }: PageHeaderProps): ReactElement {
  return (
    <header {...props} className={cn('flex min-h-10 min-w-0 items-center gap-3 [container-type:inline-size]', className)}>
      {onBack && <IconButton variant="secondary" size="sm" icon={<ChevronLeft className="rtl:rotate-180" />} aria-label={t('kitOverlays.back')} onClick={onBack} />}
      <div className="flex min-w-0 flex-1 items-baseline gap-2 text-kit-h2">
        {parent && onBack && <span className="hidden min-w-0 max-w-[40%] shrink items-baseline gap-2 text-kit-muted-foreground [@container(min-width:520px)]:flex">
          {/* The arrow already leads back for the keyboard and for screen readers. */}
          <button type="button" tabIndex={-1} aria-hidden="true" onClick={onBack} className={cn('truncate rounded-kit-inline font-medium kit-hover:text-kit-foreground', KIT_FOCUS)}>{parent}</button>
          <span aria-hidden="true" className="font-normal text-kit-faint-foreground">/</span>
        </span>}
        <h2 className="min-w-0 truncate text-kit-foreground">{title}</h2>
      </div>
      {status && <div className="flex shrink-0 items-center gap-1.5 text-kit-small text-kit-muted-foreground">{status}</div>}
    </header>
  );
}

'use client';

/**
 * Where a step of the vault shows: a dialog on its full page, a page of its own
 * in Settings, which never opens a second window over itself. Same fields and
 * same buttons either way.
 */
import { createContext, useContext, type FormEvent, type ReactElement, type ReactNode } from 'react';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { SettingsSubpageView } from '@/components/settings/settings-pane';

/** In Settings, the page a step goes back to; `null` on the full page. */
const VaultParent = createContext<string | null>(null);
export const VaultPages = VaultParent.Provider;

/** `true` when the vault shows page after page, in Settings. */
export function useVaultPages(): boolean {
  return useContext(VaultParent) !== null;
}

export function VaultStep({ open, title, description, busy = false, wide = false, footer, onSubmit, onClose, children, ...data }: {
  open: boolean;
  title: string;
  description?: string;
  /** Something is being sent: the step stays until the answer. */
  busy?: boolean;
  wide?: boolean;
  /** Its buttons, the one that acts last. A step whose every control acts at once has none. */
  footer?: ReactNode;
  /** Enter in a field. */
  onSubmit?: () => void;
  onClose: () => void;
  children: ReactNode;
  [data: `data-${string}`]: string | boolean | undefined;
}): ReactElement | null {
  const parent = useContext(VaultParent);
  const close = (): void => { if (!busy) onClose(); };
  const body = (
    <form {...data} className="flex min-w-0 flex-col gap-5" onSubmit={(event: FormEvent) => {
      event.preventDefault();
      if (!busy) onSubmit?.();
    }}>
      {children}
      {footer && <div className="flex flex-wrap items-center justify-end gap-2">{footer}</div>}
    </form>
  );
  if (parent === null) {
    return (
      <Dialog open={open} onOpenChange={(next) => { if (!next) close(); }}>
        <DialogContent className={wide ? 'max-w-lg' : 'max-w-md'}>
          <DialogHeader>
            <DialogTitle>{title}</DialogTitle>
            {description && <DialogDescription>{description}</DialogDescription>}
          </DialogHeader>
          {body}
        </DialogContent>
      </Dialog>
    );
  }
  if (!open) return null;
  return (
    <SettingsSubpageView title={title} parent={parent} onBack={close}>
      {description && <p className="m-0 text-kit-ui text-kit-muted-foreground">{description}</p>}
      <div className="rounded-kit-card bg-kit-surface-1 p-5">{body}</div>
    </SettingsSubpageView>
  );
}

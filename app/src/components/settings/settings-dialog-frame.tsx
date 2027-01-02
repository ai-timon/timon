'use client';

/**
 * The modal shell of Settings and its close cross. Closing is explicit (the
 * cross, Escape) or a click on the dimmed page around the dialog; a click
 * outside never discards a row still being typed, it says so instead.
 *
 * Modal for the page, not for the popups open over it: those show through the
 * layer and keep working (`settings-cutout.ts`). Radix's own modal mode knows
 * no exception (focus trap, pointer, scroll), hence `modal={false}` and the
 * scrim and the `inert` page made here.
 */
import { useEffect, useLayoutEffect, useRef, useState, type ReactElement, type ReactNode, type RefObject } from 'react';
import { X } from 'lucide-react';
import { toast } from 'sonner';
import { Dialog, DialogContent } from '@/components/ui/dialog';
import { DIALOG_SCRIM } from '@/components/ui/dialog-scrim';
import { t } from '@/lib/i18n';
import { registerSettingsOverlay } from '@/lib/secondary-poll';
import { cutoutClipPath, inertAround, isBesideSettings, useCutouts } from '@/lib/settings-cutout';
import { captureSettingsReturn } from '@/lib/settings-navigation';
import { TERMINAL_SHOWN_EVENT } from '@/lib/terminal-web';
import { cn } from '@/lib/utils';

export function SettingsDialogFrame({
  onClose,
  unsavedRef,
  escapeRef,
  children,
}: {
  onClose: () => void;
  /** True while a row holds a typed value that was not saved yet. */
  unsavedRef: RefObject<boolean>;
  /** What Escape leaves inside before the dialog itself; answers `false` when there is nothing. */
  escapeRef?: RefObject<(() => boolean) | null>;
  children: ReactNode;
}): ReactElement {
  // The lists under the window stop reading while nobody can see them.
  // Before the first paint: the popups answer with the place to leave them.
  useLayoutEffect(registerSettingsOverlay, []);
  const steppedAside = useStepAsideForTerminal(onClose, unsavedRef);
  // A state, not a ref: the portal mounts one render after this component.
  const [layer, setLayer] = useState<HTMLDivElement | null>(null);
  const cutouts = useCutouts();
  // Again when a popup opens, closes or folds: what is kept has changed.
  const popups = cutouts.length;
  useLayoutEffect(() => (layer ? inertAround(layer) : undefined), [layer, popups]);
  return (
    <Dialog open modal={false} onOpenChange={(open) => { if (!open) onClose(); }}>
      <DialogContent
        hideClose
        wrap={(surface) => (
          <div ref={setLayer} data-settings-layer="" className="timon-window-layer fixed inset-0 z-50" style={{ clipPath: cutoutClipPath(cutouts) }}>
            <div
              data-state="open"
              className={DIALOG_SCRIM}
              // The focus stays where it was, in a field for instance.
              onMouseDown={(event) => event.preventDefault()}
              onPointerDown={(event) => {
                if (event.button !== 0 || event.ctrlKey) return;
                if (unsavedRef.current) toast(t('settingsDialog.unsavedKept'));
                else onClose();
              }}
            />
            {surface}
          </div>
        )}
        // Focus lands on the dialog itself, not on its first category: opened
        // from a link or a reload, that button wore the keyboard ring as if it
        // had been tabbed to. Tab still reaches it first.
        onOpenAutoFocus={(event) => { event.preventDefault(); (event.currentTarget as HTMLElement).focus(); }}
        // Stepping aside for a terminal: the focus belongs to the terminal now,
        // not to the button that opened it.
        onCloseAutoFocus={(event) => { if (steppedAside.current) event.preventDefault(); }}
        // Only the scrim closes: a click or the focus in a popup, in a menu it
        // opened or on a toast is outside the dialog too.
        onInteractOutside={(event) => event.preventDefault()}
        // Escape typed in a popup is the popup's (it stops a reply, closes a list).
        onEscapeKeyDown={(event) => {
          if (isBesideSettings(event.target) || foldOpenList(layer) || escapeRef?.current?.()) event.preventDefault();
        }}
        className={cn(
          'flex max-w-none gap-0 overflow-hidden p-0 outline-none focus-visible:outline-none',
          'top-[calc(50%+var(--timon-vvt,0px))] h-[var(--timon-vvh,100dvh)] w-screen rounded-none',
          'sm:h-[min(820px,calc(100dvh-3rem))] sm:w-[min(1000px,calc(100vw-3rem))] sm:rounded-xl',
        )}
      >
        {children}
      </DialogContent>
    </Dialog>
  );
}

/**
 * Radix hears Escape before any list open inside the dialog does, and a list
 * told that the key is taken stays open: it is folded by its own button.
 */
function foldOpenList(layer: HTMLElement | null): boolean {
  const button = layer?.querySelector<HTMLElement>('[aria-expanded="true"]:is([aria-haspopup="listbox"], [aria-haspopup="menu"], [aria-haspopup="dialog"])');
  button?.click();
  return Boolean(button);
}

/**
 * A terminal opened from Settings (a provider's "Sign in") is an island of
 * the page underneath, and not always a popup: docked, it would be covered and
 * could not be typed in. So the dialog
 * closes and a toast offers the way back to where it stood. A row still
 * holding an unsaved value keeps the dialog open: closing would discard it.
 */
function useStepAsideForTerminal(onClose: () => void, unsavedRef: RefObject<boolean>): RefObject<boolean> {
  const steppedAside = useRef(false);
  useEffect(() => {
    const onShown = () => {
      if (unsavedRef.current) {
        toast(t('settingsDialog.terminalBehind'));
        return;
      }
      const reopen = captureSettingsReturn();
      steppedAside.current = true;
      onClose();
      toast(t('settingsDialog.terminalAside'), {
        action: { label: t('settingsDialog.backToSettings'), onClick: reopen },
      });
    };
    window.addEventListener(TERMINAL_SHOWN_EVENT, onShown);
    return () => window.removeEventListener(TERMINAL_SHOWN_EVENT, onShown);
  }, [onClose, unsavedRef]);
  return steppedAside;
}

export function SettingsCloseButton({ onClose }: { onClose: () => void }): ReactElement {
  return (
    <button
      type="button"
      onClick={onClose}
      aria-label={t('settingsDialog.close')}
      title={t('settingsDialog.close')}
      className="grid size-7 shrink-0 place-items-center rounded-md text-muted-foreground transition-colors hover:bg-foreground/[0.05] hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
    >
      <X className="size-4" aria-hidden />
    </button>
  );
}

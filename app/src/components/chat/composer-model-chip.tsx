'use client';

/**
 * Shared presentation logic for the model chip in both `composer.tsx` and
 * `setup-composer.tsx`: one-icon collapse when the provider makes the selected
 * model, model-only visible label, named account badge (capped width with
 * ellipsis truncation), full-detail hover/focus/tap popover, and full
 * accessible provider/account/model summary for `aria-label`.
 */

import {
  forwardRef,
  useEffect,
  useId,
  useRef,
  useState,
  type ButtonHTMLAttributes,
  type FocusEvent,
  type KeyboardEvent,
  type MouseEvent,
  type PointerEvent,
  type ReactNode,
} from 'react';
import { BRAND_KEYS, BrandMark, brandOfSlug } from '@/components/brand-mark';
import {
  accountStateLabel,
  backendLabel,
  providerMakesModel,
  vendorLabel,
  type BackendCatalog,
  type BackendName,
  type CatalogBackend,
} from '@/lib/backends';
import { t } from '@/lib/i18n';
import { cn } from '@/lib/utils';

/** Short visible model name for the composer chip: always the model alone,
 *  never prefixed by the provider or suffixed by the account name. */
export function composerModelLabel(effModel: string): string {
  return effModel.replace(/^claude-/, '').replace(/-\d{8}$/, '');
}

/** Provider name shown in the chip's detail popover (without the account
 *  suffix, which has its own row). */
export function composerModelProviderName(
  catalog: BackendCatalog,
  effBackend: BackendName,
  effEntry?: CatalogBackend,
): string {
  const entry = effEntry ?? catalog.backends.find((b) => b.id === effBackend);
  if (entry) return entry.vendor ?? entry.label;
  return effBackend ? backendLabel(catalog, effBackend) : '';
}

/** Full model name shown in the chip's detail popover. */
export function composerModelFullName(
  effEntry: CatalogBackend | undefined,
  effModel: string,
): string {
  const modelEntry = effEntry?.models.find((m) => m.slug === effModel);
  return modelEntry?.label || effModel;
}

/** Accessible summary identifying the selected provider, account (if any), and
 *  model — kept in `aria-label` even when the visible chip text is truncated. */
export function composerModelAccessibleLabel(
  catalog: BackendCatalog,
  effBackend: BackendName,
  effModel: string,
  effEntry?: CatalogBackend,
): string {
  const entry = effEntry ?? catalog.backends.find((b) => b.id === effBackend);
  const providerSummary = entry
    ? vendorLabel(entry)
    : effBackend
      ? backendLabel(catalog, effBackend)
      : '';
  const state = accountStateLabel(entry);
  return [providerSummary, composerModelLabel(effModel), state].filter(Boolean).join(' · ');
}

/**
 * Icons for the composer model chip:
 * - When the provider makes the selected model (`providerMakesModel`), render
 *   ONE icon: the model's explicit icon, else the provider's explicit icon,
 *   else the model's brand mark, else the provider's brand mark (never zero).
 * - Otherwise (aggregator, third-party model, unknown ownership), render the
 *   provider icon (when present, with `providerClassName` for narrow-toolbar
 *   folding) followed by the model icon.
 */
export function ComposerModelIcons({
  catalog,
  effEntry,
  effModel,
  iconClassName,
  providerClassName,
}: {
  catalog: BackendCatalog;
  effEntry: CatalogBackend | undefined;
  effModel: string;
  iconClassName: string;
  providerClassName?: string;
}) {
  const modelEntry = effEntry?.models.find((m) => m.slug === effModel);
  const modelBrand = modelEntry?.brand ?? brandOfSlug(effModel, catalog);
  const hasModelBrandIcon = Boolean(modelBrand && BRAND_KEYS.includes(modelBrand));

  if (providerMakesModel(effEntry, modelBrand)) {
    if (modelEntry?.icon) {
      return (
        <BrandMark
          icon={modelEntry.icon}
          brand={modelEntry.brand}
          slug={effModel}
          className={cn('shrink-0', iconClassName)}
        />
      );
    }
    if (effEntry?.icon) {
      return (
        <BrandMark
          icon={effEntry.icon}
          brand={effEntry.brand}
          className={cn('shrink-0', iconClassName)}
        />
      );
    }
    if (hasModelBrandIcon) {
      return (
        <BrandMark
          brand={modelEntry?.brand}
          slug={effModel}
          className={cn('shrink-0', iconClassName)}
        />
      );
    }
    if (effEntry?.brand) {
      return (
        <BrandMark
          brand={effEntry.brand}
          className={cn('shrink-0', iconClassName)}
        />
      );
    }
    return (
      <BrandMark
        brand={modelEntry?.brand}
        slug={effModel}
        className={cn('shrink-0', iconClassName)}
      />
    );
  }

  return (
    <>
      {(effEntry?.icon || effEntry?.brand) && (
        <BrandMark
          icon={effEntry.icon}
          brand={effEntry.brand}
          className={cn('shrink-0', iconClassName, providerClassName)}
        />
      )}
      <BrandMark
        icon={modelEntry?.icon}
        brand={modelEntry?.brand}
        slug={effModel}
        className={cn('shrink-0', iconClassName)}
      />
    </>
  );
}

export type ComposerModelChipProps = Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'children'> & {
  catalog: BackendCatalog;
  effBackend: BackendName;
  effEntry: CatalogBackend | undefined;
  effModel: string;
  iconClassName: string;
  providerClassName?: string;
  /** Fallback `aria-label` while the catalog is empty. */
  fallbackAriaLabel?: string;
  /** Extra muted notes shown under the provider/model/account rows in the popover. */
  notes?: readonly (string | null | undefined)[];
  /** Trailing elements rendered inside the button after the account badge. */
  trailing?: ReactNode;
};

/**
 * Interactive model chip trigger for `LlmMenu`, shared by `composer.tsx` and
 * `setup-composer.tsx`.
 *
 * - Shows icons (`ComposerModelIcons`), model-only label, and a capped-width
 *   named account badge ONLY when a named account is active (`effEntry?.account`).
 * - The model name never truncates before the account badge.
 * - Hover, keyboard focus, or first touch tap opens a detail popover with full
 *   provider, model, and account name (no colored dot). Clicking with mouse/keyboard
 *   or tapping a second time while open forwards to `LlmMenu`.
 */
export const ComposerModelChip = forwardRef<HTMLButtonElement, ComposerModelChipProps>(
  function ComposerModelChip(
    {
      catalog,
      effBackend,
      effEntry,
      effModel,
      iconClassName,
      providerClassName,
      fallbackAriaLabel,
      notes,
      trailing,
      className,
      onClick,
      onFocus,
      onBlur,
      onKeyDown,
      onPointerDown,
      onTouchStart,
      'aria-expanded': ariaExpanded,
      'aria-label': ariaLabelProp,
      ...buttonProps
    },
    ref,
  ) {
    const popoverId = useId();
    const wrapperRef = useRef<HTMLDivElement>(null);
    const suppressNextClickRef = useRef(false);
    const [popoverOpen, setPopoverOpen] = useState(false);

    const menuOpen = ariaExpanded === true || ariaExpanded === 'true';
    const modelLabel = composerModelLabel(effModel);
    const providerName = composerModelProviderName(catalog, effBackend, effEntry);
    const modelFullName = composerModelFullName(effEntry, effModel);
    const accountName = effEntry?.account?.name?.trim() || null;
    const accessibleLabel =
      ariaLabelProp
      ?? (composerModelAccessibleLabel(catalog, effBackend, effModel, effEntry) || fallbackAriaLabel || undefined);
    const visibleNotes = (notes ?? []).filter((n): n is string => Boolean(n));

    useEffect(() => {
      if (menuOpen) {
        setPopoverOpen(false);
        suppressNextClickRef.current = false;
      }
    }, [menuOpen]);

    useEffect(() => {
      if (!popoverOpen) return;
      const closeOutside = (e: Event) => {
        if (!wrapperRef.current?.contains(e.target as Node | null)) {
          setPopoverOpen(false);
          suppressNextClickRef.current = false;
        }
      };
      const closeEscape = (e: globalThis.KeyboardEvent) => {
        if (e.key === 'Escape') {
          setPopoverOpen(false);
          suppressNextClickRef.current = false;
        }
      };
      document.addEventListener('pointerdown', closeOutside);
      document.addEventListener('touchstart', closeOutside);
      document.addEventListener('keydown', closeEscape);
      return () => {
        document.removeEventListener('pointerdown', closeOutside);
        document.removeEventListener('touchstart', closeOutside);
        document.removeEventListener('keydown', closeEscape);
      };
    }, [popoverOpen]);

    const showPopover = popoverOpen && !menuOpen && Boolean(providerName || modelFullName || accountName);

    function handlePointerDown(e: PointerEvent<HTMLButtonElement>) {
      if (e.pointerType === 'touch' && !popoverOpen && !menuOpen) {
        setPopoverOpen(true);
        suppressNextClickRef.current = true;
      }
      onPointerDown?.(e);
    }

    function handleTouchStart(e: React.TouchEvent<HTMLButtonElement>) {
      if (!popoverOpen && !menuOpen) {
        setPopoverOpen(true);
        suppressNextClickRef.current = true;
      }
      onTouchStart?.(e);
    }

    function handleClick(e: MouseEvent<HTMLButtonElement>) {
      if (suppressNextClickRef.current) {
        suppressNextClickRef.current = false;
        return;
      }
      setPopoverOpen(false);
      onClick?.(e);
    }

    function handleFocus(e: FocusEvent<HTMLButtonElement>) {
      if (!menuOpen) setPopoverOpen(true);
      onFocus?.(e);
    }

    function handleBlur(e: FocusEvent<HTMLButtonElement>) {
      if (!wrapperRef.current?.contains(e.relatedTarget as Node | null)) {
        setPopoverOpen(false);
        suppressNextClickRef.current = false;
      }
      onBlur?.(e);
    }

    function handleKeyDown(e: KeyboardEvent<HTMLButtonElement>) {
      if (e.key === 'Escape' && popoverOpen) {
        e.stopPropagation();
        setPopoverOpen(false);
        suppressNextClickRef.current = false;
      }
      onKeyDown?.(e);
    }

    return (
      <div
        ref={wrapperRef}
        className="relative inline-flex min-w-0 max-w-full shrink"
        onMouseEnter={() => { if (!menuOpen) setPopoverOpen(true); }}
        onMouseLeave={() => { setPopoverOpen(false); }}
      >
        <button
          {...buttonProps}
          ref={ref}
          type="button"
          aria-expanded={ariaExpanded}
          aria-label={accessibleLabel}
          aria-describedby={showPopover ? popoverId : undefined}
          className={className}
          onPointerDown={handlePointerDown}
          onTouchStart={handleTouchStart}
          onClick={handleClick}
          onFocus={handleFocus}
          onBlur={handleBlur}
          onKeyDown={handleKeyDown}
        >
          <ComposerModelIcons
            catalog={catalog}
            effEntry={effEntry}
            effModel={effModel}
            iconClassName={iconClassName}
            providerClassName={providerClassName}
          />
          <span
            data-model-label=""
            className={cn('block min-w-0 truncate', accountName ? 'shrink-0' : 'shrink')}
          >
            {modelLabel}
          </span>
          {accountName && (
            <span
              data-account-badge=""
              className="min-w-0 max-w-[110px] shrink truncate rounded-full bg-foreground/[0.08] px-1.5 py-0.5 text-[10px] leading-none text-muted-foreground [@container_(max-width:30rem)]:max-w-[70px]"
            >
              {accountName}
            </span>
          )}
          {trailing}
        </button>
        {showPopover && (
          <div
            id={popoverId}
            role="tooltip"
            data-model-chip-popover=""
            className="absolute bottom-full left-0 z-50 mb-2 w-max max-w-[min(280px,calc(100vw-2rem))] rounded-xl border border-border bg-popover px-3 py-2 text-left text-xs text-popover-foreground shadow-elev-2"
          >
            <dl className="flex flex-col gap-1.5">
              {providerName && (
                <div className="flex flex-col gap-0.5">
                  <dt className="text-[10px] font-medium uppercase tracking-wide text-muted-foreground">
                    {t('chatPage.modelChip.provider')}
                  </dt>
                  <dd className="break-words text-xs font-medium text-popover-foreground">
                    {providerName}
                  </dd>
                </div>
              )}
              {modelFullName && (
                <div className="flex flex-col gap-0.5">
                  <dt className="text-[10px] font-medium uppercase tracking-wide text-muted-foreground">
                    {t('chatPage.modelChip.model')}
                  </dt>
                  <dd className="break-words text-xs font-medium text-popover-foreground">
                    {modelFullName}
                  </dd>
                </div>
              )}
              {accountName && (
                <div className="flex flex-col gap-0.5">
                  <dt className="text-[10px] font-medium uppercase tracking-wide text-muted-foreground">
                    {t('chatPage.modelChip.account')}
                  </dt>
                  <dd className="break-words text-xs font-medium text-popover-foreground">
                    {accountName}
                  </dd>
                </div>
              )}
            </dl>
            {visibleNotes.length > 0 && (
              <div className="mt-2 flex flex-col gap-0.5 text-[11px] text-muted-foreground">
                {visibleNotes.map((note, idx) => (
                  <p key={idx} className="break-words">{note}</p>
                ))}
              </div>
            )}
          </div>
        )}
      </div>
    );
  },
);

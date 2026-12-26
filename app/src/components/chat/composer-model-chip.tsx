'use client';

/**
 * Shared presentation logic for the model chip in both `composer.tsx` and
 * `setup-composer.tsx`: one-icon collapse when the provider makes the selected
 * model, model-only visible label, and full accessible provider/account/model
 * summary for `aria-label` and `title`.
 */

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
import { cn } from '@/lib/utils';

/** Short visible model name for the composer chip: always the model alone,
 *  never prefixed by the provider or suffixed by the account name. */
export function composerModelLabel(effModel: string): string {
  return effModel.replace(/^claude-/, '').replace(/-\d{8}$/, '');
}

/** Accessible summary identifying the selected provider, account (if any), and
 *  model — kept in `aria-label` and `title` when the visible chip shows only
 *  the model name. */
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

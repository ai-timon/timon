const EDITABLE = 'textarea, select, [contenteditable]:not([contenteditable="false"]), input:not([type="checkbox"], [type="radio"], [type="button"], [type="range"], [type="color"])';

/** The field the person writes in, whose keyboard may be up. */
export function writingField(): HTMLElement | null {
  const el = document.activeElement;
  return el instanceof HTMLElement && el.matches(EDITABLE) ? el : null;
}

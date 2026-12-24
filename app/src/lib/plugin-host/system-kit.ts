'use client';

/**
 * `@timon/system`: what the browser half of a package signed by Timon may use
 * beyond `@timon/ui`, the counterpart of the daemon's system API
 * (`orchestrator/src/system-api/`). Not a contract: no snapshot, no promise
 * between versions. A package says which Timon it follows with
 * `requires: { "@timon/<module>": … }`.
 *
 * The daemon refuses a manifest that names it without the right. All browser
 * halves share one page, so this is a rule of admission, not a wall.
 *
 * Every name here is one more thing a package depends on: list, never re-export
 * a whole module. `system-kit.test.ts` pins them.
 */
import { createElement, type ComponentType } from 'react';

export { announceBrowserAnnotationsPosted } from '@/lib/browser-panel-bus';
export { annotationElementLabel, newestBrowserAnnotation, updateBrowserAnnotationState } from '@/lib/browser-annotations';
export { annotationPageLabel } from '@/lib/annotation-card';
export { readAnnotationAttachment } from '@/lib/annotation-attachment';
export { sseOn } from '@/lib/sse-stream';

const SCOPE = 'data-timon-plugin';

/**
 * Lays down the styles `scripts/build-package.mjs` compiled for a package.
 *
 * First in `<head>`: at equal weight the app's own sheet wins, so a component
 * of `@timon/ui` painted inside the package keeps its look.
 */
export function installPackageStyles(pluginId: string, css: string): () => void {
  const style = document.createElement('style');
  style.setAttribute('data-timon-plugin-styles', pluginId);
  style.textContent = css;
  document.head.prepend(style);
  return () => { style.remove(); };
}

/** The component inside the scope its styles are written for. The wrapper has no box of its own. */
export function scopedToPackage<P extends object = Record<string, never>>(pluginId: string, Component: ComponentType<P>): ComponentType<P> {
  function Scoped(props: P) {
    return createElement('div', { [SCOPE]: pluginId, style: { display: 'contents' } }, createElement(Component, props));
  }
  return Scoped;
}

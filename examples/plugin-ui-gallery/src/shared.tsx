import React from 'react';
import { createTranslator, KitAgentHead, KitSheet } from '@timon/ui';
import { timFace } from './mascots';

export const t = createTranslator({
  en: {
    gallery: 'Component gallery', find: 'Find a component', empty: 'No matching components',
    actions: 'Actions and input', display: 'Display and states', overlays: 'Overlays and navigation',
    conversation: 'Conversation', product: 'Agents and workspace', theme: 'Theme', width: 'Preview width',
    light: 'Light', dark: 'Dark', wide: 'Desktop', phone: 'Phone', reset: 'Reset', next: 'Next', prev: 'Previous',
    choose: 'Components', count: '{count} components',
  },
  fr: {
    gallery: 'Galerie de composants', find: 'Chercher un composant', empty: 'Aucun résultat',
    actions: 'Actions et saisie', display: 'Affichage et états', overlays: 'Surcouches et navigation',
    conversation: 'Conversation', product: 'Agents et espace de travail', theme: 'Thème', width: 'Largeur',
    light: 'Clair', dark: 'Sombre', wide: 'Bureau', phone: 'Téléphone', reset: 'Réinitialiser', next: 'Suivant', prev: 'Précédent',
    choose: 'Composants', count: '{count} composants',
  },
});

export const states = ['working', 'waiting', 'done', 'blocked', 'idle'] as const;
const tims = ['sable', 'indigo', 'mousse', 'prune', 'cannelle'] as const;
export const agents = states.map((state, index) => ({
  name: ['Sable', 'Indigo', 'Moss', 'Plum', 'Maple'][index]!, state, face: timFace(tims[index]!, state),
}));
export const sable = agents[0]!;
export const head = <KitAgentHead {...sable.face} name={sable.name} state={sable.state} size={32} />;
export const options = (...labels: string[]) => labels.map(label => ({ label, value: label }));
export const views = options('List', 'Board', 'Map');
export const sheet = (content: React.ReactNode, close: () => void) =>
  <KitSheet open title="Atlas" onOpenChange={open => { if (!open) close(); }}>{content}</KitSheet>;

export function Icon({ path }: { path: string }) {
  return <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor"
    strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d={path} /></svg>;
}
export const plus = <Icon path="M12 5v14M5 12h14" />;
export const star = <Icon path="m12 3 2.8 5.7 6.2.9-4.5 4.4 1 6.3-5.5-3-5.5 3 1-6.3L3 9.6l6.2-.9Z" />;
export const search = <Icon path="M18 10.5a7.5 7.5 0 1 0-15 0 7.5 7.5 0 0 0 15 0ZM16 16l5 5" />;

export function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return <section style={{ minWidth: 0, display: 'grid', gap: 16, padding: 'clamp(16px, 3vw, 28px)',
    background: 'var(--kit-surface-0)', borderRadius: 'var(--kit-radius-island)' }}>
    <h3 style={{ color: 'var(--kit-muted-foreground)', fontSize: 14, fontWeight: 500 }}>{label}</h3>
    <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 12, minWidth: 0 }}>{children}</div>
  </section>;
}
export function Stack({ children }: React.PropsWithChildren) {
  return <div style={{ display: 'grid', gap: 16, width: '100%', minWidth: 0 }}>{children}</div>;
}

export type Example = React.ComponentType<{ phone: boolean; report: (message: string) => void }>;

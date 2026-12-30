/**
 * The blank widgets of the cockpit: one card per widget of the account, plus
 * the one that adds another.
 *
 * The cards are the daemon's data, read after the package has mounted: each is
 * registered as the list arrives, under its own id, so the host keeps a place
 * per widget (`plugin:blank-widget:<id>`). One taken off the cockpit stays in
 * the widget window, under its name.
 */
import { createElement, useSyncExternalStore, type ComponentType } from 'react';
import { installPackageStyles, scopedToPackage, type ClientContext, type WidgetProps } from '@timon/system';
import { onAccountChange } from '@timon/ui';
import css from 'timon:styles';
import { BlankWidgetCard, NewWidgetCard } from './card.js';
import { figuresMoved } from './figures.js';
import { t } from './strings.js';
import { connectWidgets, currentWidgets, forgetWidgets, reloadWidgets, subscribeWidgets } from './widgets.js';

const PLUGIN = 'blank-widget';
/** The card that adds a widget. Not an id a widget may have. */
const NEW = 'new';

const PICTO = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="#000" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><rect x="4" y="4" width="16" height="16" rx="3"/><path d="M8 9h8M8 12.5h8M8 16h4.5"/></svg>';
const PICTO_NEW = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="#000" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><rect x="4" y="4" width="16" height="16" rx="3" stroke-dasharray="3.5 2.6"/><path d="M12 9v6M9 12h6"/></svg>';

const SHAPE = { height: 360, heightMode: 'fill', minHeight: 220, frame: 'none' } as const;

const widgetId = (id: string): string => `plugin:${PLUGIN}:${id}`;

function NewCard(props: WidgetProps) {
  return <NewWidgetCard {...props} widgetId={widgetId} />;
}

/** Reads the list rather than closing over the widget: a new content repaints the card, it does not register it again. */
function cardOf(id: string): ComponentType<WidgetProps> {
  return function BlankWidget(props: WidgetProps) {
    const widget = useSyncExternalStore(subscribeWidgets, currentWidgets, currentWidgets).find((candidate) => candidate.id === id);
    // Deleted between the list's change and the host's repaint.
    return widget ? <BlankWidgetCard {...props} widget={widget} templateId={widgetId(NEW)} /> : null;
  };
}

export function apply(ctx: ClientContext): void {
  ctx.effect(() => installPackageStyles(PLUGIN, css));
  ctx.effect(() => ctx.slots.register(
    { slot: 'cockpit.widget', key: NEW, widget: { ...SHAPE, title: t('new.title'), description: t('new.description'), icon: PICTO_NEW } },
    // `frame: 'none'` hands `WidgetProps` to the card; the slot's type only knows components without props.
    scopedToPackage(PLUGIN, NewCard) as ComponentType,
  ));

  // The title is part of a registration (the header of a tab, the widget
  // window): a renamed widget is registered again, under the same key.
  const cards = new Map<string, { title: string; dispose: () => void }>();
  const sync = (): void => {
    const widgets = currentWidgets();
    for (const { id, title } of widgets) {
      const card = cards.get(id);
      if (card?.title === title) continue;
      card?.dispose();
      cards.set(id, {
        title,
        dispose: ctx.slots.register(
          { slot: 'cockpit.widget', key: id, widget: { ...SHAPE, title, description: t('card.description'), icon: PICTO } },
          scopedToPackage(PLUGIN, cardOf(id)) as ComponentType,
        ),
      });
    }
    for (const [id, card] of [...cards]) {
      if (widgets.some((widget) => widget.id === id)) continue;
      card.dispose();
      cards.delete(id);
    }
  };

  ctx.effect(() => {
    const stop = subscribeWidgets(sync);
    return () => {
      stop();
      for (const card of cards.values()) card.dispose();
      cards.clear();
    };
  });
  ctx.effect(() => connectWidgets((path, init) => ctx.api(path, init)));
  ctx.effect(() => ctx.realtime.subscribe('changed', () => { void reloadWidgets(); }));
  ctx.effect(() => ctx.realtime.subscribe('data', figuresMoved));
  ctx.effect(() => {
    // A change announced while the machine slept, or the stream was down, is not told again.
    const onVisible = () => { if (!document.hidden) void reloadWidgets(); };
    document.addEventListener('visibilitychange', onVisible);
    return () => document.removeEventListener('visibilitychange', onVisible);
  });
  ctx.effect(() => onAccountChange(() => {
    forgetWidgets();
    void reloadWidgets();
  }));
}

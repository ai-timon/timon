import React from 'react';
import {
  KitButton as Button,
  KitLogo as Logo,
  KitPillTabs as PillTabs,
  KitInput as Input,
  KitIconButton as IconButton,
  KitCount as Count,
  KitSheet as Sheet,
  KitStatePanel as StatePanel
} from '@timon/ui';
import { Icon, search, t, type Example } from './shared';
import { actions } from './actions';
import { display } from './display';
import { overlays } from './overlays';
import { conversation } from './conversation';
import { product } from './product';

const families: Record<string, Record<string, Example>> = { actions, display, overlays, conversation, product };
const catalog = Object.entries(families).flatMap(([family, group]) =>
  Object.entries(group).map(([name, Demo]) => ({ family, name, Demo })));

const arrow = (forward: boolean) => <Icon path={forward ? 'm9 6 6 6-6 6' : 'm15 6-6 6 6 6'} />;
const row = { display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' } as const;

const address = (name: string, theme: string) => '?' + new URLSearchParams({ component: name, theme });

export function Gallery() {
  const [asked] = React.useState(() => new URLSearchParams(window.location.search));
  const [theme, setTheme] = React.useState(asked.get('theme') === 'light' ? 'light' : 'dark');
  const [width, setWidth] = React.useState('wide');
  const [index, setIndex] = React.useState(() => Math.max(0, catalog.findIndex(entry => entry.name === asked.get('component'))));
  const [revision, reset] = React.useState(0);
  const [query, setQuery] = React.useState('');
  const [message, report] = React.useState('');
  const [menu, setMenu] = React.useState(false);
  const [small, setSmall] = React.useState(() => window.innerWidth < 760);
  const content = React.useRef<HTMLDivElement>(null);
  const { family, name, Demo } = catalog[index]!;
  // A narrow column would keep the desktop's media queries: the phone preview is
  // this same page in a frame of a phone's width, so overlays turn into sheets.
  const framed = !small && width === 'phone';
  const compact = small;
  // The address names what is on screen, so it can be reloaded or shared.
  React.useEffect(() => { window.history.replaceState(window.history.state, '', address(name, theme)); }, [name, theme]);
  React.useEffect(() => {
    const update = () => setSmall(window.innerWidth < 760);
    window.addEventListener('resize', update);
    return () => window.removeEventListener('resize', update);
  }, []);
  // Portals inherit kit variables from the body. Restore its previous scope on unload.
  React.useLayoutEffect(() => {
    const before = document.body.getAttribute('data-kit-theme');
    document.body.setAttribute('data-kit-theme', theme);
    return () => {
      if (before === null) document.body.removeAttribute('data-kit-theme');
      else document.body.setAttribute('data-kit-theme', before);
    };
  }, [theme]);
  function select(next: number) {
    setIndex((next + catalog.length) % catalog.length);
    setMenu(false);
    report('');
    content.current?.scrollTo?.(0, 0);
  }
  const matches = catalog.filter(entry => ('Kit' + entry.name).toLowerCase().includes(query.trim().toLowerCase()));
  const navigation = <div style={{ display: 'flex', flexDirection: 'column', minHeight: 0, gap: 12 }}>
    <Input type="search" label={<span className="sr-only">{t('find')}</span>} placeholder={t('find')}
      icon={search} value={query} onChange={event => setQuery(event.target.value)}
      onKeyDown={event => { if (event.key === 'Enter' && matches.length) select(catalog.indexOf(matches[0]!)); }} />
    <nav aria-label={t('choose')} style={{ overflowY: 'auto', padding: 4 }}>
      {!matches.length && <StatePanel variant="empty-compact" title={t('empty')} />}
      {Object.keys(families).map(key => {
        const items = matches.filter(entry => entry.family === key);
        return items.length > 0 && <section key={key} style={{ marginBottom: 20 }}>
          <h2 style={{ ...row, padding: '8px 12px', fontWeight: 600, fontSize: 13, color: 'var(--kit-muted-foreground)' }}>
            {t(key)} <Count value={items.length} />
          </h2>
          {items.map(item => <Button key={item.name} variant={item.name === name ? 'secondary' : 'ghost'}
            aria-current={item.name === name ? 'page' : undefined}
            style={{ width: '100%', justifyContent: 'start', fontWeight: item.name === name ? 650 : 450 }}
            onClick={() => select(catalog.indexOf(item))}>{item.name}</Button>)}
        </section>;
      })}
    </nav>
  </div>;
  const toggle = (label: string, values: string[], value: string, change: (key: string) => void) =>
    <PillTabs size="sm" aria-label={t(label)} options={values.map(key => ({ value: key, label: t(key) }))}
      value={value} onValueChange={change} />;
  return <main data-kit-theme={theme} style={{ height: '100%', maxHeight: '100dvh', minWidth: 0, display: 'flex',
    flexDirection: 'column', gap: 16, padding: compact ? 12 : 24, background: 'var(--kit-chrome)', color: 'var(--kit-foreground)' }}>
    <header style={{ ...row, justifyContent: 'space-between' }}>
      {compact ? <Button onClick={() => setMenu(true)} icon={<Icon path="M4 6h16M4 12h16M4 18h16" />}>{t('choose')}</Button> :
        <div style={row}><Logo variant="full" href="#gallery" onClick={e => { e.preventDefault(); select(0); }} />
          <strong>{t('gallery')}</strong><span style={{ fontSize: 13, color: 'var(--kit-muted-foreground)' }}>{t('count', { count: catalog.length })}</span></div>}
      <div style={row}>
        {toggle('theme', ['dark', 'light'], theme, setTheme)}
        {!small && toggle('width', ['wide', 'phone'], width, setWidth)}
      </div>
    </header>
    <div style={{ display: 'grid', minHeight: 0, flex: 1, gap: 24, gridTemplateColumns: compact ? 'minmax(0,1fr)' : '252px minmax(0,1fr)' }}>
      {compact ? <Sheet title={t('choose')} open={menu} onOpenChange={setMenu} variant="tall">{navigation}</Sheet> : navigation}
      {/* The padding keeps focus rings whole; the enlarged touch targets may reach past it. */}
      <div ref={content} style={{ overflow: 'hidden auto', minWidth: 0, padding: '4px 4px 48px' }}>
        {framed ? <div style={{ width: 390, height: '100%', minHeight: 640, margin: '0 auto', padding: 12, boxSizing: 'content-box',
          borderRadius: 'var(--kit-radius-island)', background: 'var(--kit-surface-1)' }}>
          <iframe key={name + theme} title={t('phone')} src={address(name, theme)}
            style={{ display: 'block', width: '100%', height: '100%', border: 0, borderRadius: 'var(--kit-radius-card)' }} />
        </div> :
        <div style={{ maxWidth: 1040, margin: '0 auto', display: 'grid', gap: 12 }}>
          <div style={{ ...row, justifyContent: 'space-between' }}>
            <span style={{ color: 'var(--kit-primary-text)', fontWeight: 600, fontSize: 14 }}>{t(family)}</span>
            <div style={row}>
              <IconButton aria-label={t('prev')} icon={arrow(false)} onClick={() => select(index - 1)} />
              <span style={{ fontVariantNumeric: 'tabular-nums', fontSize: 14 }}>{index + 1} / {catalog.length}</span>
              <IconButton aria-label={t('next')} icon={arrow(true)} onClick={() => select(index + 1)} />
            </div>
          </div>
          <div style={{ ...row, justifyContent: 'space-between', marginBottom: 12 }}>
            <div><h1 style={{ fontSize: compact ? 24 : 34, letterSpacing: '-0.035em', fontWeight: 650 }}>{name}</h1>
              <span style={{ color: 'var(--kit-muted-foreground)', fontSize: 14 }}>@timon/ui · Kit{name}</span></div>
            <Button size="sm" onClick={() => { reset(revision + 1); report(''); }}>{t('reset')}</Button>
          </div>
          <Demo key={name + revision} phone={compact} report={report} />
          <output aria-live="polite" style={{ color: 'var(--kit-primary-text)' }}>{message}</output>
        </div>}
      </div>
    </div>
  </main>;
}

export function apply(ctx: { slots: { register: (slot: { slot: string; key: string }, page: React.ComponentType) => () => void } }) {
  return ctx.slots.register({ slot: 'page', key: '/ui-gallery' }, Gallery);
}

import React, { useState } from 'react';
import {
  KitDialog as Dialog,
  KitSheet as Sheet,
  KitDrawer as Drawer,
  KitPopover as Popover,
  KitMenu as Menu,
  KitContextMenu as ContextMenu,
  KitTooltip as Tooltip,
  KitToast as Toast,
  KitCommandPalette as CommandPalette,
  KitIsland as Island,
  KitTopBar as TopBar,
  KitVerticalNav as VerticalNav,
  KitNavItem as NavItem,
  KitTabs as Tabs,
  KitLogo as Logo,
  KitButton as Button,
  KitIconButton as IconButton,
  KitCount as Count,
  KitInput as Input,
  KitKbd as Kbd,
  KitStatusDot as StatusDot,
  KitIslandWorkspace as IslandWorkspace,
  KitHorizonScene as HorizonScene,
  KitAgentTab as AgentTab
} from '@timon/ui';
import { Row, Stack, head, plus, sable, search, star, views, type Example } from './shared';

function menu(report: (text: string) => void) {
  return [{ items: [
    { label: 'New note', icon: plus, onSelect: () => report('New note') },
    { label: 'Favorite', icon: star, checked: true, onSelect: () => report('Favorite removed') },
    { label: 'Share', disabledReason: 'Private project' },
  ] }, { items: [{ label: 'Remove', danger: true, onSelect: () => report('Removed from preview') }] }];
}
const routes = ['Home', 'Notes', 'Decisions'].map((label, index) => ({
  href: '#' + label, label, icon: [star, search, plus][index], active: index === 0,
  count: index === 2 ? <Count value={2} /> : undefined, bottom: ([1, 2, 3] as const)[index],
}));

export const overlays: Record<string, Example> = {
  Dialog({ report }) {
    const [mode, show] = useState<React.ComponentProps<typeof Dialog>['variant']>();
    return <Row label="Open a dialog">{(['confirm', 'alert', 'creation', 'form'] as const).map(variant =>
      <Button key={variant} onClick={() => show(variant)}>{variant}</Button>)}
      <Dialog title={mode === 'alert' ? 'Delete Atlas?' : 'Save Atlas?'} variant={mode} description="This only affects the preview."
        open={!!mode} onOpenChange={() => show(undefined)} action={mode === 'alert' ? 'Delete' : 'Save'}
        onAction={() => { report('Confirmed'); show(undefined); }}
        scene={mode === 'creation' && <HorizonScene variant="create" agents={[sable]} />}>
        {(mode === 'form' || mode === 'creation') && <Input label="Name" name="name" required defaultValue="Atlas" />}
      </Dialog></Row>;
  },
  Sheet() {
    const [mode, show] = useState<React.ComponentProps<typeof Sheet>['variant']>();
    return <Row label="Close and reopen to keep the draft">{(['content', 'tall', 'over-keyboard'] as const).map(variant =>
      <Button key={variant} onClick={() => show(variant)}>{variant}</Button>)}
      <Sheet title="Route" open={!!mode} variant={mode} onOpenChange={() => show(undefined)}>
        <Input label="Destination" defaultValue="Pine Lake" />
      </Sheet></Row>;
  },
  Drawer() {
    const [mode, show] = useState<React.ComponentProps<typeof Drawer>['variant']>();
    return <Row label="Details · form"><Button onClick={() => show('non-modal')}>View details</Button>
      <Button onClick={() => show('modal')}>Edit route</Button>
      <Drawer title="Atlas" open={!!mode} variant={mode} onOpenChange={() => show(undefined)}>
        {mode === 'modal' ? <Input label="Name" defaultValue="Atlas" /> : <StatusDot state="working" />}
      </Drawer></Row>;
  },
  Popover: () => <Row label="Anchored panel · sheet on a phone">
    <Popover title="Project" trigger={<Button>View project</Button>}>Atlas · <StatusDot state="done" /></Popover></Row>,
  Menu: ({ report }) => <Row label="Checked · disabled · destructive">
    <Menu title="Actions" groups={menu(report)} trigger={<Button>Actions</Button>} /></Row>,
  ContextMenu: ({ report }) => <Row label="Right-click or hold the note, or use Actions">
    <ContextMenu title="Note" groups={menu(report)} trigger={<Button onClick={() => report('Note selected')}>Atlas.md</Button>} />
    <Menu title="Actions" groups={menu(report)} trigger={<Button>Actions</Button>} /></Row>,
  Tooltip: ({ report }) => <Row label="Hover or focus">
    <Tooltip label="Search" shortcut={<Kbd>Ctrl K</Kbd>}><IconButton icon={search} aria-label="Search" onClick={() => report('Search')} /></Tooltip>
    <Tooltip label="New note"><Button onClick={() => report('Note added')}>Add</Button></Tooltip></Row>,
  Toast({ report }) {
    const [items, set] = useState<React.ComponentProps<typeof Toast>['items']>([]);
    return <Row label="Dismiss or undo">{(['done', 'to-check', 'error', 'neutral'] as const).map(variant =>
      <Button key={variant} onClick={() => set([...items.filter(i => i.id !== variant), { variant, id: variant,
        title: { done: 'Note saved', 'to-check': 'Review the route', error: 'Couldn’t save', neutral: 'Note archived' }[variant],
        action: variant === 'neutral' ? { label: 'Undo', onClick: () => report('Restored') } : undefined,
      }])}>{variant}</Button>)}<Toast items={items} onDismiss={id => set(current => current.filter(i => i.id !== id))} /></Row>;
  },
  CommandPalette({ report }) {
    const [open, show] = useState(false);
    const [loading, wait] = useState(false);
    return <Row label="Recent results · search · loading"><Button onClick={() => { wait(false); show(true); }}>Find a page</Button>
      <Button onClick={() => { wait(true); show(true); }}>Loading</Button>
      <CommandPalette open={open} onOpenChange={show} shortcut={false} loading={loading}
        results={routes.map(({ label, icon }) => ({ label, icon, id: label, recent: true, group: 'pages', run: () => report(label) }))} /></Row>;
  },
  Island: () => <IslandWorkspace><Island title="Routes" header={<Count value={3} />}>Atlas</Island>
    <Island title="Field notes"><StatusDot state="waiting" /></Island>
    <Island variant="wide" title="Team">{head} Sable</Island></IslandWorkspace>,
  TopBar: ({ report }) => <Row label="Basic · expert"><Stack>{[false, true].map(expert =>
    <TopBar key={String(expert)} expert={expert} contentId="example" homeHref="#example"
      tabs={<AgentTab agent={sable} selected onClick={() => report('Sable')} />} heads={head}
      notifications={<Count value={2} />} menu={<Button onClick={() => report('Menu')}>Menu</Button>}
      search={<Button icon={search} onClick={() => report('Search')}>Search</Button>} />)}
    <div id="example">Atlas</div></Stack></Row>,
  VerticalNav({ report }) {
    const [open, show] = useState(false);
    const groups = [routes.map(entry => ({ ...entry, onClick: (event: React.MouseEvent) => {
      event.preventDefault(); report(entry.label); show(false);
    } }))];
    return <Row label="Pinned · rail · drawer · phone bar">
      <VerticalNav groups={groups} /><VerticalNav groups={groups} variant="rail" />
      <Button onClick={() => show(true)}>Open drawer</Button>
      <VerticalNav groups={groups} variant="drawer" open={open} onOpenChange={show} />
      <VerticalNav groups={groups} variant="bottom-bar" /></Row>;
  },
  NavItem() {
    const [current, set] = useState('Home');
    return <Row label="Active · count · rail">{routes.map(entry =>
      <NavItem key={entry.href} {...entry} active={current === entry.label} onClick={e => { e.preventDefault(); set(entry.label); }} />)}
      <NavItem {...routes[1]!} variant="rail" onClick={e => { e.preventDefault(); set('Notes'); }} /></Row>;
  },
  Tabs: () => <Row label="Switch views"><Stack><Tabs label="Project" tabs={views.map(({ label, value }, i) => ({
    label, value, count: i === 1 && <Count value={3} />, disabledReason: i === 2 ? 'No data' : undefined,
    content: i ? 'Three tasks on the board' : 'Route · Pine Lake',
  }))} /></Stack></Row>,
  Logo: () => <>{(['mark', 'full', 'scene', 'monochrome'] as const).map(variant =>
    <Row key={variant} label={variant}><Logo variant={variant} href="#gallery" onClick={e => e.preventDefault()} /></Row>)}</>,
};

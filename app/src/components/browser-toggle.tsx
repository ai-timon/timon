'use client';

import { usePathname } from 'next/navigation';
import { Globe } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useEmbeddedBrowserAgent } from '@/hooks/use-embedded-browser-agent';
import { useAgentLabels } from '@/lib/agent-label';
import { cn } from '@/lib/utils';
import { toggleBrowserPanel, useBrowserPanelOpen } from '@/lib/browser-panel-bus';
import { t } from '@/lib/i18n';
import { useBuiltInBrowser } from '@/lib/native-browser';

/** Opens / closes the browser of the agent the person is talking to. Neighbor
 *  of the theme toggle. Present on the chat and beside a conversation shown
 *  elsewhere (the cockpit), where the page may hold several agents: the label
 *  names whose browser it is. Absent on the other pages, where it would open
 *  nothing, and without the built-in browser, a package. */
export function BrowserToggle() {
  const pathname = usePathname();
  const active = useBrowserPanelOpen();
  const browser = useBuiltInBrowser();
  const embedded = useEmbeddedBrowserAgent();
  const labelOf = useAgentLabels();
  const label = embedded
    ? t(active ? 'browserToggle.closeFor' : 'browserToggle.openFor', { agent: labelOf(embedded) })
    : t(active ? 'browserToggle.close' : 'browserToggle.open');

  if ((pathname !== '/chat' && !embedded) || !browser) return null;

  return (
    <Button
      variant="ghost"
      size="icon"
      aria-label={label}
      aria-pressed={active}
      title={label}
      onClick={() => toggleBrowserPanel()}
      className={cn(
        'text-muted-foreground hover:text-foreground',
        active && 'bg-primary/15 text-primary hover:bg-primary/25 hover:text-primary',
      )}
    >
      <Globe className="size-4" />
    </Button>
  );
}

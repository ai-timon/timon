import { createElement, Fragment, useEffect, useRef, useState, type CSSProperties } from 'react';
import { createPortal } from 'react-dom';
import { Plus } from 'lucide-react';
import { cn, NativeViewCover } from '@timon/ui';
import type { KnownProject, PickableAgent } from '@timon/system';
import { AgentPicker } from './agent-picker.js';
import { Scope } from './scope.js';
import { t } from './strings.js';

const LARGEUR = 264;
const MARGE = 8;
/** Room the popover needs under the "+" before it opens above it instead. */
const HAUTEUR_UTILE = 300;

/**
 * The "+" at the end of the avatar row: one click, a search, the agent is on
 * the card — no detour through the config.
 *
 * The popover is portalled to `body` in fixed position: the card clips its
 * content (`overflow-hidden`), and a cockpit rail card is often shorter than
 * the list. It closes on a pick, on Escape, on a click outside, and when the
 * page scrolls or resizes under it (a fixed box would float off its button).
 */
export function AgentAdd({
  agents,
  projets,
  excluded,
  onBar = false,
  onAdd,
}: {
  agents: readonly PickableAgent[];
  projets: readonly KnownProject[];
  excluded: ReadonlySet<string>;
  /** At the end of the row on a phone's top bar: the size of a finger, no outline. */
  onBar?: boolean;
  onAdd: (agent: string) => void;
}) {
  const bouton = useRef<HTMLButtonElement>(null);
  const panneau = useRef<HTMLDivElement>(null);
  const [ouvert, setOuvert] = useState(false);
  const [position, setPosition] = useState<CSSProperties>({});

  useEffect(() => {
    if (!ouvert) return;
    const dehors = (e: MouseEvent) => {
      const cible = e.target as Node;
      if (panneau.current?.contains(cible) || bouton.current?.contains(cible)) return;
      setOuvert(false);
    };
    // Scrolling inside the list is the list's business, not a reason to close.
    const defilement = (e: Event) => {
      if (panneau.current?.contains(e.target as Node)) return;
      // The bar stays put: only its own row moves the button.
      if (onBar && !(e.target as Node).contains(bouton.current)) return;
      setOuvert(false);
    };
    const largeur = window.innerWidth;
    // The search opens the keyboard of a phone, which makes the window shorter.
    const fermer = () => { if (!onBar || window.innerWidth !== largeur) setOuvert(false); };
    document.addEventListener('mousedown', dehors);
    window.addEventListener('scroll', defilement, true);
    window.addEventListener('resize', fermer);
    return () => {
      document.removeEventListener('mousedown', dehors);
      window.removeEventListener('scroll', defilement, true);
      window.removeEventListener('resize', fermer);
    };
  }, [ouvert, onBar]);

  // Measured at the click: the popover closes on any scroll or resize, so the
  // button cannot move while it is open.
  const basculer = () => {
    if (ouvert || !bouton.current) { setOuvert(false); return; }
    const r = bouton.current.getBoundingClientRect();
    const left = Math.min(
      Math.max(r.left + r.width / 2 - LARGEUR / 2, MARGE),
      window.innerWidth - LARGEUR - MARGE,
    );
    const dessous = window.innerHeight - r.bottom;
    setPosition(
      dessous < HAUTEUR_UTILE && r.top > dessous
        ? { left, bottom: window.innerHeight - r.top + 6 }
        : { left, top: r.bottom + 6 },
    );
    setOuvert(true);
  };

  const refermer = () => {
    setOuvert(false);
    bouton.current?.focus();
  };

  return (
    <>
      <button
        ref={bouton}
        type="button"
        title={t('agentChat.addAgent')}
        aria-label={t('agentChat.addAgent')}
        aria-haspopup="dialog"
        aria-expanded={ouvert}
        onClick={basculer}
        className={cn(
          'shrink-0 place-items-center rounded-full outline-none transition-colors focus-visible:ring-2 focus-visible:ring-primary',
          onBar ? 'grid h-11 w-10' : 'grid size-7 border border-dashed',
          ouvert
            ? 'border-primary/70 text-primary'
            : onBar ? 'text-muted-foreground' : 'border-border text-muted-foreground/60 hover:border-primary/50 hover:text-primary',
        )}
      >
        {onBar
          ? <span className="grid size-8 place-items-center rounded-full bg-foreground/[0.06]"><Plus className="size-4" /></span>
          : <Plus className="size-3.5" />}
      </button>
      {ouvert && createPortal(
        <Scope><div
          ref={panneau}
          role="dialog"
          aria-label={t('agentChat.addAgent')}
          style={{ ...position, width: LARGEUR }}
          className={cn(
            'fixed z-50 rounded-xl border border-border bg-popover p-1.5 text-popover-foreground shadow-xl',
            'animate-in fade-in-0 zoom-in-95 duration-150 motion-reduce:animate-none',
          )}
        >
          <NativeViewCover />
          <AgentPicker
            agents={agents}
            projects={projets}
            excluded={excluded}
            open
            autoFocus
            onPick={(agent) => {
              onAdd(agent);
              refermer();
            }}
            onEscape={refermer}
          />
        </div></Scope>,
        document.body,
      )}
    </>
  );
}

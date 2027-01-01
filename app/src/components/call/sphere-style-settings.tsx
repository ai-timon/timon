'use client';

import { useEffect, useState, type PointerEvent, type ReactElement } from 'react';
import { VoiceSphereInline } from '@/components/cockpit/voice-sphere-inline';
import { ChoiceGrid } from '@/components/kit/settings/choice-grid';
import { SettingsSection } from '@/components/kit/settings/settings-section';
import { scopeLabel } from '@/components/settings/settings-parts';
import { t } from '@/lib/i18n';
import { useCallBubbles } from '@/lib/voice/bubble';
import type { CallActivity } from '@/lib/voice/contract';
import { callPluginLabel } from '@/lib/voice/destination';
import { chooseSphereStyle, useSphereStyleId } from '@/lib/voice/sphere-choice';
import { cn } from '@/components/kit/cn';
import { useSphereLevels } from './call-sphere';
import { SphereFigure } from './sphere-figure';
import { useSphereStyles, type SphereStyle } from './sphere-styles';
import { SunStill } from './sphere-styles/stills';

/** A call in short, played over and over. */
const REHEARSAL: ReadonlyArray<readonly [CallActivity, number]> = [['hearing', 2600], ['working', 1800], ['speaking', 4200], ['listening', 1200]];
const STAR_STATE = { hearing: 'listening', listening: 'listening', working: 'thinking', speaking: 'speaking' } as const;

function useRehearsal(): CallActivity {
  const [scene, setScene] = useState(0);
  useEffect(() => {
    const timer = setTimeout(() => setScene((scene + 1) % REHEARSAL.length), REHEARSAL[scene]![1]);
    return () => clearTimeout(timer);
  }, [scene]);
  return REHEARSAL[scene]![0];
}

/**
 * A style as it moves in a call, with made-up sound: no microphone is opened.
 * Unless `live`, Timon's own keep still, so that the list never holds more
 * than a few WebGL contexts.
 */
function Sample({ style, activity, live, className }: { style: SphereStyle | undefined; activity: CallActivity; live: boolean; className: string }): ReactElement {
  const levels = useSphereLevels(null, activity);
  // The square of the call, and the box around it that the light may reach.
  const box = 'absolute -inset-[28%]';
  return (
    <div data-sphere-sample={style?.entry} className={cn('pointer-events-none relative shrink-0', className)} aria-hidden>
      <SphereFigure
        style={style}
        activity={activity}
        levels={levels}
        className={box}
        still={!live}
        star={live
          ? <VoiceSphereInline state={STAR_STATE[activity]} analyser={null} sample className={box} />
          : <SunStill className={box} />}
      />
    </div>
  );
}

/**
 * Settings › Voice › Calls: how the call sphere looks. Nothing without the
 * sphere: no call package here, or a plugin's own bubble in its place.
 */
export function CallSphereStyleSettings(): ReactElement | null {
  const { product, replacement } = useCallBubbles();
  if (!product || replacement) return null;
  return <Section />;
}

/** How many styles show before asking for more: one line of the page. */
const AT_ONCE = 6;

function Section(): ReactElement {
  const [hovered, setHovered] = useState<string | null>(null);
  const activity = useRehearsal();
  const styles = useSphereStyles();
  const chosen = useSphereStyleId();
  // Nothing is checked when the chosen style is gone: the default one can then be chosen for good.
  const found = styles.find(({ id }) => id === chosen);
  // The whole tile wakes its sphere, not the picture alone.
  const hover = (event: PointerEvent<HTMLElement>) => {
    setHovered((event.target as Element).closest('button')?.querySelector<HTMLElement>('[data-sphere-sample]')?.dataset.sphereSample ?? null);
  };
  return (
    <SettingsSection title={t('callSphere.title')} scope={scopeLabel('you')}>
      {!found && <p role="status" className="break-words px-4 py-3 text-kit-small text-kit-muted-foreground">{t('callSphere.unavailable')}</p>}
      <ChoiceGrid label={t('callSphere.choose')} limit={AT_ONCE} value={found?.entry ?? ''}
        onPointerOver={hover} onPointerLeave={() => setHovered(null)}
        onValueChange={(entry) => { const style = styles.find((one) => one.entry === entry); if (style) chooseSphereStyle(style.id); }}
        options={styles.map((style) => ({
          value: style.entry,
          label: style.label,
          note: style.pluginId ? t('callSphere.from', { plugin: callPluginLabel(style.pluginId) }) : undefined,
          preview: <Sample style={style} activity={activity} live={style === found || style.entry === hovered} className="size-14" />,
        }))} />
    </SettingsSection>
  );
}

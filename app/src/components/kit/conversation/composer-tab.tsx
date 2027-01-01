import type { ReactNode } from 'react';
import { Folder, GitBranch } from 'lucide-react';
import { cn } from '../cn';
import { KIT_FILL, KIT_FOCUS } from '../states';

const item = 'relative flex h-6 min-w-0 max-w-full items-center gap-1.5 rounded-kit-inline px-1 [&_svg]:size-kit-icon-size-sm [&_svg]:shrink-0';

function Place({ icon, label, onClick }: { icon: ReactNode; label: string; onClick?: () => void }) {
  const content = <><span aria-hidden="true" className="flex shrink-0">{icon}</span><span className="truncate">{label}</span></>;
  if (!onClick) return <span title={label} className={item}>{content}</span>;
  return (
    <button type="button" title={label} onClick={onClick}
      className={cn(item, KIT_FILL, KIT_FOCUS, "[--kit-fill:transparent] kit-coarse:before:absolute kit-coarse:before:-inset-y-2.5 kit-coarse:before:inset-x-0 kit-coarse:before:content-['']")}>
      {content}
    </button>
  );
}

/**
 * The strip tucked behind the top of the composer: where the conversation runs,
 * the project on the left and the branch on the right. It reads as a tab of the
 * field, the strongest band of the stack.
 */
export function ComposerTab({ project, branch, onContext, perched }: {
  project?: string;
  branch?: string;
  onContext?: () => void;
  /** A mascot sits on the composer's right: the branch stops before it. */
  perched?: boolean;
}) {
  return (
    <div data-composer-tab="" className={cn(
      'relative -mb-4 flex items-center justify-between gap-2 rounded-t-kit-card bg-[color:var(--kit-tray-tab)] px-3 pb-5 pt-1.5 text-kit-micro tabular-nums text-kit-foreground/70',
      perched && 'pr-[calc(var(--kit-mascot-perch)+3.5rem)]',
    )}>
      <span className="flex min-w-0 items-center">{project && <Place icon={<Folder />} label={project} onClick={onContext} />}</span>
      <span className="flex min-w-0 items-center">{branch && <Place icon={<GitBranch />} label={branch} onClick={onContext} />}</span>
    </div>
  );
}

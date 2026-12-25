'use client';

/**
 * "Back to the workflow" on the Pipelines page, when a workflow's Pipeline
 * block sent the person there (`?return=`). Nothing otherwise: the page keeps
 * its own way back to the Kanban.
 */
import { useEffect, useState, type ReactElement } from 'react';
import Link from 'next/link';
import { Workflow } from 'lucide-react';
import { t } from '@/lib/i18n';

/**
 * The way back the Pipelines page offers, from its `?return=`: only a page of
 * the workflows, on this origin. Anything else (another site, `//host`, a
 * scheme) is no way back.
 */
export function workflowReturnOf(search: string): string | null {
  const raw = new URLSearchParams(search).get('return');
  if (!raw || !raw.startsWith('/workflows/') || raw.includes('//') || raw.includes('\\')) return null;
  return raw;
}

export function WorkflowReturnLink(): ReactElement | null {
  const [href, setHref] = useState<string | null>(null);
  useEffect(() => { setHref(workflowReturnOf(window.location.search)); }, []);
  if (!href) return null;
  return (
    <Link href={href} data-workflow-return="" className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-primary/10 px-2.5 text-[12.5px] font-medium text-primary transition-colors hover:bg-primary/15">
      <Workflow className="size-3.5" aria-hidden />{t('workflows.pipelineBlock.backToWorkflow')}
    </Link>
  );
}

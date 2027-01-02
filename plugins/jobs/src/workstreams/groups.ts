import type { PluginContext, PluginMissionGroup, PluginMissionGroupSource, PluginMissionGroupWork } from '@timon-ai/sdk';

type Row = {
  id: string; title: string; project: string | null; next_action: string | null; waiting_on: string | null; closed_at: number | null;
  done: number; total: number; done_weight: number; total_weight: number;
};
type WorkRow = { workstream_id: string; kind: PluginMissionGroupWork['kind']; ref: string };

const oneLine = (text: string, max: number): string => {
  const line = text.replace(/[\s\u0000-\u001f\u007f-\u009f]+/g, ' ').trim();
  return line.length > max ? `${line.slice(0, max - 1)}…` : line;
};

/**
 * The workstreams of an account as groups of missions: Timon finds the missions
 * behind the linked work and shows them under their workstream. Closed ones are
 * given too, or the missions of a finished goal would fall out of it. Read
 * outside any request, for the account Timon names.
 */
export function provideMissionGroups(ctx: PluginContext, assign: NonNullable<PluginMissionGroupSource['assign']>) {
  const workstreams = ctx.sql.prepare(`SELECT w.id, w.title, w.project, w.next_action, w.waiting_on, w.closed_at,
      COUNT(m.id) AS total, COUNT(m.validated_at) AS done,
      COALESCE(SUM(m.weight), 0) AS total_weight, COALESCE(SUM(CASE WHEN m.validated_at IS NOT NULL THEN m.weight END), 0) AS done_weight
    FROM workstream w LEFT JOIN milestone m ON m.workstream_id = w.id
    WHERE w.owner_user_id = ? GROUP BY w.id
    ORDER BY w.closed_at IS NOT NULL, w.closed_at DESC, w.state <> 'active', w.rank, w.created_at LIMIT 1000`);
  // A pull request has no mission of its own: the task that opened it does.
  const work = ctx.sql.prepare(`SELECT l.workstream_id, l.kind, l.ref FROM link l JOIN workstream w ON w.id = l.workstream_id
    WHERE w.owner_user_id = ? AND l.kind <> 'pull_request' ORDER BY l.created_at DESC LIMIT 10000`);

  return ctx.missionGroups.register({
    assign,
    read({ ownerUserId }) {
      const links = new Map<string, PluginMissionGroupWork[]>();
      for (const { workstream_id: id, kind, ref } of work.all(ownerUserId) as WorkRow[]) links.set(id, [...(links.get(id) ?? []), { kind, ref }]);
      return (workstreams.all(ownerUserId) as Row[]).map((row): PluginMissionGroup => {
        const note = oneLine(row.next_action ?? row.waiting_on ?? '', 500);
        return {
          id: row.id, title: oneLine(row.title, 200), project: row.project || null, note: note || null, closedAt: row.closed_at,
          progress: row.total ? { done: row.done, total: row.total, percent: Math.floor(row.done_weight * 100 / row.total_weight) } : null,
          work: links.get(row.id) ?? [],
        };
      });
    },
  });
}

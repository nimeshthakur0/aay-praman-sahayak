import { DAY_MS, daysLeft } from "./rules";
import { isClosed, STAGES } from "./workflow";
import type { Application, Status, WorkflowEvent } from "./types";

const median = (xs: number[]) => {
  if (xs.length === 0) return null;
  const s = [...xs].sort((a, b) => a - b);
  const mid = Math.floor(s.length / 2);
  return s.length % 2 ? s[mid]! : (s[mid - 1]! + s[mid]!) / 2;
};

/** Share of characters an officer changed in an AI draft: 0 means kept as written, 1 means rewritten. */
export function editRatio(draft: string, final: string): number {
  if (draft === final) return 0;
  const a = [...draft];
  const b = [...final];
  let prev = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    const row = [i];
    for (let j = 1; j <= b.length; j++) {
      row[j] = Math.min(prev[j]! + 1, row[j - 1]! + 1, prev[j - 1]! + (a[i - 1] === b[j - 1] ? 0 : 1));
    }
    prev = row;
  }
  return prev[b.length]! / Math.max(a.length, b.length);
}

const STAGE_ACTIONS = new Set<WorkflowEvent["action"]>(["FORWARD_REPORT", "RECOMMEND", "APPROVE", "REJECT"]);

export type Metrics = {
  closed: number;
  open: number;
  closedWithinSla: number | null;
  openOverdue: number;
  medianDaysToDecision: number | null;
  medianDaysInStage: Record<(typeof STAGES)[number], number | null>;
  returnRate: number | null;
  aiAssistedShare: number | null;
  aiKeptShare: number | null;
  medianAiEdit: number | null;
};

export function computeMetrics(apps: Application[], events: WorkflowEvent[], now: Date): Metrics {
  const closedApps = apps.filter((a) => isClosed(a.status));
  const openApps = apps.filter((a) => !isClosed(a.status));
  const byApp = Map.groupBy(events, (e) => e.applicationId);

  const decidedAt = (a: Application) =>
    byApp.get(a.id)!.findLast((e) => e.action === "APPROVE" || e.action === "REJECT")!.at;
  const decisionDays = closedApps.map((a) => (Date.parse(decidedAt(a)) - Date.parse(a.submittedAt)) / DAY_MS);
  const withinSla = closedApps.filter((a) => daysLeft(a.dueAt, new Date(decidedAt(a))) >= 0).length;

  const stageDurations: Record<Status, number[]> = { LEKHPAL: [], RI: [], TEHSILDAR: [], WITH_APPLICANT: [], APPROVED: [], REJECTED: [] };
  for (const list of byApp.values()) {
    list.forEach((e, i) => {
      // A file still sitting in a stage counts with its age so far, so a stuck file shows up in the median.
      const left = list[i + 1]?.at ?? (isClosed(e.to) ? null : now.toISOString());
      if (left) stageDurations[e.to].push((Date.parse(left) - Date.parse(e.at)) / DAY_MS);
    });
  }

  const stageActions = events.filter((e) => STAGE_ACTIONS.has(e.action));
  const traced = stageActions.flatMap((e) => (e.ai ? [e.ai] : []));
  const share = (n: number, d: number) => (d === 0 ? null : n / d);

  return {
    closed: closedApps.length,
    open: openApps.length,
    closedWithinSla: share(withinSla, closedApps.length),
    openOverdue: openApps.filter((a) => daysLeft(a.dueAt, now) < 0).length,
    medianDaysToDecision: median(decisionDays),
    medianDaysInStage: {
      LEKHPAL: median(stageDurations.LEKHPAL),
      RI: median(stageDurations.RI),
      TEHSILDAR: median(stageDurations.TEHSILDAR),
    },
    returnRate: share(apps.filter((a) => a.returnCount > 0).length, apps.length),
    aiAssistedShare: share(traced.length, stageActions.length),
    aiKeptShare: share(traced.filter((t) => editRatio(t.draft, t.final) < 0.1).length, traced.length),
    medianAiEdit: median(traced.map((t) => editRatio(t.draft, t.final))),
  };
}

import "server-only";
import { getDb } from "./db";
import { writeApplication, writeEvent } from "./sql";
import { applyAction, TransitionError } from "@/domain/workflow";
import type { Action, AiTrace, Application, User, WorkflowEvent } from "@/domain/types";

type EventRow = {
  id: number;
  application_id: string;
  at: string;
  actor_name: string;
  actor_role: WorkflowEvent["actorRole"];
  action: WorkflowEvent["action"];
  from_status: WorkflowEvent["from"];
  to_status: WorkflowEvent["to"];
  note: string;
  ai_draft: string | null;
  ai_final: string | null;
};

const toEvent = (r: EventRow): WorkflowEvent => ({
  id: r.id,
  applicationId: r.application_id,
  at: r.at,
  actorName: r.actor_name,
  actorRole: r.actor_role,
  action: r.action,
  from: r.from_status,
  to: r.to_status,
  note: r.note,
  ai: r.ai_draft !== null && r.ai_final !== null ? { draft: r.ai_draft, final: r.ai_final } : null,
});

export function listApplications(): Application[] {
  const rows = getDb().prepare("SELECT data FROM applications").all() as { data: string }[];
  return rows.map((r) => JSON.parse(r.data) as Application);
}

export function getApplication(id: string): Application | null {
  const row = getDb().prepare("SELECT data FROM applications WHERE id = ?").get(id) as { data: string } | undefined;
  return row ? (JSON.parse(row.data) as Application) : null;
}

export function listEvents(applicationId?: string): WorkflowEvent[] {
  const rows = applicationId
    ? getDb().prepare("SELECT * FROM events WHERE application_id = ? ORDER BY id").all(applicationId)
    : getDb().prepare("SELECT * FROM events ORDER BY id").all();
  return (rows as EventRow[]).map(toEvent);
}

/**
 * The one write path for the workflow. The file is re-read inside the transaction, so a double submit
 * or a stale form is refused by the state machine instead of recording a second move.
 */
export function transition(
  id: string,
  user: User,
  action: Action,
  note: string,
  ai: AiTrace | null,
  now = new Date().toISOString(),
): Application {
  return getDb().transaction(() => {
    const app = getApplication(id);
    if (!app) throw new TransitionError(`No application ${id}`);
    const next = applyAction(app, user.role, action);
    writeApplication(getDb(), next);
    writeEvent(getDb(), { applicationId: id, at: now, actorName: user.name, actorRole: user.role, action: action.type, from: app.status, to: next.status, note, ai });
    return next;
  })();
}

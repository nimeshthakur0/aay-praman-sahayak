import type Database from "better-sqlite3";
import type { Application, WorkflowEvent } from "@/domain/types";

export function writeEvent(db: Database.Database, e: Omit<WorkflowEvent, "id">) {
  db.prepare(
    `INSERT INTO events (application_id, at, actor_name, actor_role, action, from_status, to_status, note, ai_draft, ai_final)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
  ).run(e.applicationId, e.at, e.actorName, e.actorRole, e.action, e.from, e.to, e.note, e.ai?.draft ?? null, e.ai?.final ?? null);
}

export function writeApplication(db: Database.Database, app: Application) {
  db.prepare("INSERT INTO applications (id, data) VALUES (?, ?) ON CONFLICT(id) DO UPDATE SET data = excluded.data").run(
    app.id,
    JSON.stringify(app),
  );
}

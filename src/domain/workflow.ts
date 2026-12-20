import type { Action, ActionType, Application, Role, Status } from "./types";

type Rule = { from: Status; role: Role; to: readonly Status[] };

/**
 * The whole process, one row per (action, stage). Anything not in this table is refused.
 * When `to` lists more than one status, the action itself names the target (RETURN).
 */
const RULES: Record<ActionType, readonly Rule[]> = {
  FORWARD_REPORT: [{ from: "LEKHPAL", role: "LEKHPAL", to: ["RI"] }],
  QUERY_APPLICANT: [{ from: "LEKHPAL", role: "LEKHPAL", to: ["WITH_APPLICANT"] }],
  APPLICANT_RESUBMITTED: [{ from: "WITH_APPLICANT", role: "LEKHPAL", to: ["LEKHPAL"] }],
  RECOMMEND: [{ from: "RI", role: "RI", to: ["TEHSILDAR"] }],
  RETURN: [
    { from: "RI", role: "RI", to: ["LEKHPAL"] },
    { from: "TEHSILDAR", role: "TEHSILDAR", to: ["LEKHPAL", "RI"] },
  ],
  APPROVE: [{ from: "TEHSILDAR", role: "TEHSILDAR", to: ["APPROVED"] }],
  REJECT: [{ from: "TEHSILDAR", role: "TEHSILDAR", to: ["REJECTED"] }],
};

export const STAGES = ["LEKHPAL", "RI", "TEHSILDAR"] as const satisfies readonly Status[];

export const STAGE_OWNER: Partial<Record<Status, Role>> = {
  LEKHPAL: "LEKHPAL",
  WITH_APPLICANT: "LEKHPAL",
  RI: "RI",
  TEHSILDAR: "TEHSILDAR",
};

export const isClosed = (status: Status) => status === "APPROVED" || status === "REJECTED";

const ruleFor = (status: Status, role: Role, type: ActionType) =>
  RULES[type].find((r) => r.from === status && r.role === role);

export function returnTargets(status: Status, role: Role): readonly Status[] {
  return ruleFor(status, role, "RETURN")?.to ?? [];
}

export class TransitionError extends Error {}

/** Pure: the status after the action, or a TransitionError if this role may not take it now. */
export function nextStatus(status: Status, role: Role, action: Action): Status {
  const rule = ruleFor(status, role, action.type);
  if (!rule) throw new TransitionError(`${role} cannot ${action.type} from ${status}`);
  const target = action.type === "RETURN" ? action.to : rule.to[0];
  if (!target || !rule.to.includes(target)) {
    throw new TransitionError(`${role} cannot ${action.type} to ${String(target)}`);
  }
  return target;
}

/** Pure: the application after the action, with the stage's payload recorded on it. */
export function applyAction(app: Application, role: Role, action: Action): Application {
  const next: Application = { ...app, status: nextStatus(app.status, role, action) };
  switch (action.type) {
    case "FORWARD_REPORT":
      return { ...next, lekhpalReport: action.report };
    case "RECOMMEND":
      return { ...next, riRecommendation: action.recommendation };
    case "RETURN":
      // The earlier recommendation stays in the event history; the returned file is judged afresh.
      return { ...next, returnCount: app.returnCount + 1, riRecommendation: null };
    case "APPROVE":
      return {
        ...next,
        decision: { outcome: "APPROVED", certifiedIncome: action.certifiedIncome, orderText: action.orderText },
      };
    case "REJECT":
      return { ...next, decision: { outcome: "REJECTED", certifiedIncome: null, orderText: action.orderText } };
    case "QUERY_APPLICANT":
    case "APPLICANT_RESUBMITTED":
      return next;
  }
}

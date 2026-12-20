import { describe, expect, it } from "vitest";
import { applyAction, nextStatus, TransitionError } from "./workflow";
import { checkApplication, priority } from "./rules";
import { computeMetrics, editRatio } from "./metrics";
import type { Application, LekhpalReport, WorkflowEvent } from "./types";

const NOW = new Date("2026-12-20T10:00:00+05:30");

const base: Application = {
  id: "T-1",
  applicant: {
    name: "सीता देवी",
    relation: "पत्नी",
    relativeName: "रामलाल",
    age: 34,
    mobile: "9000000000",
    village: "मुबारकपुर",
    area: "RURAL",
    occupation: "मज़दूरी",
    familySize: 4,
    rationCard: "PATRA_GRIHASTHI",
  },
  purpose: "ADMISSION",
  neededBy: null,
  declaredIncome: [{ source: "WAGES", amount: 60_000 }],
  documents: [
    { kind: "SELF_DECLARATION" },
    { kind: "AADHAAR", nameOnDocument: "सीता देवी" },
    { kind: "PHOTO" },
    { kind: "RATION_CARD", nameOnDocument: "सीता देवी" },
  ],
  status: "LEKHPAL",
  submittedAt: "2026-12-10T10:00:00+05:30",
  dueAt: "2026-12-30T10:00:00+05:30",
  returnCount: 0,
  lekhpalReport: null,
  riRecommendation: null,
  decision: null,
};

const report: LekhpalReport = {
  visitedOn: "2026-12-18",
  verifiedIncome: [{ source: "WAGES", amount: 62_000 }],
  notes: "",
  reportText: "आख्या",
};

describe("workflow", () => {
  it("walks the happy path from Lekhpal to approval", () => {
    let app = applyAction(base, "LEKHPAL", { type: "FORWARD_REPORT", report });
    expect(app.status).toBe("RI");
    app = applyAction(app, "RI", { type: "RECOMMEND", recommendation: { recommend: "APPROVE", note: "ठीक" } });
    expect(app.status).toBe("TEHSILDAR");
    app = applyAction(app, "TEHSILDAR", { type: "APPROVE", certifiedIncome: 62_000, orderText: "स्वीकृत" });
    expect(app.status).toBe("APPROVED");
    expect(app.decision?.certifiedIncome).toBe(62_000);
  });

  it("only lets the owner of a stage act on it", () => {
    expect(() => nextStatus("LEKHPAL", "TEHSILDAR", { type: "APPROVE", certifiedIncome: 1, orderText: "" })).toThrow(
      TransitionError,
    );
    expect(() => nextStatus("RI", "LEKHPAL", { type: "RETURN", to: "LEKHPAL", reason: "x" })).toThrow(TransitionError);
  });

  it("lets the Tehsildar return to either earlier stage but the RI only to the Lekhpal", () => {
    expect(nextStatus("TEHSILDAR", "TEHSILDAR", { type: "RETURN", to: "LEKHPAL", reason: "x" })).toBe("LEKHPAL");
    expect(nextStatus("TEHSILDAR", "TEHSILDAR", { type: "RETURN", to: "RI", reason: "x" })).toBe("RI");
    expect(() => nextStatus("RI", "RI", { type: "RETURN", to: "RI", reason: "x" })).toThrow(TransitionError);
  });

  it("counts a return and clears the old recommendation so the file is judged afresh", () => {
    const atTehsildar: Application = { ...base, status: "TEHSILDAR", riRecommendation: { recommend: "APPROVE", note: "ठीक" } };
    const returned = applyAction(atTehsildar, "TEHSILDAR", { type: "RETURN", to: "LEKHPAL", reason: "x" });
    expect(returned.returnCount).toBe(1);
    expect(returned.riRecommendation).toBeNull();
  });

  it("does not count a document query as a return", () => {
    expect(applyAction(base, "LEKHPAL", { type: "QUERY_APPLICANT", reason: "राशन कार्ड" }).returnCount).toBe(0);
  });

  it("refuses any move on a closed file", () => {
    const reject = { type: "REJECT" as const, orderText: "x" };
    expect(() => nextStatus("APPROVED", "TEHSILDAR", reject)).toThrow(TransitionError);
    expect(() => nextStatus("REJECTED", "TEHSILDAR", reject)).toThrow(TransitionError);
  });
});

describe("checks", () => {
  it("passes a complete, consistent application", () => {
    expect(checkApplication(base)).toEqual([]);
  });

  it("flags a missing khatauni when farm income is declared", () => {
    const app = { ...base, declaredIncome: [{ source: "AGRICULTURE" as const, amount: 40_000 }] };
    expect(checkApplication(app).map((f) => f.code)).toContain("MISSING_DOCS");
  });

  it("flags a name that differs across documents but ignores spacing", () => {
    const nukta = { ...base, documents: [...base.documents.slice(0, 3), { kind: "RATION_CARD" as const, nameOnDocument: "सीता  देवी" }] };
    expect(checkApplication(nukta)).toEqual([]);
    const other = { ...base, documents: [...base.documents.slice(0, 3), { kind: "RATION_CARD" as const, nameOnDocument: "सीमा देवी" }] };
    expect(checkApplication(other).map((f) => f.code)).toContain("NAME_MISMATCH_RATION_CARD");
  });

  it("flags verified income far from declared income", () => {
    const app = { ...base, lekhpalReport: { ...report, verifiedIncome: [{ source: "WAGES" as const, amount: 120_000 }] } };
    expect(checkApplication(app).find((f) => f.code === "VERIFIED_VS_DECLARED")?.severity).toBe("high");
  });

  it("flags income near the old age pension limit for rural applicants", () => {
    const app = { ...base, purpose: "OLD_AGE_PENSION" as const, declaredIncome: [{ source: "WAGES" as const, amount: 44_000 }] };
    expect(checkApplication(app).map((f) => f.code)).toContain("NEAR_LIMIT");
  });
});

describe("priority", () => {
  it("puts overdue files above files with time left", () => {
    const overdue = priority({ ...base, dueAt: "2026-12-17T10:00:00+05:30" }, NOW);
    expect(overdue.daysLeft).toBe(-3);
    expect(overdue.score).toBeGreaterThan(priority(base, NOW).score);
  });

  it("ranks an applicant deadline three days out above a returned file with a week left", () => {
    const deadline = priority({ ...base, neededBy: "2026-12-23T17:00:00+05:30" }, NOW);
    const returned = priority({ ...base, dueAt: "2026-12-26T10:00:00+05:30", returnCount: 1 }, NOW);
    expect(deadline.score).toBeGreaterThan(returned.score);
    expect(deadline.reasons[0]).toContain("तक चाहिए");
  });

  it("raises a file the applicant needs soon", () => {
    const urgent = priority({ ...base, neededBy: "2026-12-24T00:00:00+05:30" }, NOW);
    expect(urgent.score).toBeGreaterThan(priority(base, NOW).score);
  });
});

describe("editRatio", () => {
  it("is 0 for an untouched draft and grows with the edit", () => {
    expect(editRatio("आख्या सादर प्रेषित", "आख्या सादर प्रेषित")).toBe(0);
    expect(editRatio("abcd", "abcx")).toBeCloseTo(0.25);
    expect(editRatio("abcd", "wxyz")).toBe(1);
  });
});

describe("computeMetrics", () => {
  const ev = (at: string, action: WorkflowEvent["action"], to: WorkflowEvent["to"], ai: WorkflowEvent["ai"] = null): WorkflowEvent => ({
    id: 0, applicationId: base.id, at, actorName: "x", actorRole: "SYSTEM", action, from: null, to, note: "", ai,
  });

  it("counts a decision on the due date as within the time limit", () => {
    const decided: Application = { ...base, status: "APPROVED", dueAt: "2026-12-23T10:00:00+05:30" };
    const events = [ev("2026-12-03T10:00:00+05:30", "SUBMITTED", "LEKHPAL"), ev("2026-12-23T17:00:00+05:30", "APPROVE", "APPROVED")];
    expect(computeMetrics([decided], events, NOW).closedWithinSla).toBe(1);
  });

  it("counts a file still waiting in a stage toward that stage's time", () => {
    const events = [ev("2026-12-10T10:00:00+05:30", "SUBMITTED", "LEKHPAL")];
    expect(computeMetrics([base], events, NOW).medianDaysInStage.LEKHPAL).toBe(10);
  });

  it("measures how much officers changed AI drafts", () => {
    const events = [
      ev("2026-12-10T10:00:00+05:30", "SUBMITTED", "LEKHPAL"),
      ev("2026-12-11T10:00:00+05:30", "FORWARD_REPORT", "RI", { draft: "abcd", final: "abcd" }),
      ev("2026-12-12T10:00:00+05:30", "RECOMMEND", "TEHSILDAR", { draft: "abcd", final: "wxyz" }),
    ];
    const m = computeMetrics([{ ...base, status: "TEHSILDAR" }], events, NOW);
    expect(m.aiAssistedShare).toBe(1);
    expect(m.aiKeptShare).toBe(0.5);
  });
});

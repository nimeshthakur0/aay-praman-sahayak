import { describe, expect, it } from "vitest";
import { parseActionForm } from "./forms";
import { REASON_PLACEHOLDER } from "./drafts";

const report = (over: Record<string, string> = {}) =>
  parseActionForm({
    type: "FORWARD_REPORT",
    visitedOn: "2026-12-01",
    income: JSON.stringify([{ source: "WAGES", amount: 60000 }]),
    text: "आख्या",
    ...over,
  });

describe("parseActionForm", () => {
  it("turns a report form into a FORWARD_REPORT action", () => {
    const r = report();
    expect(r.ok && r.action.type === "FORWARD_REPORT" && r.action.report.verifiedIncome).toEqual([{ source: "WAGES", amount: 60000 }]);
  });

  it("rejects a malformed or future visit date", () => {
    expect(report({ visitedOn: "x" }).ok).toBe(false);
    expect(report({ visitedOn: "2999-01-01" }).ok).toBe(false);
  });

  it("rejects a report with no income and junk income JSON", () => {
    expect(report({ income: "[]" }).ok).toBe(false);
    expect(report({ income: "{not json" }).ok).toBe(false);
  });

  it("reads Devanagari digits and Indian grouping in the certified income", () => {
    const r = parseActionForm({ type: "APPROVE", certifiedIncome: "₹६२,०००", text: "आदेश" });
    expect(r.ok && r.action.type === "APPROVE" && r.action.certifiedIncome).toBe(62000);
  });

  it("refuses to certify an empty or zero income", () => {
    expect(parseActionForm({ type: "APPROVE", certifiedIncome: "", text: "आदेश" }).ok).toBe(false);
    expect(parseActionForm({ type: "APPROVE", certifiedIncome: "0", text: "आदेश" }).ok).toBe(false);
  });

  it("refuses an order that still holds the reason placeholder", () => {
    expect(parseActionForm({ type: "REJECT", text: `कारण: ${REASON_PLACEHOLDER}` }).ok).toBe(false);
  });

  it("records the AI draft next to the submitted text", () => {
    const r = parseActionForm({ type: "REJECT", text: "अंतिम", aiDraft: "मसौदा" });
    expect(r.ok && r.ai).toEqual({ draft: "मसौदा", final: "अंतिम" });
  });
});

import { z } from "zod";
import { REASON_PLACEHOLDER } from "./drafts";
import { latinDigits } from "./labels";
import { INCOME_SOURCES, type Action, type AiTrace } from "./types";

/** Form fields → a domain Action. This is the boundary; past it, the types are trusted. */

const MAX_TEXT = 5_000;
const MAX_INCOME = 100_00_00_000;

const text = z
  .string()
  .trim()
  .min(1, "यह खाना भरना ज़रूरी है")
  .max(MAX_TEXT, "पाठ बहुत लंबा है")
  .refine((s) => !s.includes(REASON_PLACEHOLDER), `मसौदे में ${REASON_PLACEHOLDER} की जगह असली कारण लिखें`);

const rupees = z.preprocess(
  (v) => (typeof v === "string" ? latinDigits(v).replace(/[,\s₹]/g, "") : v),
  z.coerce.number().int("राशि पूरे रुपयों में भरें").max(MAX_INCOME, "राशि सही भरें"),
);

const incomeLines = z
  .array(z.object({ source: z.enum(INCOME_SOURCES), amount: rupees.pipe(z.number().min(0)) }))
  .max(20)
  .transform((lines) => lines.filter((l) => l.amount > 0));

const today = () => new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" });
const visitDate = z.iso.date("जाँच की तिथि सही भरें").refine((d) => d <= today(), "जाँच की तिथि भविष्य की नहीं हो सकती");

const json = (s: string): unknown => {
  try {
    return JSON.parse(s);
  } catch {
    return null;
  }
};

export const ReportInputSchema = z.object({
  visitedOn: visitDate,
  notes: z.string().max(MAX_TEXT),
  verifiedIncome: incomeLines,
});

const ActionForm = z.discriminatedUnion("type", [
  z.object({
    type: z.literal("FORWARD_REPORT"),
    visitedOn: visitDate,
    income: z
      .string()
      .transform(json)
      .pipe(incomeLines.refine((lines) => lines.length > 0, "कम से कम एक आय स्रोत भरें")),
    notes: z.string().max(MAX_TEXT).default(""),
    text,
  }),
  z.object({ type: z.literal("QUERY_APPLICANT"), text }),
  z.object({ type: z.literal("APPLICANT_RESUBMITTED"), text }),
  z.object({ type: z.literal("RECOMMEND"), recommend: z.enum(["APPROVE", "REJECT"], "संस्तुति चुनें"), text }),
  z.object({ type: z.literal("RETURN"), to: z.enum(["LEKHPAL", "RI"]), text }),
  z.object({ type: z.literal("APPROVE"), certifiedIncome: rupees.pipe(z.number().positive("प्रमाणित आय भरें")), text }),
  z.object({ type: z.literal("REJECT"), text }),
]);

type Parsed = z.infer<typeof ActionForm>;

function toAction(f: Parsed): { action: Action; note: string } {
  switch (f.type) {
    case "FORWARD_REPORT":
      return {
        action: { type: f.type, report: { visitedOn: f.visitedOn, verifiedIncome: f.income, notes: f.notes, reportText: f.text } },
        note: "स्थलीय जाँच पूर्ण",
      };
    case "QUERY_APPLICANT":
      return { action: { type: f.type, reason: f.text }, note: f.text };
    case "APPLICANT_RESUBMITTED":
      return { action: { type: f.type, note: f.text }, note: f.text };
    case "RECOMMEND":
      return {
        action: { type: f.type, recommendation: { recommend: f.recommend, note: f.text } },
        note: f.recommend === "APPROVE" ? "स्वीकृति की संस्तुति" : "अस्वीकृति की संस्तुति",
      };
    case "RETURN":
      return { action: { type: f.type, to: f.to, reason: f.text }, note: f.text };
    case "APPROVE":
      return { action: { type: f.type, certifiedIncome: f.certifiedIncome, orderText: f.text }, note: "" };
    case "REJECT":
      return { action: { type: f.type, orderText: f.text }, note: "" };
  }
}

export type ParsedForm = { ok: true; action: Action; note: string; ai: AiTrace | null } | { ok: false; error: string };

export function parseActionForm(fields: Record<string, unknown>): ParsedForm {
  const parsed = ActionForm.safeParse(fields);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? "फ़ॉर्म अधूरा है" };
  const draft = typeof fields.aiDraft === "string" ? fields.aiDraft.slice(0, MAX_TEXT) : "";
  return { ok: true, ...toAction(parsed.data), ai: draft ? { draft, final: parsed.data.text } : null };
}

import "server-only";
import Anthropic from "@anthropic-ai/sdk";
import { zodOutputFormat } from "@anthropic-ai/sdk/helpers/zod";
import { z } from "zod";
import { applicantMessageDraft, applicantRef, approveOrderDraft, REASON_PLACEHOLDER, rejectOrderDraft, reportDraft, riNoteDraft } from "@/domain/drafts";
import type { ReportInputSchema } from "@/domain/forms";
import { ACTION_LABEL, AREA_LABEL, DOC_LABEL, formatDate, formatRupees, PURPOSE_LABEL, RATION_LABEL, ROLE_LABEL, SOURCE_LABEL } from "@/domain/labels";
import { checkApplication, effectiveIncome, purposeLimit, total } from "@/domain/rules";
import type { Application, WorkflowEvent } from "@/domain/types";

export const AI_MODEL = "claude-haiku-5-5";

const SYSTEM = `You assist revenue officers in an Uttar Pradesh tehsil who process income certificate (आय प्रमाण पत्र) applications.
The chain is Lekhpal (field verification and report) → Revenue Inspector (review and recommendation) → Tehsildar (decision).
Write every field in clear, simple official Hindi (Devanagari), the register a tehsil uses in its files. Use ₹ amounts with Indian digit grouping.
Use only the facts given. Never invent a name, amount, date, document or finding. If something is unknown, say it needs checking.
You never decide. The officer decides; you prepare what helps them decide faster and more carefully.
Keep each list item to one short sentence a field worker can read on a phone.`;

const VisitBrief = z.object({
  summary: z.string().describe("Two sentences: who is applying, for what, and the declared income"),
  checks: z.array(z.string()).describe("What the Lekhpal should verify on the ground, most important first, 3 to 6 items"),
  questions: z.array(z.string()).describe("Questions to ask the family or neighbours, 2 to 4 items"),
  applicantMessage: z.string().nullable().describe("SMS to the applicant listing missing documents, or null if none are missing"),
});

const ReportDraft = z.object({
  reportText: z.string().describe("The Lekhpal's आख्या: one formal paragraph ending with 'आख्या सादर प्रेषित।'"),
});

const RiReview = z.object({
  summary: z.string().describe("Two sentences on what the Lekhpal found"),
  concerns: z.array(z.string()).describe("Points the Revenue Inspector should look at before recommending; empty if none"),
  note: z.string().describe("A draft recommendation note in the RI's voice; neutral if concerns are open"),
});

const DecisionDraft = z.object({
  brief: z.string().describe("Three sentences for the Tehsildar: the case, the verified income, and any open concern"),
  approveOrder: z.string().describe("The order text if the Tehsildar approves, certifying the verified income"),
  rejectOrder: z.string().describe("The order text if the Tehsildar rejects, with a specific reason drawn from the facts"),
});

export type AssistOutputs = {
  VISIT_BRIEF: z.infer<typeof VisitBrief>;
  DRAFT_REPORT: z.infer<typeof ReportDraft>;
  RI_REVIEW: z.infer<typeof RiReview>;
  DECISION: z.infer<typeof DecisionDraft>;
};
export type AssistKind = keyof AssistOutputs;

export type ReportInput = z.infer<typeof ReportInputSchema>;

type Ctx = { app: Application; events: WorkflowEvent[]; report?: ReportInput };

type Assist<K extends AssistKind> = {
  schema: z.ZodType<AssistOutputs[K]>;
  task: (ctx: Ctx) => string;
  fallback: (ctx: Ctx) => AssistOutputs[K];
};

const verifiedTotal = (app: Application) => total(effectiveIncome(app));

const ASSISTS: { [K in AssistKind]: Assist<K> } = {
  VISIT_BRIEF: {
    schema: VisitBrief,
    task: () =>
      "The Lekhpal is about to visit this family. Prepare a short brief: what to check on the ground (start with the automatic flags), what to ask, and an SMS for the applicant if documents are missing.",
    fallback: ({ app }) => ({
      summary: `${applicantRef(app)} ने ${PURPOSE_LABEL[app.purpose]} हेतु आवेदन किया है। घोषित वार्षिक आय ${formatRupees(total(app.declaredIncome))}।`,
      checks: [
        ...checkApplication(app).map((f) => f.message),
        "परिवार के सभी कमाने वाले सदस्यों की आय जोड़ें",
        "खतौनी/भूमि और पशुधन से आय का आकलन करें",
      ],
      questions: ["परिवार में कौन-कौन कमाता है और कितना?", "क्या कोई दुकान, वाहन या किराये की आय है?"],
      applicantMessage: applicantMessageDraft(app),
    }),
  },
  DRAFT_REPORT: {
    schema: ReportDraft,
    task: ({ report }) =>
      `Write the Lekhpal's formal report (आख्या) from these field findings. Visit date: ${report ? formatDate(report.visitedOn) : ""}. ` +
      `Verified income: ${JSON.stringify(report?.verifiedIncome.map((l) => ({ स्रोत: SOURCE_LABEL[l.source], राशि: l.amount })))}. ` +
      `Total verified: ${formatRupees(total(report?.verifiedIncome ?? []))}. The Lekhpal's rough notes (may be spoken, informal): "${report?.notes ?? ""}". ` +
      "Include every fact from the notes that bears on income or residence, and the total. Do not add facts that are not given.",
    fallback: ({ app, report }) => ({
      reportText: reportDraft(app, report?.verifiedIncome ?? app.declaredIncome, report?.visitedOn ?? new Date().toISOString(), report?.notes ?? ""),
    }),
  },
  RI_REVIEW: {
    schema: RiReview,
    task: () =>
      "The Revenue Inspector is reviewing the Lekhpal's report. Summarise it, list what needs a second look (gaps between declared and verified income, unexplained sources, document mismatches, earlier returns), and draft a recommendation note. Keep the note to verified facts and open points. Do not recommend approval or rejection and do not say who decides; the RI adds that separately.",
    fallback: ({ app }) => ({
      summary: `लेखपाल ने परिवार की वार्षिक आय ${formatRupees(verifiedTotal(app))} सत्यापित की है (घोषित ${formatRupees(total(app.declaredIncome))})।`,
      concerns: checkApplication(app).map((f) => f.message),
      note: riNoteDraft(app),
    }),
  },
  DECISION: {
    schema: DecisionDraft,
    task: () =>
      "The Tehsildar will decide. Give a short brief and draft both possible orders so the Tehsildar can choose. The approval order must certify the Lekhpal's verified income and nothing else: never mention a scheme limit or whether the applicant is eligible for a scheme. " +
      `The rejection order must name a concrete reason from the facts, such as non-residence or a missing or unsigned document; if no such reason exists, put ${REASON_PLACEHOLDER} where the reason goes so the Tehsildar must write it.`,
    fallback: ({ app }) => ({
      brief: `${applicantRef(app)}। सत्यापित वार्षिक आय ${formatRupees(verifiedTotal(app))}। राजस्व निरीक्षक की संस्तुति: ${app.riRecommendation?.recommend === "REJECT" ? "अस्वीकृति" : "स्वीकृति"}।`,
      approveOrder: approveOrderDraft(app, verifiedTotal(app)),
      rejectOrder: rejectOrderDraft(app, app.riRecommendation?.recommend === "REJECT" ? app.riRecommendation.note : REASON_PLACEHOLDER),
    }),
  },
};

/** The file as the model sees it: facts in Hindi labels, plus the rule engine's flags and the file's history. */
function facts({ app, events }: Ctx) {
  return {
    आवेदन_संख्या: app.id,
    आवेदक: applicantRef(app),
    आयु: app.applicant.age,
    व्यवसाय: app.applicant.occupation,
    परिवार_के_सदस्य: app.applicant.familySize,
    क्षेत्र: AREA_LABEL[app.applicant.area],
    राशन_कार्ड: RATION_LABEL[app.applicant.rationCard],
    प्रयोजन: PURPOSE_LABEL[app.purpose],
    प्रयोजन_की_आय_सीमा: purposeLimit(app.purpose, app.applicant.area),
    घोषित_आय: app.declaredIncome.map((l) => ({ स्रोत: SOURCE_LABEL[l.source], राशि: l.amount })),
    घोषित_कुल: total(app.declaredIncome),
    संलग्न_दस्तावेज़: app.documents.map((d) => ({
      प्रकार: DOC_LABEL[d.kind],
      नाम: d.nameOnDocument,
      भूमि_हेक्टेयर: d.landHectares,
    })),
    स्वचालित_जाँच_बिंदु: checkApplication(app).map((f) => f.message),
    लेखपाल_आख्या: app.lekhpalReport && {
      सत्यापित_आय: app.lekhpalReport.verifiedIncome.map((l) => ({ स्रोत: SOURCE_LABEL[l.source], राशि: l.amount })),
      सत्यापित_कुल: total(app.lekhpalReport.verifiedIncome),
      टिप्पणी: app.lekhpalReport.notes,
      आख्या: app.lekhpalReport.reportText,
    },
    राजस्व_निरीक्षक_संस्तुति: app.riRecommendation && {
      संस्तुति: app.riRecommendation.recommend === "APPROVE" ? "स्वीकृति" : "अस्वीकृति",
      टिप्पणी: app.riRecommendation.note,
    },
    इतिहास: events.map((e) => `${ROLE_LABEL[e.actorRole]}: ${ACTION_LABEL[e.action]}${e.note ? ` – ${e.note}` : ""}`),
  };
}

const client = process.env.ANTHROPIC_API_KEY ? new Anthropic({ timeout: 30_000, maxRetries: 1 }) : null;

export type AssistResult<K extends AssistKind> = { source: "claude" | "rules"; output: AssistOutputs[K] };

export async function assist<K extends AssistKind>(kind: K, ctx: Ctx): Promise<AssistResult<K>> {
  const spec = ASSISTS[kind] as Assist<K>;
  const fallback = (): AssistResult<K> => ({ source: "rules", output: spec.fallback(ctx) });
  if (!client) return fallback();
  try {
    const response = await client.messages.parse({
      model: AI_MODEL,
      max_tokens: 4000,
      output_config: { effort: "low", format: zodOutputFormat(spec.schema) },
      system: SYSTEM,
      messages: [
        {
          role: "user",
          content: `<file>\n${JSON.stringify(facts(ctx), null, 1)}\n</file>\n\n${spec.task(ctx)}`,
        },
      ],
    });
    if (!response.parsed_output) return fallback();
    return { source: "claude", output: response.parsed_output };
  } catch (error) {
    // Network, API, refusal and unparseable output all surface as AnthropicError. The officer still gets a draft.
    if (!(error instanceof Anthropic.AnthropicError)) throw error;
    console.error(`AI ${kind} failed: ${error.message}`);
    return fallback();
  }
}

import { DOC_LABEL, formatDate, formatRupees, SOURCE_LABEL } from "./labels";
import { effectiveIncome, requiredDocuments, total } from "./rules";
import type { Application, IncomeLine } from "./types";

/** Template drafts in office Hindi. They seed the demo history and stand in when the AI is unavailable. */

const TITLE = { पुत्र: "श्री", पत्नी: "श्रीमती", पुत्री: "कुमारी" } as const;

/** "श्रीमती सीता देवी पत्नी श्री रामलाल, निवासी ग्राम मुबारकपुर". No title when the name already carries one. */
export const applicantRef = (app: Application) => {
  const { name, relation, relativeName, village } = app.applicant;
  const titled = /(देवी|कुमारी)$/.test(name) ? name : `${TITLE[relation]} ${name}`;
  return `${titled} ${relation} श्री ${relativeName}, निवासी ग्राम ${village}`;
};

/** Drops a trailing danda or full stop so a sentence pasted into a template ends with exactly one. */
export const clause = (s: string) => s.trim().replace(/[।.\s]+$/u, "");

const sourcesSentence = (lines: readonly IncomeLine[]) =>
  lines
    .filter((l) => l.amount > 0)
    .map((l) => `${SOURCE_LABEL[l.source]} ${formatRupees(l.amount)}`)
    .join(", ");

export function reportDraft(app: Application, verified: readonly IncomeLine[], visitedOn: string, notes: string): string {
  const fact = clause(notes);
  const extra = fact ? ` स्थल पर ज्ञात अन्य तथ्य: ${fact}।` : "";
  return (
    `${applicantRef(app)} के आय प्रमाण पत्र हेतु प्राप्त आवेदन की जाँच दिनांक ${formatDate(visitedOn)} को ` +
    `स्थलीय निरीक्षण एवं ग्रामवासियों से पूछताछ द्वारा की गई। परिवार में कुल ${app.applicant.familySize} सदस्य हैं। ` +
    `आय के स्रोत: ${sourcesSentence(verified)}। समस्त स्रोतों से परिवार की कुल वार्षिक आय ${formatRupees(total(verified))} पाई गई।` +
    `${extra} आख्या सादर प्रेषित।`
  );
}

/** Neutral on purpose: the RI picks approve or reject separately, and one note serves both. */
export function riNoteDraft(app: Application): string {
  return (
    `लेखपाल की आख्या एवं संलग्न अभिलेखों का अवलोकन किया गया। आवेदक के परिवार की सत्यापित वार्षिक आय ` +
    `${formatRupees(total(effectiveIncome(app)))} है। आवश्यक कार्यवाही हेतु आख्या सहित प्रेषित।`
  );
}

export function approveOrderDraft(app: Application, income: number): string {
  return (
    `लेखपाल की आख्या एवं राजस्व निरीक्षक की संस्तुति के आधार पर प्रमाणित किया जाता है कि ${applicantRef(app)} ` +
    `के परिवार की समस्त स्रोतों से वार्षिक आय ${formatRupees(income)} है। आय प्रमाण पत्र जारी किया जाए।`
  );
}

export function rejectOrderDraft(app: Application, reason: string): string {
  return (
    `${applicantRef(app)} के आय प्रमाण पत्र हेतु प्रस्तुत आवेदन (संख्या ${app.id}) को इस कारण अस्वीकार किया जाता है: ` +
    `${clause(reason)}। आवेदक कमी दूर कर पुनः आवेदन कर सकते हैं।`
  );
}

export const REASON_PLACEHOLDER = "[कारण लिखें]";

export function applicantMessageDraft(app: Application): string | null {
  const present = new Set(app.documents.map((d) => d.kind));
  const missing = requiredDocuments(app).filter((k) => !present.has(k));
  if (missing.length === 0) return null;
  return (
    `नमस्ते ${app.applicant.name} जी, आपके आय प्रमाण पत्र आवेदन (सं. ${app.id}) में ये दस्तावेज़ संलग्न नहीं हैं: ` +
    `${missing.map((k) => DOC_LABEL[k]).join(", ")}। कृपया 7 दिन के भीतर नज़दीकी जन सेवा केंद्र पर जमा करें। – तहसील कार्यालय`
  );
}

import { DOC_LABEL, formatDate, formatRupees, PURPOSE_LABEL } from "./labels";
import type { Application, DocumentKind, IncomeLine, Purpose } from "./types";

/** Days the UP Janhit Guarantee Act schedule gives for an income certificate (secondary sources say 20). */
export const SLA_DAYS = 20;

/** Rough net farm income per hectare per year for a wheat-paddy holding. A prompt to look, not a finding. */
export const AGRI_NET_PER_HECTARE = 80_000;

/** Above this share of difference between declared and verified income, the officer should look twice. */
export const DISCREPANCY_RATIO = 0.2;

const NEAR_LIMIT_RATIO = 0.15;

/** Income ceilings the certificate is commonly used against. The certificate itself has no ceiling. */
export function purposeLimit(purpose: Purpose, area: "RURAL" | "URBAN"): number | null {
  switch (purpose) {
    case "OLD_AGE_PENSION":
      return area === "RURAL" ? 46_080 : 56_460;
    case "EWS":
      return 800_000;
    case "SCHOLARSHIP":
      return 200_000;
    case "ADMISSION":
    case "OTHER":
      return null;
  }
}

export const total = (lines: readonly IncomeLine[]) => lines.reduce((sum, l) => sum + l.amount, 0);

/** The income the file stands on: the Lekhpal's verified figures once they exist, the declaration before. */
export const effectiveIncome = (app: Application) => app.lekhpalReport?.verifiedIncome ?? app.declaredIncome;

export const amountOf = (lines: readonly IncomeLine[], source: IncomeLine["source"]) =>
  lines.filter((l) => l.source === source).reduce((sum, l) => sum + l.amount, 0);

export type Severity = "high" | "medium" | "low";
export type Flag = { code: string; severity: Severity; message: string };

export function requiredDocuments(app: Application): DocumentKind[] {
  const required: DocumentKind[] = ["SELF_DECLARATION", "AADHAAR", "PHOTO"];
  if (app.applicant.rationCard !== "NONE") required.push("RATION_CARD");
  if (amountOf(app.declaredIncome, "AGRICULTURE") > 0) required.push("KHATAUNI");
  if (amountOf(app.declaredIncome, "SALARY") > 0) required.push("SALARY_SLIP");
  if (amountOf(app.declaredIncome, "PENSION") > 0) required.push("PENSION_SLIP");
  return required;
}

const normalizeName = (s: string) => s.replace(/[\u093C\s.]/g, "").trim();

/** Deterministic checks a careful clerk would run. Every flag says what to look at, never what to decide. */
export function checkApplication(app: Application): Flag[] {
  const flags: Flag[] = [];
  const declared = total(app.declaredIncome);
  const present = new Set(app.documents.map((d) => d.kind));

  const missing = requiredDocuments(app).filter((k) => !present.has(k));
  if (missing.length > 0) {
    flags.push({ code: "MISSING_DOCS", severity: "high", message: `ज़रूरी दस्तावेज़ नहीं लगे: ${missing.map((k) => DOC_LABEL[k]).join(", ")}` });
  }

  for (const doc of app.documents) {
    if (doc.nameOnDocument && normalizeName(doc.nameOnDocument) !== normalizeName(app.applicant.name)) {
      flags.push({
        code: `NAME_MISMATCH_${doc.kind}`,
        severity: "medium",
        message: `${DOC_LABEL[doc.kind]} में नाम "${doc.nameOnDocument}" है, आवेदन में "${app.applicant.name}"`,
      });
    }
  }

  if (app.applicant.rationCard === "ANTYODAYA" && declared > 100_000) {
    flags.push({
      code: "RATION_VS_INCOME",
      severity: "medium",
      message: `अंत्योदय राशन कार्ड है, पर घोषित वार्षिक आय ${formatRupees(declared)} है`,
    });
  }

  const land = app.documents.find((d) => d.kind === "KHATAUNI")?.landHectares ?? 0;
  const declaredAgri = amountOf(app.declaredIncome, "AGRICULTURE");
  const expectedAgri = land * AGRI_NET_PER_HECTARE;
  if (land > 0 && expectedAgri > 2 * declaredAgri) {
    flags.push({
      code: "LAND_VS_AGRI",
      severity: "medium",
      message: `खतौनी में ${land} हे. भूमि; अनुमानित कृषि आय लगभग ${formatRupees(expectedAgri)}, घोषित ${formatRupees(declaredAgri)}`,
    });
  }

  const limit = purposeLimit(app.purpose, app.applicant.area);
  const basis = total(effectiveIncome(app));
  if (limit !== null && Math.abs(basis - limit) <= limit * NEAR_LIMIT_RATIO) {
    flags.push({
      code: "NEAR_LIMIT",
      severity: "medium",
      message: `आय ${formatRupees(basis)}, ${PURPOSE_LABEL[app.purpose]} की सीमा ${formatRupees(limit)} के निकट है`,
    });
  }

  if (app.lekhpalReport) {
    const verified = total(app.lekhpalReport.verifiedIncome);
    if (declared > 0 && Math.abs(verified - declared) / declared > DISCREPANCY_RATIO) {
      flags.push({
        code: "VERIFIED_VS_DECLARED",
        severity: "high",
        message: `घोषित आय ${formatRupees(declared)}, लेखपाल द्वारा सत्यापित ${formatRupees(verified)}`,
      });
    }
  }

  return flags;
}


export const DAY_MS = 86_400_000;

const IST_OFFSET_MS = 5.5 * 60 * 60 * 1000;
const istDay = (ms: number) => Math.floor((ms + IST_OFFSET_MS) / DAY_MS);

/** Calendar days in India, as an officer counts them: due on the 23rd, today the 20th, is 3 days. */
export const daysLeft = (dueAt: string, now: Date) => istDay(Date.parse(dueAt)) - istDay(now.getTime());

export type Priority = { score: number; daysLeft: number; reasons: string[] };

/**
 * Explainable ordering for the queue. The officer sees every input: days left as a badge, serious flags as
 * the flag chip, and the rest (applicant deadline, returned file) as reasons.
 */
export function priority(app: Application, now: Date): Priority {
  const left = daysLeft(app.dueAt, now);
  const reasons: string[] = [];
  let score = 0;

  if (left < 0) score += 100 + -left * 5;
  else if (left <= 3) score += 60;
  else if (left <= 7) score += 30;

  if (app.neededBy) {
    const neededIn = daysLeft(app.neededBy, now);
    if (neededIn <= 7) {
      score += neededIn <= 3 ? 55 : 35;
      reasons.push(`आवेदक को ${formatDate(app.neededBy)} तक चाहिए (${PURPOSE_LABEL[app.purpose]})`);
    }
  }

  if (app.returnCount > 0) {
    score += 15;
    reasons.push("वापस लौटा आवेदन");
  }

  score += 10 * checkApplication(app).filter((f) => f.severity === "high").length;

  return { score, daysLeft: left, reasons };
}

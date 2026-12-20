export type Role = "LEKHPAL" | "RI" | "TEHSILDAR";

export type Status = "LEKHPAL" | "RI" | "TEHSILDAR" | "WITH_APPLICANT" | "APPROVED" | "REJECTED";

export const INCOME_SOURCES = ["AGRICULTURE", "WAGES", "SALARY", "BUSINESS", "PENSION", "OTHER"] as const;
export type IncomeSource = (typeof INCOME_SOURCES)[number];

export type IncomeLine = { source: IncomeSource; amount: number };

export type Purpose = "SCHOLARSHIP" | "EWS" | "OLD_AGE_PENSION" | "ADMISSION" | "OTHER";

export type RationCard = "ANTYODAYA" | "PATRA_GRIHASTHI" | "NONE";

export type DocumentKind =
  | "SELF_DECLARATION"
  | "AADHAAR"
  | "RATION_CARD"
  | "PHOTO"
  | "KHATAUNI"
  | "SALARY_SLIP"
  | "PENSION_SLIP";

export type DocumentRecord = {
  kind: DocumentKind;
  /** Fields read off the scanned document at the Jan Seva Kendra. */
  nameOnDocument?: string;
  landHectares?: number;
};

export type Applicant = {
  name: string;
  relation: "पुत्र" | "पुत्री" | "पत्नी";
  relativeName: string;
  age: number;
  mobile: string;
  village: string;
  area: "RURAL" | "URBAN";
  occupation: string;
  familySize: number;
  rationCard: RationCard;
};

export type LekhpalReport = {
  visitedOn: string;
  verifiedIncome: IncomeLine[];
  notes: string;
  reportText: string;
};

export type RiRecommendation = {
  recommend: "APPROVE" | "REJECT";
  note: string;
};

export type Decision = {
  outcome: "APPROVED" | "REJECTED";
  certifiedIncome: number | null;
  orderText: string;
};

export type Application = {
  id: string;
  applicant: Applicant;
  purpose: Purpose;
  neededBy: string | null;
  declaredIncome: IncomeLine[];
  documents: DocumentRecord[];
  status: Status;
  submittedAt: string;
  dueAt: string;
  returnCount: number;
  lekhpalReport: LekhpalReport | null;
  riRecommendation: RiRecommendation | null;
  decision: Decision | null;
};

export type User = { id: string; name: string; role: Role; designation: string };

export type ReturnTarget = "LEKHPAL" | "RI";

export type Action =
  | { type: "FORWARD_REPORT"; report: LekhpalReport }
  | { type: "QUERY_APPLICANT"; reason: string }
  | { type: "APPLICANT_RESUBMITTED"; note: string }
  | { type: "RECOMMEND"; recommendation: RiRecommendation }
  | { type: "RETURN"; to: ReturnTarget; reason: string }
  | { type: "APPROVE"; certifiedIncome: number; orderText: string }
  | { type: "REJECT"; orderText: string };

export type ActionType = Action["type"];

/** What the AI drafted versus what the officer finally submitted, kept for impact measurement. */
export type AiTrace = { draft: string; final: string };

export type WorkflowEvent = {
  id: number;
  applicationId: string;
  at: string;
  actorName: string;
  actorRole: Role | "SYSTEM";
  action: ActionType | "SUBMITTED";
  from: Status | null;
  to: Status;
  note: string;
  ai: AiTrace | null;
};

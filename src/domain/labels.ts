import type { ActionType, DocumentKind, IncomeSource, Purpose, RationCard, Role, Status } from "./types";

export const ROLE_LABEL: Record<Role | "SYSTEM", string> = {
  LEKHPAL: "लेखपाल",
  RI: "राजस्व निरीक्षक",
  TEHSILDAR: "तहसीलदार",
  SYSTEM: "ऑनलाइन आवेदन",
};

export const STATUS_LABEL: Record<Status, string> = {
  LEKHPAL: "लेखपाल जाँच",
  RI: "राजस्व निरीक्षक संस्तुति",
  TEHSILDAR: "तहसीलदार निर्णय",
  WITH_APPLICANT: "आवेदक से कमी पूर्ति",
  APPROVED: "स्वीकृत",
  REJECTED: "अस्वीकृत",
};

export const ACTION_LABEL: Record<ActionType | "SUBMITTED", string> = {
  SUBMITTED: "आवेदन प्राप्त",
  FORWARD_REPORT: "आख्या सहित अग्रसारित",
  QUERY_APPLICANT: "आवेदक से कमी माँगी",
  APPLICANT_RESUBMITTED: "आवेदक ने कमी पूरी की",
  RECOMMEND: "संस्तुति सहित अग्रसारित",
  RETURN: "वापस भेजा",
  APPROVE: "स्वीकृत",
  REJECT: "अस्वीकृत",
};

export const SOURCE_LABEL: Record<IncomeSource, string> = {
  AGRICULTURE: "कृषि",
  WAGES: "मज़दूरी",
  SALARY: "वेतन",
  BUSINESS: "व्यवसाय / दुकान",
  PENSION: "पेंशन",
  OTHER: "अन्य",
};

export const AREA_LABEL = { RURAL: "ग्रामीण", URBAN: "शहरी" } as const;

/** Officers type on Hindi keyboards; ०-९ become 0-9 before any number is read. */
export const latinDigits = (s: string) => s.replace(/[०-९]/g, (d) => String(d.charCodeAt(0) - 0x0966));

export const PURPOSE_LABEL: Record<Purpose, string> = {
  SCHOLARSHIP: "छात्रवृत्ति",
  EWS: "EWS आरक्षण",
  OLD_AGE_PENSION: "वृद्धावस्था पेंशन",
  ADMISSION: "विद्यालय प्रवेश",
  OTHER: "अन्य",
};

export const RATION_LABEL: Record<RationCard, string> = {
  ANTYODAYA: "अंत्योदय",
  PATRA_GRIHASTHI: "पात्र गृहस्थी",
  NONE: "राशन कार्ड नहीं",
};

export const DOC_LABEL: Record<DocumentKind, string> = {
  SELF_DECLARATION: "स्वप्रमाणित घोषणा पत्र",
  AADHAAR: "आधार कार्ड",
  RATION_CARD: "राशन कार्ड",
  PHOTO: "फ़ोटो",
  KHATAUNI: "खतौनी",
  SALARY_SLIP: "वेतन पर्ची",
  PENSION_SLIP: "पेंशन पर्ची",
};

const rupee = new Intl.NumberFormat("en-IN", { maximumFractionDigits: 0 });
export const formatRupees = (n: number) => `₹${rupee.format(n)}`;

const dateFmt = new Intl.DateTimeFormat("hi-IN-u-nu-latn", {
  day: "numeric",
  month: "short",
  year: "numeric",
  timeZone: "Asia/Kolkata",
});
const dateTimeFmt = new Intl.DateTimeFormat("hi-IN-u-nu-latn", {
  day: "numeric",
  month: "short",
  hour: "numeric",
  minute: "2-digit",
  timeZone: "Asia/Kolkata",
});
export const formatDate = (iso: string) => dateFmt.format(new Date(iso));
export const formatDateTime = (iso: string) => dateTimeFmt.format(new Date(iso));

export const OFFICE = { tehsil: "सदर", district: "बाराबंकी" } as const;
export const OFFICE_NAME = `तहसील ${OFFICE.tehsil}, जनपद ${OFFICE.district}`;

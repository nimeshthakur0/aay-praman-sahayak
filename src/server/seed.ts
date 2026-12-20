import type Database from "better-sqlite3";
import { applyAction } from "@/domain/workflow";
import { approveOrderDraft, rejectOrderDraft, reportDraft, riNoteDraft } from "@/domain/drafts";
import { DAY_MS, SLA_DAYS } from "@/domain/rules";
import type { Action, AiTrace, Applicant, Application, DocumentRecord, IncomeLine, Purpose, Role, User } from "@/domain/types";
import { hashPassword } from "./password";
import { writeApplication, writeEvent } from "./sql";

export const DEMO_PASSWORD = "demo@123";

export const DEMO_USERS: User[] = [
  { id: "lekhpal", name: "रमेश चंद्र यादव", role: "LEKHPAL", designation: "लेखपाल, हल्का मुबारकपुर" },
  { id: "ri", name: "सुनीता वर्मा", role: "RI", designation: "राजस्व निरीक्षक, क्षेत्र सदर" },
  { id: "tehsildar", name: "अजय प्रताप सिंह", role: "TEHSILDAR", designation: "तहसीलदार, सदर" },
];

/** `ai` marks a step the officer started from an AI draft; `edit` is what they added before submitting. */
type Step = { role: Role; daysAgo: number; note: string; build: (app: Application, at: (daysAgo: number) => string) => Action; ai?: boolean; edit?: string };

type Case = {
  id: string;
  daysAgo: number;
  neededInDays?: number;
  purpose: Purpose;
  applicant: Applicant;
  declared: IncomeLine[];
  documents: DocumentRecord[];
  steps: Step[];
};

const person = (p: Partial<Applicant> & Pick<Applicant, "name" | "relation" | "relativeName">): Applicant => ({
  age: 38,
  mobile: "98" + String(Math.abs(hash(p.name)) % 1e8).padStart(8, "0"),
  village: "मुबारकपुर",
  area: "RURAL",
  occupation: "कृषि",
  familySize: 5,
  rationCard: "PATRA_GRIHASTHI",
  ...p,
});

function hash(s: string) {
  let h = 0;
  for (const c of s) h = (h * 31 + c.charCodeAt(0)) | 0;
  return h;
}

const basicDocs = (name: string, extra: DocumentRecord[] = []): DocumentRecord[] => [
  { kind: "SELF_DECLARATION" },
  { kind: "AADHAAR", nameOnDocument: name },
  { kind: "PHOTO" },
  { kind: "RATION_CARD", nameOnDocument: name },
  ...extra,
];

const forward = (daysAgo: number, verified: IncomeLine[], notes: string, ai = true, edit?: string): Step => ({
  role: "LEKHPAL",
  daysAgo,
  note: "स्थलीय जाँच पूर्ण",
  ai,
  edit,
  build: (app, at) => {
    const visitedOn = at(daysAgo + 1).slice(0, 10);
    return { type: "FORWARD_REPORT", report: { visitedOn, verifiedIncome: verified, notes, reportText: reportDraft(app, verified, visitedOn, notes) } };
  },
});

const recommend = (daysAgo: number, recommendation: "APPROVE" | "REJECT", note?: string, edit?: string): Step => ({
  role: "RI",
  daysAgo,
  note: recommendation === "APPROVE" ? "स्वीकृति की संस्तुति" : "अस्वीकृति की संस्तुति",
  ai: !note,
  edit,
  build: (app) => ({ type: "RECOMMEND", recommendation: { recommend: recommendation, note: note ?? riNoteDraft(app) } }),
});

const sumOf = (lines: IncomeLine[]) => lines.reduce((s, l) => s + l.amount, 0);

const CASES: Case[] = [
  {
    id: "AAY-2026-04121",
    daysAgo: 12,
    neededInDays: 3,
    purpose: "SCHOLARSHIP",
    applicant: person({ name: "सीता देवी", relation: "पत्नी", relativeName: "रामलाल", occupation: "मज़दूरी", familySize: 4, age: 34 }),
    declared: [{ source: "WAGES", amount: 60_000 }],
    documents: basicDocs("सीता देवी"),
    steps: [],
  },
  {
    id: "AAY-2026-04087",
    daysAgo: 18,
    purpose: "ADMISSION",
    applicant: person({ name: "मोहम्मद आरिफ", relation: "पुत्र", relativeName: "मोहम्मद यूनुस", occupation: "किराना दुकान", village: "रसूलपुर", area: "URBAN" }),
    declared: [{ source: "BUSINESS", amount: 1_40_000 }],
    documents: [
      { kind: "SELF_DECLARATION" },
      { kind: "AADHAAR", nameOnDocument: "मो. आरिफ" },
      { kind: "PHOTO" },
      { kind: "RATION_CARD", nameOnDocument: "मोहम्मद आरिफ" },
    ],
    steps: [],
  },
  {
    id: "AAY-2026-04012",
    daysAgo: 22,
    purpose: "OLD_AGE_PENSION",
    applicant: person({ name: "रामप्रसाद", relation: "पुत्र", relativeName: "शिवदीन", age: 66, familySize: 2, occupation: "कृषि एवं मज़दूरी", village: "बड़ेल" }),
    declared: [
      { source: "AGRICULTURE", amount: 20_000 },
      { source: "WAGES", amount: 22_000 },
    ],
    documents: basicDocs("रामप्रसाद", [{ kind: "KHATAUNI", nameOnDocument: "रामप्रसाद", landHectares: 0.9 }]),
    steps: [],
  },
  {
    id: "AAY-2026-04166",
    daysAgo: 5,
    purpose: "SCHOLARSHIP",
    applicant: person({ name: "गुड्डी", relation: "पुत्री", relativeName: "छोटेलाल", age: 19, occupation: "छात्रा", rationCard: "ANTYODAYA", village: "मुबारकपुर" }),
    declared: [
      { source: "WAGES", amount: 70_000 },
      { source: "BUSINESS", amount: 60_000 },
    ],
    documents: basicDocs("गुड्डी"),
    steps: [],
  },
  {
    id: "AAY-2026-04140",
    daysAgo: 9,
    purpose: "EWS",
    applicant: person({ name: "विकास तिवारी", relation: "पुत्र", relativeName: "उमाशंकर तिवारी", age: 24, occupation: "प्राइवेट नौकरी", familySize: 6, village: "सफ़दरगंज" }),
    declared: [
      { source: "SALARY", amount: 3_60_000 },
      { source: "AGRICULTURE", amount: 1_00_000 },
    ],
    documents: basicDocs("विकास तिवारी", [{ kind: "KHATAUNI", nameOnDocument: "उमाशंकर तिवारी", landHectares: 1.2 }]),
    steps: [],
  },
  {
    id: "AAY-2026-04055",
    daysAgo: 14,
    purpose: "SCHOLARSHIP",
    applicant: person({ name: "पूजा कुमारी", relation: "पुत्री", relativeName: "राजकुमार", age: 20, occupation: "छात्रा", village: "बड़ेल" }),
    declared: [{ source: "WAGES", amount: 72_000 }],
    documents: basicDocs("पूजा कुमारी", [{ kind: "KHATAUNI", nameOnDocument: "राजकुमार", landHectares: 0.6 }]),
    steps: [
      forward(8, [{ source: "WAGES", amount: 72_000 }], "पिता मज़दूरी करते हैं।"),
      {
        role: "RI",
        daysAgo: 6,
        note: "खतौनी में 0.6 हे. भूमि दर्ज है, पर आख्या में कृषि आय नहीं जोड़ी गई। कृपया कृषि आय का आकलन कर पुनः आख्या दें।",
        build: () => ({ type: "RETURN", to: "LEKHPAL", reason: "कृषि आय नहीं जोड़ी गई" }),
      },
    ],
  },
  {
    id: "AAY-2026-04101",
    daysAgo: 10,
    purpose: "ADMISSION",
    applicant: person({ name: "सुरेश पाल", relation: "पुत्र", relativeName: "हरिपाल", occupation: "मज़दूरी", village: "रसूलपुर" }),
    declared: [{ source: "WAGES", amount: 54_000 }],
    documents: [{ kind: "SELF_DECLARATION" }, { kind: "AADHAAR", nameOnDocument: "सुरेश पाल" }, { kind: "PHOTO" }],
    steps: [
      {
        role: "LEKHPAL",
        daysAgo: 7,
        note: "राशन कार्ड की प्रति संलग्न नहीं। आवेदक को सूचित किया गया।",
        build: () => ({ type: "QUERY_APPLICANT", reason: "राशन कार्ड की प्रति संलग्न नहीं" }),
      },
    ],
  },
  {
    id: "AAY-2026-04093",
    daysAgo: 11,
    purpose: "SCHOLARSHIP",
    applicant: person({ name: "अनीता सिंह", relation: "पुत्री", relativeName: "विजय सिंह", age: 18, occupation: "छात्रा", village: "सफ़दरगंज" }),
    declared: [{ source: "AGRICULTURE", amount: 80_000 }],
    documents: basicDocs("अनीता सिंह", [{ kind: "KHATAUNI", nameOnDocument: "विजय सिंह", landHectares: 0.8 }]),
    steps: [forward(4, [{ source: "AGRICULTURE", amount: 85_000 }], "गेहूँ व धान की खेती।", true, "परिवार के पास एक भैंस भी है, जिससे दूध की बिक्री नगण्य है।")],
  },
  {
    id: "AAY-2026-04060",
    daysAgo: 16,
    neededInDays: 5,
    purpose: "SCHOLARSHIP",
    applicant: person({ name: "राजेश कुमार", relation: "पुत्र", relativeName: "श्यामलाल", age: 21, occupation: "छात्र", village: "मुबारकपुर" }),
    declared: [
      { source: "WAGES", amount: 90_000 },
      { source: "AGRICULTURE", amount: 50_000 },
    ],
    documents: basicDocs("राजेश कुमार", [{ kind: "KHATAUNI", nameOnDocument: "श्यामलाल", landHectares: 0.7 }]),
    steps: [
      forward(
        3,
        [
          { source: "WAGES", amount: 90_000 },
          { source: "AGRICULTURE", amount: 55_000 },
          { source: "BUSINESS", amount: 50_000 },
        ],
        "बड़े भाई की गाँव में मोबाइल रिपेयर की दुकान है, जो घोषणा पत्र में नहीं लिखी।",
      ),
    ],
  },
  {
    id: "AAY-2026-04118",
    daysAgo: 8,
    purpose: "ADMISSION",
    applicant: person({ name: "शबनम बानो", relation: "पत्नी", relativeName: "इरफ़ान अली", age: 31, occupation: "सिलाई", familySize: 5, village: "रसूलपुर", area: "URBAN" }),
    declared: [{ source: "WAGES", amount: 96_000 }],
    documents: basicDocs("शबनम बानो"),
    steps: [forward(2, [{ source: "WAGES", amount: 1_00_000 }], "पति ई-रिक्शा चलाते हैं, स्वयं सिलाई करती हैं।")],
  },
  {
    id: "AAY-2026-04031",
    daysAgo: 15,
    purpose: "OTHER",
    applicant: person({ name: "दिनेश चौहान", relation: "पुत्र", relativeName: "भगवानदीन चौहान", age: 45, occupation: "कृषि", village: "बड़ेल" }),
    declared: [{ source: "AGRICULTURE", amount: 1_10_000 }],
    documents: basicDocs("दिनेश चौहान", [{ kind: "KHATAUNI", nameOnDocument: "दिनेश चौहान", landHectares: 1.4 }]),
    steps: [forward(9, [{ source: "AGRICULTURE", amount: 1_15_000 }], ""), recommend(5, "APPROVE", undefined, "खतौनी से भूमि का मिलान कर लिया गया है।")],
  },
  {
    id: "AAY-2026-04022",
    daysAgo: 17,
    purpose: "EWS",
    applicant: person({ name: "कमला देवी", relation: "पत्नी", relativeName: "राकेश शुक्ल", age: 42, occupation: "गृहिणी", village: "सफ़दरगंज", area: "URBAN", rationCard: "NONE" }),
    declared: [{ source: "SALARY", amount: 7_50_000 }],
    documents: [
      { kind: "SELF_DECLARATION" },
      { kind: "AADHAAR", nameOnDocument: "कमला देवी" },
      { kind: "PHOTO" },
      { kind: "SALARY_SLIP", nameOnDocument: "राकेश शुक्ल" },
    ],
    steps: [
      forward(10, [{ source: "SALARY", amount: 7_90_000 }], "पति निजी कंपनी में कार्यरत, वेतन पर्ची के अनुसार मासिक ₹65,800।"),
      recommend(6, "APPROVE"),
    ],
  },
  {
    id: "AAY-2026-04009",
    daysAgo: 19,
    purpose: "OLD_AGE_PENSION",
    applicant: person({ name: "बाबूराम", relation: "पुत्र", relativeName: "मंगरू", age: 71, familySize: 2, occupation: "बेरोज़गार", village: "मुबारकपुर" }),
    declared: [{ source: "OTHER", amount: 30_000 }],
    documents: basicDocs("बाबूराम"),
    steps: [
      forward(12, [{ source: "OTHER", amount: 30_000 }], "आवेदक पिछले दो वर्ष से पुत्र के साथ लखनऊ में रहते हैं, गाँव का घर बंद मिला।", false),
      recommend(9, "REJECT", "आवेदक हल्का क्षेत्र में निवासरत नहीं पाए गए। आय प्रमाण पत्र निवास के आधार पर जारी नहीं किया जा सकता। अस्वीकृति की संस्तुति।"),
    ],
  },
  {
    id: "AAY-2026-03950",
    daysAgo: 21,
    purpose: "SCHOLARSHIP",
    applicant: person({ name: "नेहा यादव", relation: "पुत्री", relativeName: "संतोष यादव", age: 19, occupation: "छात्रा" }),
    declared: [{ source: "AGRICULTURE", amount: 95_000 }],
    documents: basicDocs("नेहा यादव", [{ kind: "KHATAUNI", nameOnDocument: "संतोष यादव", landHectares: 1.1 }]),
    steps: [
      forward(17, [{ source: "AGRICULTURE", amount: 98_000 }], ""),
      recommend(15, "APPROVE"),
      { role: "TEHSILDAR", daysAgo: 13, note: "", ai: true, build: (app) => ({ type: "APPROVE", certifiedIncome: 98_000, orderText: approveOrderDraft(app, 98_000) }) },
    ],
  },
  {
    id: "AAY-2026-03921",
    daysAgo: 26,
    purpose: "ADMISSION",
    applicant: person({ name: "अर्जुन वर्मा", relation: "पुत्र", relativeName: "महेश वर्मा", age: 16, occupation: "छात्र", village: "रसूलपुर" }),
    declared: [{ source: "BUSINESS", amount: 1_20_000 }],
    documents: basicDocs("अर्जुन वर्मा"),
    steps: [
      forward(22, [{ source: "BUSINESS", amount: 1_25_000 }], "पिता की परचून की दुकान।"),
      recommend(19, "APPROVE"),
      { role: "TEHSILDAR", daysAgo: 18, note: "आवेदक के पिता का नाम आख्या में स्पष्ट नहीं", build: () => ({ type: "RETURN", to: "RI", reason: "पिता का नाम स्पष्ट करें" }) },
      recommend(16, "APPROVE"),
      { role: "TEHSILDAR", daysAgo: 15, note: "", ai: true, build: (app) => ({ type: "APPROVE", certifiedIncome: 1_25_000, orderText: approveOrderDraft(app, 1_25_000) }) },
    ],
  },
  {
    id: "AAY-2026-03888",
    daysAgo: 31,
    purpose: "SCHOLARSHIP",
    applicant: person({ name: "रोहित सोनी", relation: "पुत्र", relativeName: "दिनेश सोनी", age: 18, occupation: "छात्र", village: "रसूलपुर" }),
    declared: [{ source: "BUSINESS", amount: 1_50_000 }],
    documents: basicDocs("रोहित सोनी"),
    steps: [
      forward(21, [{ source: "BUSINESS", amount: 1_50_000 }], "पिता की ज्वेलरी मरम्मत की छोटी दुकान।"),
      recommend(16, "APPROVE"),
      { role: "TEHSILDAR", daysAgo: 8, note: "", ai: true, build: (app) => ({ type: "APPROVE", certifiedIncome: 1_50_000, orderText: approveOrderDraft(app, 1_50_000) }) },
    ],
  },
  {
    id: "AAY-2026-03905",
    daysAgo: 28,
    purpose: "EWS",
    applicant: person({ name: "प्रवीण मिश्र", relation: "पुत्र", relativeName: "दयाशंकर मिश्र", age: 23, occupation: "बेरोज़गार", village: "सफ़दरगंज", rationCard: "NONE" }),
    declared: [{ source: "AGRICULTURE", amount: 2_00_000 }],
    documents: [{ kind: "SELF_DECLARATION" }, { kind: "AADHAAR", nameOnDocument: "प्रवीण मिश्र" }, { kind: "PHOTO" }, { kind: "KHATAUNI", nameOnDocument: "दयाशंकर मिश्र", landHectares: 2.5 }],
    steps: [
      forward(24, [{ source: "AGRICULTURE", amount: 2_10_000 }], ""),
      recommend(21, "APPROVE"),
      {
        role: "TEHSILDAR",
        daysAgo: 20,
        note: "घोषणा पत्र पर आवेदक के हस्ताक्षर नहीं",
        ai: true,
        build: (app) => ({ type: "REJECT", orderText: rejectOrderDraft(app, "स्वप्रमाणित घोषणा पत्र पर आवेदक के हस्ताक्षर नहीं हैं") }),
      },
    ],
  },
];

const USER_BY_ROLE = Object.fromEntries(DEMO_USERS.map((u) => [u.role, u])) as Record<Role, User>;

const actionText = (a: Action): string => {
  switch (a.type) {
    case "FORWARD_REPORT":
      return a.report.reportText;
    case "RECOMMEND":
      return a.recommendation.note;
    case "APPROVE":
    case "REJECT":
      return a.orderText;
    default:
      return "";
  }
};

const withText = (a: Action, text: string): Action => {
  switch (a.type) {
    case "FORWARD_REPORT":
      return { ...a, report: { ...a.report, reportText: text } };
    case "RECOMMEND":
      return { ...a, recommendation: { ...a.recommendation, note: text } };
    case "APPROVE":
    case "REJECT":
      return { ...a, orderText: text };
    default:
      return a;
  }
};

export function seed(db: Database.Database, now: Date) {
  const at = (daysAgo: number, hour = 11) => {
    const d = new Date(now.getTime() - daysAgo * DAY_MS);
    d.setUTCHours(hour - 5, 30, 0, 0);
    return d.toISOString();
  };

  db.transaction(() => {
    const insertUser = db.prepare("INSERT INTO users (id, name, role, designation, password_hash) VALUES (?, ?, ?, ?, ?)");
    for (const u of DEMO_USERS) insertUser.run(u.id, u.name, u.role, u.designation, hashPassword(DEMO_PASSWORD));

    for (const c of CASES) {
      const submittedAt = at(c.daysAgo, 10);
      let app: Application = {
        id: c.id,
        applicant: c.applicant,
        purpose: c.purpose,
        neededBy: c.neededInDays === undefined ? null : at(-c.neededInDays, 17),
        declaredIncome: c.declared,
        documents: c.documents,
        status: "LEKHPAL",
        submittedAt,
        dueAt: new Date(Date.parse(submittedAt) + SLA_DAYS * DAY_MS).toISOString(),
        returnCount: 0,
        lekhpalReport: null,
        riRecommendation: null,
        decision: null,
      };
      writeApplication(db, app);
      writeEvent(db, {
        applicationId: c.id,
        at: submittedAt,
        actorName: "जन सेवा केंद्र, मुबारकपुर",
        actorRole: "SYSTEM",
        action: "SUBMITTED",
        from: null,
        to: "LEKHPAL",
        note: `घोषित वार्षिक आय ₹${sumOf(c.declared).toLocaleString("en-IN")}`,
        ai: null,
      });
      for (const step of c.steps) {
        const drafted = step.build(app, (d) => at(d));
        const draft = actionText(drafted);
        const action = step.edit ? withText(drafted, `${draft} ${step.edit}`) : drafted;
        const when = at(step.daysAgo, 15);
        const next = applyAction(app, step.role, action);
        writeEvent(db, {
          applicationId: c.id,
          at: when,
          actorName: USER_BY_ROLE[step.role].name,
          actorRole: step.role,
          action: action.type,
          from: app.status,
          to: next.status,
          note: step.note,
          ai: step.ai ? ({ draft, final: actionText(action) } satisfies AiTrace) : null,
        });
        app = next;
      }
      writeApplication(db, app);
    }
  })();
}

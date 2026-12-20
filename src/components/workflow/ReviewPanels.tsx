"use client";

import { useState } from "react";
import { formatRupees, latinDigits, ROLE_LABEL } from "@/domain/labels";
import type { Application, ReturnTarget } from "@/domain/types";
import { AiBox, AiButton, AiFailed, DraftField, StageForm, SubmitButton, useAssist, useDraft } from "./kit";

export function WithApplicantPanel({ app }: { app: Application }) {
  const note = useDraft();
  return (
    <StageForm appId={app.id} type="APPLICANT_RESUBMITTED">
      <p className="text-sm text-stone-600">आवेदक द्वारा कमी पूरी करने पर आवेदन फिर से आपकी जाँच सूची में आ जाएगा।</p>
      <DraftField draft={note} label="क्या जमा हुआ" rows={2} placeholder="जैसे: राशन कार्ड की प्रति जमा की गई" />
      <SubmitButton>कमी पूरी हुई, जाँच फिर शुरू करें</SubmitButton>
    </StageForm>
  );
}

function Concerns({ items }: { items: string[] }) {
  if (items.length === 0) return <p className="text-emerald-800">कोई विशेष आपत्ति नहीं दिखी।</p>;
  return (
    <div>
      <h4 className="font-semibold">दोबारा देखें</h4>
      <ul className="mt-1 list-disc space-y-1 pl-5">
        {items.map((c, i) => (
          <li key={i}>{c}</li>
        ))}
      </ul>
    </div>
  );
}

function ReturnForm({ app, targets }: { app: Application; targets: ReturnTarget[] }) {
  const reason = useDraft();
  const [to, setTo] = useState(targets[0]!);
  return (
    <StageForm appId={app.id} type="RETURN">
      <input type="hidden" name="to" value={to} />
      {targets.length > 1 && (
        <fieldset className="flex gap-2">
          <legend className="mb-1 text-sm font-medium">किसे वापस भेजें</legend>
          {targets.map((t) => (
            <label key={t} className={`flex-1 cursor-pointer rounded-lg border p-3 text-center ${to === t ? "border-brand-700 bg-brand-50 font-semibold" : "border-stone-300 bg-white"}`}>
              <input type="radio" className="sr-only" checked={to === t} onChange={() => setTo(t)} />
              {ROLE_LABEL[t]}
            </label>
          ))}
        </fieldset>
      )}
      <DraftField draft={reason} label="क्या ठीक करना है (स्पष्ट लिखें)" rows={3} placeholder="जैसे: खतौनी के अनुसार कृषि आय जोड़कर पुनः आख्या दें" />
      <SubmitButton tone="secondary">{ROLE_LABEL[to]} को वापस भेजें</SubmitButton>
    </StageForm>
  );
}

type Decision = "APPROVE" | "REJECT" | "RETURN";

function Choice({ value, options, onChange }: { value: Decision | null; options: [Decision, string, string][]; onChange: (v: Decision) => void }) {
  return (
    <div role="group" aria-label="निर्णय चुनें" className="grid grid-cols-3 gap-1 rounded-xl bg-stone-200 p-1 text-sm font-semibold">
      {options.map(([v, label, on]) => (
        <button key={v} type="button" aria-pressed={value === v} onClick={() => onChange(v)} className={`rounded-lg px-2 py-2.5 ${value === v ? `${on} shadow-sm` : "text-stone-600"}`}>
          {label}
        </button>
      ))}
    </div>
  );
}

export function RiPanel({ app, returnTo }: { app: Application; returnTo: ReturnTarget[] }) {
  const review = useAssist(app.id, "RI_REVIEW");
  const note = useDraft();
  const [choice, setChoice] = useState<Decision | null>(null);

  return (
    <div className="space-y-5">
      {!review.result && (
        <AiButton onClick={() => review.run()} pending={review.pending}>
          आख्या का AI सारांश और आपत्तियाँ
        </AiButton>
      )}
      {review.failed && <AiFailed />}
      {review.result && (
        <AiBox source={review.result.source}>
          <p>{review.result.output.summary}</p>
          <Concerns items={review.result.output.concerns} />
          <button type="button" className="text-sm font-semibold text-brand-700 underline" onClick={() => note.fromAi(review.result!.output.note)}>
            सुझाया गया नोट संस्तुति में डालें →
          </button>
        </AiBox>
      )}

      <Choice
        value={choice}
        onChange={setChoice}
        options={[
          ["APPROVE", "स्वीकृति संस्तुति", "bg-white text-emerald-800"],
          ["REJECT", "अस्वीकृति संस्तुति", "bg-white text-rose-800"],
          ["RETURN", "लेखपाल को वापस", "bg-white text-stone-900"],
        ]}
      />

      {choice === null && <ChooseFirst />}
      {choice === "RETURN" && <ReturnForm app={app} targets={returnTo} />}
      {(choice === "APPROVE" || choice === "REJECT") && (
        <StageForm appId={app.id} type="RECOMMEND">
          <input type="hidden" name="recommend" value={choice} />
          <DraftField draft={note} label="संस्तुति नोट" rows={5} />
          <SubmitButton>संस्तुति सहित तहसीलदार को भेजें</SubmitButton>
        </StageForm>
      )}
    </div>
  );
}

export function TehsildarPanel({ app, verifiedIncome, returnTo }: { app: Application; verifiedIncome: number; returnTo: ReturnTarget[] }) {
  const ai = useAssist(app.id, "DECISION");
  const approve = useDraft();
  const reject = useDraft();
  const [choice, setChoice] = useState<Decision | null>(null);
  const [income, setIncome] = useState(verifiedIncome);

  return (
    <div className="space-y-5">
      {!ai.result && (
        <AiButton onClick={() => ai.run()} pending={ai.pending}>
          निर्णय सारांश और आदेश का मसौदा
        </AiButton>
      )}
      {ai.failed && <AiFailed />}
      {ai.result && (
        <AiBox source={ai.result.source}>
          <p>{ai.result.output.brief}</p>
          <div className="flex flex-wrap gap-3 text-sm font-semibold">
            <button
              type="button"
              className="text-emerald-800 underline"
              onClick={() => {
                approve.fromAi(ai.result!.output.approveOrder);
                setChoice("APPROVE");
              }}
            >
              स्वीकृति आदेश का मसौदा लें →
            </button>
            <button
              type="button"
              className="text-rose-800 underline"
              onClick={() => {
                reject.fromAi(ai.result!.output.rejectOrder);
                setChoice("REJECT");
              }}
            >
              अस्वीकृति आदेश का मसौदा लें →
            </button>
          </div>
        </AiBox>
      )}

      <Choice
        value={choice}
        onChange={setChoice}
        options={[
          ["APPROVE", "स्वीकृत करें", "bg-white text-emerald-800"],
          ["REJECT", "अस्वीकृत करें", "bg-white text-rose-800"],
          ["RETURN", "वापस भेजें", "bg-white text-stone-900"],
        ]}
      />

      {choice === null && <ChooseFirst />}
      {choice === "APPROVE" && (
        <StageForm appId={app.id} type="APPROVE">
          <label className="block">
            <span className="text-sm font-medium">प्रमाणित वार्षिक आय</span>
            <div className="relative mt-1">
              <span className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-stone-500">₹</span>
              <input
                name="certifiedIncome"
                inputMode="numeric"
                required
                value={income || ""}
                onChange={(e) => setIncome(Number(latinDigits(e.target.value).replace(/\D/g, "")))}
                className="w-full rounded-lg border border-stone-300 bg-white py-2.5 pr-3 pl-7 text-lg font-semibold"
              />
            </div>
            {income !== verifiedIncome && (
              <span className="mt-1 block text-sm text-amber-800">लेखपाल द्वारा सत्यापित आय {formatRupees(verifiedIncome)} से भिन्न</span>
            )}
          </label>
          <DraftField draft={approve} label="आदेश" rows={5} />
          {approve.text && !approve.text.includes(formatRupees(income)) && (
            <p className="text-sm text-amber-800">आदेश के पाठ में प्रमाणित आय {formatRupees(income)} नहीं लिखी है। पाठ जाँच लें।</p>
          )}
          <SubmitButton confirm={`${app.applicant.name} का आय प्रमाण पत्र ${formatRupees(income)} वार्षिक आय पर जारी होगा। यह अंतिम निर्णय है।`}>
            स्वीकृत कर प्रमाण पत्र जारी करें
          </SubmitButton>
        </StageForm>
      )}
      {choice === "REJECT" && (
        <StageForm appId={app.id} type="REJECT">
          <DraftField draft={reject} label="अस्वीकृति आदेश (कारण सहित)" rows={5} />
          <SubmitButton tone="danger" confirm="आवेदन कारण सहित अस्वीकृत होगा। यह अंतिम निर्णय है।">
            अस्वीकृत करें
          </SubmitButton>
        </StageForm>
      )}
      {choice === "RETURN" && <ReturnForm app={app} targets={returnTo} />}
    </div>
  );
}

function ChooseFirst() {
  return <p className="rounded-lg bg-stone-100 p-3 text-sm text-stone-700">ऊपर से अपना निर्णय चुनें। कोई विकल्प पहले से चुना नहीं गया है।</p>;
}

"use client";

import { useState } from "react";
import { formatRupees, latinDigits, SOURCE_LABEL } from "@/domain/labels";
import { INCOME_SOURCES, type Application, type IncomeLine, type IncomeSource } from "@/domain/types";
import { AiBox, AiButton, AiFailed, DraftField, StageForm, SubmitButton, useAssist, useDraft, VoiceButton } from "./kit";

export function LekhpalPanel({ app, today }: { app: Application; today: string }) {
  const brief = useAssist(app.id, "VISIT_BRIEF");
  const writer = useAssist(app.id, "DRAFT_REPORT");
  const [checked, setChecked] = useState<Set<number>>(new Set());
  const [lines, setLines] = useState<IncomeLine[]>(app.lekhpalReport?.verifiedIncome ?? app.declaredIncome);
  const [visitedOn, setVisitedOn] = useState(today);
  const [notes, setNotes] = useState(app.lekhpalReport?.notes ?? "");
  const report = useDraft(app.lekhpalReport?.reportText ?? "");
  const query = useDraft();
  const [mode, setMode] = useState<"report" | "query">("report");

  const verifiedTotal = lines.reduce((s, l) => s + l.amount, 0);
  const setLine = (i: number, patch: Partial<IncomeLine>) => setLines(lines.map((l, j) => (j === i ? { ...l, ...patch } : l)));

  const draftReport = async () => {
    const r = await writer.run({ verifiedIncome: lines.filter((l) => l.amount > 0), visitedOn, notes });
    if (r) report.fromAi(r.output.reportText);
  };

  return (
    <div className="space-y-6">
      <Step n={1} title="जाँच से पहले">
        <p className="text-sm text-stone-600">गाँव जाने से पहले AI से इस आवेदन के जाँच बिंदु और पूछने योग्य प्रश्न बनवाएँ।</p>
        {!brief.result && (
          <AiButton onClick={() => brief.run()} pending={brief.pending}>
            जाँच बिंदु बनवाएँ
          </AiButton>
        )}
        {brief.failed && <AiFailed />}
        {brief.result && (
          <AiBox source={brief.result.source}>
            <p>{brief.result.output.summary}</p>
            <div>
              <h4 className="font-semibold">स्थल पर जाँचें</h4>
              <ul className="mt-1 space-y-1.5">
                {brief.result.output.checks.map((c, i) => (
                  <li key={i}>
                    <label className="flex gap-2">
                      <input
                        type="checkbox"
                        className="mt-1 size-5 shrink-0 accent-brand-700"
                        checked={checked.has(i)}
                        onChange={() => setChecked((s) => new Set(s.has(i) ? [...s].filter((x) => x !== i) : [...s, i]))}
                      />
                      <span className={checked.has(i) ? "text-stone-500 line-through" : ""}>{c}</span>
                    </label>
                  </li>
                ))}
              </ul>
            </div>
            <div>
              <h4 className="font-semibold">परिवार/पड़ोसियों से पूछें</h4>
              <ul className="mt-1 list-disc space-y-1 pl-5">
                {brief.result.output.questions.map((q, i) => (
                  <li key={i}>{q}</li>
                ))}
              </ul>
            </div>
            {brief.result.output.applicantMessage && (
              <div className="rounded-lg bg-white p-3">
                <h4 className="font-semibold">आवेदक को संदेश (कमी हेतु)</h4>
                <p className="mt-1">{brief.result.output.applicantMessage}</p>
                <button
                  type="button"
                  className="mt-2 text-sm font-semibold text-brand-700 underline"
                  onClick={() => {
                    query.fromAi(brief.result!.output.applicantMessage!);
                    setMode("query");
                  }}
                >
                  इस संदेश से कमी माँगें →
                </button>
              </div>
            )}
          </AiBox>
        )}
      </Step>

      <div className="flex rounded-xl bg-stone-200 p-1 text-sm font-semibold">
        <ModeTab on={mode === "report"} onClick={() => setMode("report")}>जाँच पूरी, आख्या भेजें</ModeTab>
        <ModeTab on={mode === "query"} onClick={() => setMode("query")}>दस्तावेज़ की कमी है</ModeTab>
      </div>

      {mode === "report" ? (
        <StageForm appId={app.id} type="FORWARD_REPORT">
          <input type="hidden" name="income" value={JSON.stringify(lines)} />
          <input type="hidden" name="notes" value={notes} />
          <Step n={2} title="स्थल पर सत्यापित आय">
            <label className="block text-sm">
              <span className="font-medium">जाँच की तिथि</span>
              <input
                type="date"
                name="visitedOn"
                value={visitedOn}
                max={today}
                onChange={(e) => setVisitedOn(e.target.value)}
                className="mt-1 block rounded-lg border border-stone-300 bg-white px-3 py-2 text-base"
              />
            </label>
            <div className="space-y-2">
              {lines.map((l, i) => (
                <div key={i} className="flex gap-2">
                  <select
                    aria-label="आय का स्रोत"
                    value={l.source}
                    onChange={(e) => setLine(i, { source: e.target.value as IncomeSource })}
                    className="w-36 rounded-lg border border-stone-300 bg-white px-2 py-2.5 text-base"
                  >
                    {INCOME_SOURCES.map((s) => (
                      <option key={s} value={s}>{SOURCE_LABEL[s]}</option>
                    ))}
                  </select>
                  <div className="relative flex-1">
                    <span className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-stone-500">₹</span>
                    <input
                      aria-label="वार्षिक राशि"
                      inputMode="numeric"
                      value={l.amount || ""}
                      onChange={(e) => setLine(i, { amount: Number(latinDigits(e.target.value).replace(/\D/g, "")) })}
                      className="w-full rounded-lg border border-stone-300 bg-white py-2.5 pr-3 pl-7 text-base"
                    />
                  </div>
                  <button type="button" aria-label="पंक्ति हटाएँ" onClick={() => setLines(lines.filter((_, j) => j !== i))} className="px-2 text-xl text-stone-400 hover:text-rose-700">
                    ×
                  </button>
                </div>
              ))}
              <div className="flex items-center justify-between">
                <button type="button" onClick={() => setLines([...lines, { source: "OTHER", amount: 0 }])} className="text-sm font-semibold text-brand-700">
                  + आय स्रोत जोड़ें
                </button>
                <span className="text-base">
                  कुल वार्षिक आय <strong>{formatRupees(verifiedTotal)}</strong>
                </span>
              </div>
            </div>
          </Step>

          <Step n={3} title="आख्या">
            <div>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <label htmlFor="field-notes" className="text-sm font-medium">स्थल पर क्या देखा (अपने शब्दों में)</label>
                <VoiceButton onText={(t) => setNotes((n) => (n ? `${n} ${t}` : t))} />
              </div>
              <textarea
                id="field-notes"
                rows={3}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="जैसे: बड़ा बेटा दिल्ली में मज़दूरी करता है, 2 भैंस हैं, पक्का मकान"
                className="mt-1 w-full rounded-lg border border-stone-300 bg-white px-3 py-2 text-base"
              />
            </div>
            <AiButton onClick={draftReport} pending={writer.pending}>
              {report.text ? "AI से आख्या दोबारा लिखवाएँ" : "AI से आख्या लिखवाएँ"}
            </AiButton>
            {writer.failed && <AiFailed />}
            <DraftField draft={report} label="आख्या (राजस्व निरीक्षक को जाएगी)" rows={7} />
          </Step>

          <SubmitButton>आख्या सहित राजस्व निरीक्षक को भेजें</SubmitButton>
        </StageForm>
      ) : (
        <StageForm appId={app.id} type="QUERY_APPLICANT">
          <p className="text-sm text-stone-600">आवेदन कमी पूर्ति तक आवेदक के पास रुकेगा। संदेश आवेदन में दर्ज होगा (डेमो में SMS नहीं भेजा जाता)।</p>
          <DraftField draft={query} label="आवेदक को क्या चाहिए" rows={4} placeholder="जैसे: राशन कार्ड की प्रति जमा करें" />
          <SubmitButton tone="secondary">आवेदक से कमी माँगें</SubmitButton>
        </StageForm>
      )}
    </div>
  );
}

function Step({ n, title, children }: { n: number; title: string; children: React.ReactNode }) {
  return (
    <section className="space-y-3">
      <h3 className="flex items-center gap-2 text-base font-semibold">
        <span className="flex size-6 items-center justify-center rounded-full bg-brand-700 text-xs text-white">{n}</span>
        {title}
      </h3>
      {children}
    </section>
  );
}

function ModeTab({ on, onClick, children }: { on: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button type="button" onClick={onClick} className={`flex-1 rounded-lg px-3 py-2 ${on ? "bg-white text-brand-800 shadow-sm" : "text-stone-600"}`}>
      {children}
    </button>
  );
}

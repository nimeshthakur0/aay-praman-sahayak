import Link from "next/link";
import { notFound } from "next/navigation";
import { requireUser } from "@/server/auth";
import { getApplication, listEvents } from "@/server/repo";
import { AppHeader } from "@/components/AppHeader";
import { DaysLeft, SEVERITY_STYLE, StatusBadge } from "@/components/Badges";
import { LekhpalPanel } from "@/components/workflow/LekhpalPanel";
import { RiPanel, TehsildarPanel, WithApplicantPanel } from "@/components/workflow/ReviewPanels";
import {
  ACTION_LABEL,
  AREA_LABEL,
  DOC_LABEL,
  formatDate,
  formatDateTime,
  formatRupees,
  PURPOSE_LABEL,
  RATION_LABEL,
  ROLE_LABEL,
  SOURCE_LABEL,
  STATUS_LABEL,
} from "@/domain/labels";
import { amountOf, checkApplication, daysLeft, effectiveIncome, purposeLimit, requiredDocuments, total } from "@/domain/rules";
import { isClosed, returnTargets, STAGE_OWNER, STAGES } from "@/domain/workflow";
import type { Application, IncomeLine, ReturnTarget, Status, User, WorkflowEvent } from "@/domain/types";

export const dynamic = "force-dynamic";

export default async function ApplicationPage({ params }: { params: Promise<{ id: string }> }) {
  const user = await requireUser();
  const { id } = await params;
  const app = getApplication(id);
  if (!app) notFound();
  const events = listEvents(app.id);
  const flags = checkApplication(app);
  const owner = STAGE_OWNER[app.status];

  return (
    <>
      <AppHeader user={user} active="queue" />
      <main className="mx-auto max-w-6xl space-y-5 px-4 py-5">
        <Link href="/" className="no-print text-sm font-medium text-brand-700">← कार्य सूची</Link>

        <section className="rounded-2xl border border-stone-200 bg-white p-5">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h1 className="text-2xl font-bold">{app.applicant.name}</h1>
              <p className="text-stone-600">
                {app.applicant.relation} {app.applicant.relativeName} · ग्राम {app.applicant.village} · आयु {app.applicant.age}
              </p>
              <p className="mt-1 text-sm text-stone-500">
                {app.id} · {PURPOSE_LABEL[app.purpose]} हेतु · प्राप्त {formatDate(app.submittedAt)}
                {app.neededBy && ` · आवेदक को ${formatDate(app.neededBy)} तक चाहिए`}
              </p>
            </div>
            <div className="flex flex-col items-end gap-2">
              <StatusBadge status={app.status} />
              {!isClosed(app.status) && <DaysLeft days={daysLeft(app.dueAt, new Date())} />}
            </div>
          </div>
          <Stepper status={app.status} />
        </section>

        <div className="flex flex-col gap-5 lg:grid lg:grid-cols-[1fr_26rem] lg:grid-rows-[auto_1fr] lg:items-start">
          <div className="space-y-5 lg:col-start-1 lg:row-start-1">
            {flags.length > 0 && (
              <Card title="स्वचालित जाँच बिंदु" hint="नियमों से निकले; निर्णय नहीं, ध्यान देने योग्य बातें">
                <ul className="space-y-2">
                  {flags.map((f) => (
                    <li key={f.code} className={`rounded-lg border px-3 py-2 text-sm ${SEVERITY_STYLE[f.severity]}`}>{f.message}</li>
                  ))}
                </ul>
              </Card>
            )}

          </div>
          <aside className="lg:sticky lg:top-4 lg:col-start-2 lg:row-span-2 lg:row-start-1">
            <ActionCard app={app} user={user} owner={owner} />
          </aside>
          <div className="space-y-5 lg:col-start-1 lg:row-start-2">
            <Card title="आवेदन का विवरण">
              <Facts
                rows={[
                  ["व्यवसाय", app.applicant.occupation],
                  ["परिवार के सदस्य", String(app.applicant.familySize)],
                  ["क्षेत्र", AREA_LABEL[app.applicant.area]],
                  ["राशन कार्ड", RATION_LABEL[app.applicant.rationCard]],
                  ["मोबाइल", app.applicant.mobile],
                  ["प्रयोजन की आय सीमा", limitText(app)],
                ]}
              />
            </Card>

            <Card title="आय">
              <IncomeTable declared={app.declaredIncome} verified={app.lekhpalReport?.verifiedIncome ?? null} />
            </Card>

            <Card title="संलग्न दस्तावेज़">
              <Documents app={app} />
            </Card>

            {app.lekhpalReport && (
              <Card title="लेखपाल की आख्या" hint={`जाँच तिथि ${formatDate(app.lekhpalReport.visitedOn)}`}>
                <p className="leading-relaxed">{app.lekhpalReport.reportText}</p>
              </Card>
            )}
            {app.riRecommendation && (
              <Card title="राजस्व निरीक्षक की संस्तुति" hint={app.riRecommendation.recommend === "APPROVE" ? "स्वीकृति" : "अस्वीकृति"}>
                <p className="leading-relaxed">{app.riRecommendation.note}</p>
              </Card>
            )}
            {app.decision && (
              <Card title={`तहसीलदार का आदेश: ${STATUS_LABEL[app.decision.outcome]}`}>
                <p className="leading-relaxed">{app.decision.orderText}</p>
                {app.decision.outcome === "APPROVED" && (
                  <Link href={`/a/${app.id}/certificate`} className="mt-3 inline-block rounded-lg bg-brand-700 px-4 py-2 font-semibold text-white">
                    प्रमाण पत्र देखें / प्रिंट करें
                  </Link>
                )}
              </Card>
            )}

            <Card title="इतिहास">
              <Timeline events={events} />
            </Card>
          </div>
        </div>
      </main>
    </>
  );
}

function ActionCard({ app, user, owner }: { app: Application; user: User; owner: User["role"] | undefined }) {
  if (isClosed(app.status)) {
    return (
      <Card title="कार्यवाही">
        <p className="text-stone-600">इस आवेदन पर अंतिम निर्णय हो चुका है: {STATUS_LABEL[app.status]}।</p>
      </Card>
    );
  }
  if (owner !== user.role) {
    return (
      <Card title="कार्यवाही">
        <p className="text-stone-600">यह आवेदन अभी {owner ? ROLE_LABEL[owner] : ""} के पास है ({STATUS_LABEL[app.status]})। आप केवल देख सकते हैं।</p>
      </Card>
    );
  }
  const returnTo = returnTargets(app.status, user.role).filter((s): s is ReturnTarget => s === "LEKHPAL" || s === "RI");
  const today = new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" });
  return (
    <section className="rounded-2xl border-2 border-brand-600 bg-white p-5 shadow-sm">
      <h2 className="mb-4 text-lg font-bold text-brand-800">आपकी कार्यवाही · {STATUS_LABEL[app.status]}</h2>
      {app.status === "LEKHPAL" && <LekhpalPanel app={app} today={today} />}
      {app.status === "WITH_APPLICANT" && <WithApplicantPanel app={app} />}
      {app.status === "RI" && <RiPanel app={app} returnTo={returnTo} />}
      {app.status === "TEHSILDAR" && (
        <TehsildarPanel app={app} returnTo={returnTo} verifiedIncome={total(effectiveIncome(app))} />
      )}
    </section>
  );
}

function Card({ title, hint, children }: { title: string; hint?: string; children: React.ReactNode }) {
  return (
    <section className="rounded-2xl border border-stone-200 bg-white p-5">
      <h2 className="mb-3 flex flex-wrap items-baseline justify-between gap-2 text-lg font-semibold">
        {title}
        {hint && <span className="text-sm font-normal text-stone-500">{hint}</span>}
      </h2>
      {children}
    </section>
  );
}

const STEP_LABEL = { LEKHPAL: "लेखपाल जाँच", RI: "राजस्व निरीक्षक", TEHSILDAR: "तहसीलदार निर्णय" } as const;

function Stepper({ status }: { status: Status }) {
  const current = status === "WITH_APPLICANT" ? 0 : isClosed(status) ? STAGES.length : STAGES.indexOf(status as (typeof STAGES)[number]);
  return (
    <ol className="mt-5 grid grid-cols-3 gap-2 text-center text-xs sm:text-sm">
      {STAGES.map((s, i) => {
        const state = i < current ? "done" : i === current ? "now" : "next";
        return (
          <li key={s} className="space-y-1.5">
            <div className={`h-2 rounded-full ${state === "done" ? "bg-brand-600" : state === "now" ? "bg-amber-400" : "bg-stone-200"}`} />
            <span className={state === "now" ? "font-bold text-stone-900" : "text-stone-500"}>
              {state === "done" ? "✓ " : ""}
              {STEP_LABEL[s]}
            </span>
          </li>
        );
      })}
    </ol>
  );
}

function Facts({ rows }: { rows: [string, string][] }) {
  return (
    <dl className="grid grid-cols-1 gap-x-6 gap-y-2 sm:grid-cols-2">
      {rows.map(([k, v]) => (
        <div key={k} className="flex justify-between gap-3 border-b border-stone-100 pb-1.5 sm:block sm:border-0">
          <dt className="text-sm text-stone-500">{k}</dt>
          <dd className="font-medium">{v}</dd>
        </div>
      ))}
    </dl>
  );
}

function limitText(app: Application) {
  const limit = purposeLimit(app.purpose, app.applicant.area);
  return limit === null ? "लागू नहीं" : formatRupees(limit);
}

function IncomeTable({ declared, verified }: { declared: IncomeLine[]; verified: IncomeLine[] | null }) {
  const sources = [...new Set([...declared, ...(verified ?? [])].map((l) => l.source))];
  return (
    <table className="w-full text-sm">
      <thead className="text-left text-stone-500">
        <tr>
          <th className="pb-2 font-medium">स्रोत</th>
          <th className="pb-2 text-right font-medium">घोषित</th>
          {verified && <th className="pb-2 text-right font-medium">सत्यापित</th>}
        </tr>
      </thead>
      <tbody>
        {sources.map((s) => (
          <tr key={s} className="border-t border-stone-100">
            <td className="py-2">{SOURCE_LABEL[s]}</td>
            <td className="py-2 text-right tabular-nums">{formatRupees(amountOf(declared, s))}</td>
            {verified && <td className="py-2 text-right tabular-nums">{formatRupees(amountOf(verified, s))}</td>}
          </tr>
        ))}
        <tr className="border-t-2 border-stone-300 font-bold">
          <td className="py-2">कुल वार्षिक</td>
          <td className="py-2 text-right tabular-nums">{formatRupees(total(declared))}</td>
          {verified && <td className="py-2 text-right tabular-nums">{formatRupees(total(verified))}</td>}
        </tr>
      </tbody>
    </table>
  );
}

function Documents({ app }: { app: Application }) {
  const required = requiredDocuments(app);
  const kinds = [...new Set([...required, ...app.documents.map((d) => d.kind)])];
  return (
    <ul className="grid gap-2 sm:grid-cols-2">
      {kinds.map((k) => {
        const doc = app.documents.find((d) => d.kind === k);
        return (
          <li key={k} className={`flex items-start gap-2 rounded-lg border px-3 py-2 text-sm ${doc ? "border-stone-200" : "border-rose-300 bg-rose-50"}`}>
            <span aria-hidden className={doc ? "text-emerald-700" : "text-rose-700"}>{doc ? "✓" : "✗"}</span>
            <span>
              <span className="font-medium">{DOC_LABEL[k]}</span>
              {!doc && <span className="block text-rose-800">संलग्न नहीं</span>}
              {doc?.nameOnDocument && <span className="block text-stone-500">नाम: {doc.nameOnDocument}</span>}
              {doc?.landHectares !== undefined && <span className="block text-stone-500">भूमि: {doc.landHectares} हेक्टेयर</span>}
            </span>
          </li>
        );
      })}
    </ul>
  );
}

function Timeline({ events }: { events: WorkflowEvent[] }) {
  return (
    <ol className="relative space-y-4 border-l-2 border-stone-200 pl-5">
      {[...events].reverse().map((e) => (
        <li key={e.id} className="relative">
          <span aria-hidden className="absolute top-1.5 -left-[27px] size-3 rounded-full border-2 border-white bg-brand-600" />
          <div className="flex flex-wrap items-baseline justify-between gap-x-3">
            <span className="font-semibold">{ACTION_LABEL[e.action]}</span>
            <time className="text-xs text-stone-500">{formatDateTime(e.at)}</time>
          </div>
          <div className="text-sm text-stone-600">
            {e.actorName} ({ROLE_LABEL[e.actorRole]}) → {STATUS_LABEL[e.to]}
            {e.ai && <span className="ml-2 rounded-full bg-violet-100 px-2 py-0.5 text-xs text-violet-900">✦ AI ड्राफ़्ट से</span>}
          </div>
          {e.note && <p className="mt-1 text-sm">{e.note}</p>}
        </li>
      ))}
    </ol>
  );
}

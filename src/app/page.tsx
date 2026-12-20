import Link from "next/link";
import { requireUser } from "@/server/auth";
import { listApplications } from "@/server/repo";
import { AppHeader } from "@/components/AppHeader";
import { DaysLeft, StatusBadge } from "@/components/Badges";
import { ACTION_LABEL, formatDate, formatRupees, PURPOSE_LABEL, ROLE_LABEL, STATUS_LABEL } from "@/domain/labels";
import { checkApplication, daysLeft, priority, total } from "@/domain/rules";
import { isClosed, STAGE_OWNER } from "@/domain/workflow";
import type { ActionType, Application, Status } from "@/domain/types";

export const dynamic = "force-dynamic";

type Search = { view?: string; done?: string; action?: string };

export default async function Dashboard({ searchParams }: { searchParams: Promise<Search> }) {
  const user = await requireUser();
  const { view, done, action } = await searchParams;
  const now = new Date();
  const apps = listApplications();

  const mine = apps
    .filter((a) => STAGE_OWNER[a.status] === user.role)
    .map((app) => ({ app, p: priority(app, now) }))
    .sort((x, y) => y.p.score - x.p.score || x.p.daysLeft - y.p.daysLeft);
  const actionable = mine.filter(({ app }) => app.status !== "WITH_APPLICANT");
  const waiting = mine.filter(({ app }) => app.status === "WITH_APPLICANT");

  const stats = [
    { label: "मेरे पास लंबित", value: actionable.length, tone: "text-brand-800" },
    { label: "समय-सीमा पार", value: actionable.filter(({ p }) => p.daysLeft < 0).length, tone: "text-rose-700" },
    { label: "3 दिन में देय", value: actionable.filter(({ p }) => p.daysLeft >= 0 && p.daysLeft <= 3).length, tone: "text-amber-700" },
    { label: "आवेदक से प्रतीक्षित", value: waiting.length, tone: "text-stone-700" },
  ];

  return (
    <>
      <AppHeader user={user} active="queue" />
      <main className="mx-auto max-w-6xl space-y-6 px-4 py-6">
        {done && (
          <div role="status" className="rounded-xl border border-emerald-300 bg-emerald-50 p-4 text-emerald-900">
            ✓ आवेदन <strong>{done}</strong>: {action && Object.hasOwn(ACTION_LABEL, action) ? ACTION_LABEL[action as ActionType] : "कार्यवाही दर्ज"}। अगला आवेदन नीचे है।
          </div>
        )}

        <div>
          <h1 className="text-2xl font-bold">नमस्ते, {user.name} जी</h1>
          <p className="text-stone-600">
            {actionable.length > 0
              ? `${ROLE_LABEL[user.role]} के रूप में आपके पास ${actionable.length} आवेदन हैं। सबसे ज़रूरी सबसे ऊपर है।`
              : "आपके पास कोई आवेदन लंबित नहीं है।"}
          </p>
        </div>

        <dl className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          {stats.map((s) => (
            <div key={s.label} className="rounded-xl border border-stone-200 bg-white p-4">
              <dt className="text-sm text-stone-600">{s.label}</dt>
              <dd className={`text-3xl font-bold ${s.tone}`}>{s.value}</dd>
            </div>
          ))}
        </dl>

        <div className="flex gap-2 border-b border-stone-300">
          <Tab href="/" on={view !== "all"} label="मेरी कतार" />
          <Tab href="/?view=all" on={view === "all"} label={`सभी आवेदन (${apps.length})`} />
        </div>

        {view === "all" ? (
          <AllApplications apps={apps} now={now} />
        ) : (
          <section className="space-y-3">
            {actionable.map(({ app, p }) => (
              <QueueCard key={app.id} app={app} reasons={p.reasons} daysLeft={p.daysLeft} />
            ))}
            {waiting.length > 0 && (
              <>
                <h2 className="pt-4 text-lg font-semibold text-stone-700">आवेदक से कमी पूर्ति की प्रतीक्षा</h2>
                {waiting.map(({ app, p }) => (
                  <QueueCard key={app.id} app={app} reasons={[]} daysLeft={p.daysLeft} />
                ))}
              </>
            )}
          </section>
        )}
      </main>
    </>
  );
}

function Tab({ href, on, label }: { href: string; on: boolean; label: string }) {
  return (
    <Link href={href} className={`-mb-px border-b-2 px-3 py-2 font-medium ${on ? "border-brand-700 text-brand-800" : "border-transparent text-stone-500"}`}>
      {label}
    </Link>
  );
}

function QueueCard({ app, reasons, daysLeft }: { app: Application; reasons: string[]; daysLeft: number }) {
  const flags = checkApplication(app);
  const rail = daysLeft < 0 ? "bg-rose-600" : daysLeft <= 3 ? "bg-amber-400" : "bg-stone-300";
  return (
    <Link href={`/a/${app.id}`} className="flex overflow-hidden rounded-xl border border-stone-200 bg-white shadow-sm transition hover:border-brand-600 hover:shadow">
      <span aria-hidden className={`w-1.5 shrink-0 ${rail}`} />
      <div className="flex-1 space-y-2 p-4">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div>
            <div className="text-lg font-semibold leading-snug">
              {app.applicant.name} <span className="font-normal text-stone-500">{app.applicant.relation} {app.applicant.relativeName}</span>
            </div>
            <div className="text-sm text-stone-600">
              {app.id} · ग्राम {app.applicant.village} · {PURPOSE_LABEL[app.purpose]} · घोषित {formatRupees(total(app.declaredIncome))}
            </div>
          </div>
          <div className="flex items-center gap-2">
            {app.status === "WITH_APPLICANT" && <StatusBadge status={app.status} />}
            <DaysLeft days={daysLeft} />
          </div>
        </div>
        {(reasons.length > 0 || flags.length > 0) && (
          <ul className="flex flex-wrap gap-1.5 text-xs">
            {reasons.map((r) => (
              <li key={r} className="rounded-full bg-stone-100 px-2 py-0.5 font-medium text-stone-700">{r}</li>
            ))}
            {flags.length > 0 && (
              <li className={`rounded-full px-2 py-0.5 font-medium ${flags.some((f) => f.severity === "high") ? "bg-rose-100 text-rose-900" : "bg-amber-100 text-amber-900"}`}>
                ⚑ {flags.length} जाँच बिंदु
              </li>
            )}
          </ul>
        )}
      </div>
      <span aria-hidden className="flex items-center pr-4 text-2xl text-stone-400">›</span>
    </Link>
  );
}

const ORDER: Status[] = ["LEKHPAL", "WITH_APPLICANT", "RI", "TEHSILDAR", "APPROVED", "REJECTED"];

function AllApplications({ apps, now }: { apps: Application[]; now: Date }) {
  const sorted = [...apps].sort((a, b) => ORDER.indexOf(a.status) - ORDER.indexOf(b.status) || a.dueAt.localeCompare(b.dueAt));
  return (
    <div className="overflow-x-auto rounded-xl border border-stone-200 bg-white">
      <table className="w-full text-left text-sm">
        <thead className="bg-stone-50 text-stone-600">
          <tr>
            <th className="p-3 font-medium">आवेदक</th>
            <th className="p-3 font-medium">चरण</th>
            <th className="p-3 font-medium">प्राप्ति</th>
            <th className="p-3 font-medium">समय-सीमा</th>
          </tr>
        </thead>
        <tbody>
          {sorted.map((a) => (
            <tr key={a.id} className="border-t border-stone-100">
              <td className="p-3">
                <Link href={`/a/${a.id}`} className="font-medium text-brand-800 underline-offset-2 hover:underline">{a.applicant.name}</Link>
                <div className="text-xs text-stone-500">{a.id}</div>
              </td>
              <td className="p-3"><StatusBadge status={a.status} /></td>
              <td className="p-3 whitespace-nowrap">{formatDate(a.submittedAt)}</td>
              <td className="p-3">
                {isClosed(a.status) ? <span className="text-stone-500">{STATUS_LABEL[a.status]}</span> : <DaysLeft days={daysLeft(a.dueAt, now)} />}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

import Link from "next/link";
import { notFound } from "next/navigation";
import { requireUser } from "@/server/auth";
import { getApplication, listEvents } from "@/server/repo";
import { applicantRef } from "@/domain/drafts";
import { formatDate, formatRupees, OFFICE, OFFICE_NAME } from "@/domain/labels";
import { PrintButton } from "./PrintButton";

export const dynamic = "force-dynamic";

export default async function CertificatePage({ params }: { params: Promise<{ id: string }> }) {
  await requireUser();
  const { id } = await params;
  const app = getApplication(id);
  if (!app || app.decision?.outcome !== "APPROVED" || app.decision.certifiedIncome === null) notFound();
  const approval = listEvents(app.id).findLast((e) => e.action === "APPROVE")!;

  return (
    <main className="mx-auto max-w-3xl px-4 py-6">
      <div className="no-print mb-4 flex justify-between">
        <Link href={`/a/${app.id}`} className="text-sm font-medium text-brand-700">← आवेदन पर वापस</Link>
        <PrintButton />
      </div>
      <article className="relative space-y-6 border-4 border-double border-stone-700 bg-white p-8 sm:p-12">
        <div aria-hidden className="pointer-events-none absolute inset-0 flex items-center justify-center text-7xl font-bold text-stone-100 -rotate-12 select-none">
          नमूना · डेमो
        </div>
        <header className="relative text-center">
          <p className="text-sm">कार्यालय तहसीलदार, {OFFICE_NAME}</p>
          <h1 className="mt-2 text-3xl font-bold">आय प्रमाण पत्र</h1>
          <p className="mt-1 text-sm text-stone-600">प्रमाण पत्र संख्या: {app.id} · दिनांक: {formatDate(approval.at)}</p>
        </header>
        <p className="relative text-lg leading-loose">
          प्रमाणित किया जाता है कि {applicantRef(app)}, तहसील {OFFICE.tehsil}, जनपद {OFFICE.district}, उत्तर प्रदेश के
          परिवार की समस्त स्रोतों से वार्षिक आय{" "}
          <strong className="text-xl">{formatRupees(app.decision.certifiedIncome)}</strong> है।
        </p>
        <p className="relative text-sm text-stone-600">यह प्रमाण पत्र लेखपाल की स्थलीय आख्या एवं राजस्व निरीक्षक की संस्तुति के आधार पर जारी किया गया है।</p>
        <footer className="relative flex justify-end pt-8 text-right">
          <div>
            <p className="font-semibold">{approval.actorName}</p>
            <p className="text-sm">तहसीलदार, {OFFICE.tehsil}</p>
            <p className="text-xs text-stone-500">इलेक्ट्रॉनिक रूप से स्वीकृत (डेमो) · {formatDate(approval.at)}</p>
          </div>
        </footer>
      </article>
    </main>
  );
}

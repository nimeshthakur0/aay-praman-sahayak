import { requireUser } from "@/server/auth";
import { listApplications, listEvents } from "@/server/repo";
import { AI_MODEL } from "@/server/ai";
import { AppHeader } from "@/components/AppHeader";
import { computeMetrics } from "@/domain/metrics";
import { SLA_DAYS } from "@/domain/rules";

export const dynamic = "force-dynamic";

const pct = (x: number | null) => (x === null ? "—" : `${Math.round(x * 100)}%`);
const days = (x: number | null) => (x === null ? "—" : `${x.toFixed(1)} दिन`);

export default async function ImpactPage() {
  const user = await requireUser();
  const m = computeMetrics(listApplications(), listEvents(), new Date());

  const groups: { title: string; why: string; items: [string, string, string][] }[] = [
    {
      title: "गति",
      why: `आवेदक को प्रमाण पत्र समय-सीमा में मिले, यही मुख्य परिणाम है। डेमो में जनहित गारंटी अधिनियम की सीमा ${SLA_DAYS} दिन मानी गई है।`,
      items: [
        ["निर्णय तक माध्यिका समय", days(m.medianDaysToDecision), `${m.closed} निस्तारित आवेदनों पर`],
        ["समय-सीमा में निस्तारित", pct(m.closedWithinSla), `${SLA_DAYS} दिन के भीतर`],
        ["अभी विलंबित खुले आवेदन", String(m.openOverdue), `${m.open} खुले आवेदनों में से`],
      ],
    },
    {
      title: "हर चरण में लगा समय",
      why: "कौन सा चरण अटकता है, यह दिखता है तो वहाँ स्टाफ़ या प्रक्रिया बदली जा सकती है। अभी रुकी फ़ाइलें भी अब तक के समय के साथ गिनी जाती हैं।",
      items: [
        ["लेखपाल जाँच", days(m.medianDaysInStage.LEKHPAL), "माध्यिका"],
        ["राजस्व निरीक्षक", days(m.medianDaysInStage.RI), "माध्यिका"],
        ["तहसीलदार", days(m.medianDaysInStage.TEHSILDAR), "माध्यिका"],
      ],
    },
    {
      title: "गुणवत्ता",
      why: "तेज़ी तभी काम की है जब फ़ाइलें बार-बार वापस न लौटें।",
      items: [["कम से कम एक बार लौटाए गए आवेदन", pct(m.returnRate), "कम होना बेहतर"]],
    },
    {
      title: "AI कितना काम आया",
      why: "AI ड्राफ़्ट को अधिकारी ने कितना बदला, इससे पता चलता है कि सुझाव भरोसेमंद हैं या नहीं।",
      items: [
        ["AI ड्राफ़्ट से हुई कार्यवाहियाँ", pct(m.aiAssistedShare), "आख्या, संस्तुति और आदेश"],
        ["लगभग बिना बदलाव स्वीकार", pct(m.aiKeptShare), "10% से कम अक्षर बदले"],
        ["ड्राफ़्ट में औसत बदलाव", pct(m.medianAiEdit), "माध्यिका"],
      ],
    },
  ];

  return (
    <>
      <AppHeader user={user} active="impact" />
      <main className="mx-auto max-w-6xl space-y-6 px-4 py-6">
        <div>
          <h1 className="text-2xl font-bold">प्रभाव</h1>
          <p className="text-stone-600">ये आँकड़े हर आवेदन के इतिहास से अपने-आप निकलते हैं। कोई अलग रजिस्टर नहीं भरना पड़ता।</p>
        </div>
        {groups.map((g) => (
          <section key={g.title} className="space-y-3">
            <div>
              <h2 className="text-lg font-semibold">{g.title}</h2>
              <p className="text-sm text-stone-600">{g.why}</p>
            </div>
            <dl className="grid gap-3 sm:grid-cols-3">
              {g.items.map(([label, value, sub]) => (
                <div key={label} className="rounded-xl border border-stone-200 bg-white p-4">
                  <dt className="text-sm text-stone-600">{label}</dt>
                  <dd className="text-3xl font-bold text-brand-800">{value}</dd>
                  <dd className="text-xs text-stone-500">{sub}</dd>
                </div>
              ))}
            </dl>
          </section>
        ))}
        <p className="text-xs text-stone-500">डेमो डेटा पर आधारित। AI मॉडल: {AI_MODEL}।</p>
      </main>
    </>
  );
}

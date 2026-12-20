import { redirect } from "next/navigation";
import { currentUser } from "@/server/auth";
import { DEMO_PASSWORD, DEMO_USERS } from "@/server/seed";
import { OFFICE_NAME, ROLE_LABEL } from "@/domain/labels";
import { resetDemoAction } from "../actions";
import { LoginForm } from "./LoginForm";

const ROLE_HINT = {
  LEKHPAL: "स्थलीय जाँच कर आख्या लगाते हैं",
  RI: "आख्या जाँच कर संस्तुति देते हैं",
  TEHSILDAR: "अंतिम निर्णय लेते हैं",
} as const;

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ reset?: string }> }) {
  if (await currentUser()) redirect("/");
  const { reset } = await searchParams;
  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col justify-center gap-6 px-4 py-10">
      <div className="text-center">
        <h1 className="text-3xl font-bold text-brand-800">आय प्रमाण सहायक</h1>
        <p className="mt-1 text-stone-600">{OFFICE_NAME} · आय प्रमाण पत्र आवेदनों का कार्य-प्रवाह</p>
      </div>
      {reset && <p className="rounded-lg bg-emerald-50 p-3 text-center text-sm text-emerald-900">डेमो डेटा फिर से तैयार कर दिया गया है।</p>}
      <LoginForm
        demoUsers={DEMO_USERS.map((u) => ({ id: u.id, label: ROLE_LABEL[u.role], name: u.name, hint: ROLE_HINT[u.role] }))}
        demoPassword={DEMO_PASSWORD}
      />
      <form action={resetDemoAction} className="text-center">
        <button className="text-sm text-stone-500 underline hover:text-stone-800">डेमो डेटा रीसेट करें</button>
      </form>
    </main>
  );
}

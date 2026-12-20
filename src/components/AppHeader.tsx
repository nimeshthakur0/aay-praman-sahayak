import Link from "next/link";
import { logoutAction } from "@/app/actions";
import { OFFICE_NAME } from "@/domain/labels";
import type { User } from "@/domain/types";

export function AppHeader({ user, active }: { user: User; active: "queue" | "impact" }) {
  const tab = (href: string, label: string, on: boolean) => (
    <Link
      href={href}
      className={`rounded-full px-4 py-1.5 text-sm font-medium ${on ? "bg-white text-brand-800" : "text-brand-100 hover:bg-brand-700"}`}
    >
      {label}
    </Link>
  );
  return (
    <header className="no-print bg-brand-800 text-white">
      <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-4 py-3">
        <Link href="/" className="leading-tight">
          <div className="text-lg font-bold">आय प्रमाण सहायक</div>
          <div className="text-xs text-brand-100">{OFFICE_NAME}</div>
        </Link>
        <nav className="flex gap-1">
          {tab("/", "कार्य सूची", active === "queue")}
          {tab("/impact", "प्रभाव", active === "impact")}
        </nav>
        <div className="flex items-center gap-3 text-right">
          <div className="leading-tight">
            <div className="text-sm font-semibold">{user.name}</div>
            <div className="text-xs text-brand-100">{user.designation}</div>
          </div>
          <form action={logoutAction}>
            <button className="rounded-lg border border-brand-600 px-3 py-1.5 text-sm hover:bg-brand-700">लॉग आउट</button>
          </form>
        </div>
      </div>
    </header>
  );
}

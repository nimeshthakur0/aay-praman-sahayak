import { STATUS_LABEL } from "@/domain/labels";
import type { Severity } from "@/domain/rules";
import type { Status } from "@/domain/types";

const STATUS_STYLE: Record<Status, string> = {
  LEKHPAL: "bg-sky-100 text-sky-900",
  RI: "bg-violet-100 text-violet-900",
  TEHSILDAR: "bg-amber-100 text-amber-900",
  WITH_APPLICANT: "bg-stone-200 text-stone-800",
  APPROVED: "bg-emerald-100 text-emerald-900",
  REJECTED: "bg-rose-100 text-rose-900",
};

export function StatusBadge({ status }: { status: Status }) {
  return <span className={`inline-block rounded-full px-2.5 py-0.5 text-xs font-semibold ${STATUS_STYLE[status]}`}>{STATUS_LABEL[status]}</span>;
}

export function DaysLeft({ days }: { days: number }) {
  const style = days < 0 ? "bg-rose-600 text-white" : days <= 3 ? "bg-amber-400 text-amber-950" : "bg-stone-200 text-stone-700";
  const label = days < 0 ? `${-days} दिन विलंब` : days === 0 ? "आज अंतिम दिन" : `${days} दिन शेष`;
  return <span className={`inline-block whitespace-nowrap rounded-md px-2 py-0.5 text-xs font-bold ${style}`}>{label}</span>;
}

export const SEVERITY_STYLE: Record<Severity, string> = {
  high: "border-rose-300 bg-rose-50 text-rose-900",
  medium: "border-amber-300 bg-amber-50 text-amber-950",
  low: "border-stone-300 bg-stone-50 text-stone-800",
};

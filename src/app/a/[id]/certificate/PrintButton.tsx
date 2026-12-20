"use client";

export function PrintButton() {
  return (
    <button onClick={() => window.print()} className="rounded-lg bg-brand-700 px-4 py-2 text-sm font-semibold text-white">
      प्रिंट करें
    </button>
  );
}

"use client";

import { useActionState, useRef } from "react";
import { loginAction, type FormState } from "../actions";

type DemoUser = { id: string; label: string; name: string; hint: string };

export function LoginForm({ demoUsers, demoPassword }: { demoUsers: DemoUser[]; demoPassword: string }) {
  const [state, formAction, pending] = useActionState<FormState, FormData>(loginAction, { error: null });
  const form = useRef<HTMLFormElement>(null);

  const quickLogin = (id: string) => {
    const f = form.current;
    if (!f) return;
    (f.elements.namedItem("username") as HTMLInputElement).value = id;
    (f.elements.namedItem("password") as HTMLInputElement).value = demoPassword;
    f.requestSubmit();
  };

  return (
    <div className="space-y-5">
      <section className="space-y-2">
        <h2 className="text-sm font-semibold text-stone-600">डेमो: एक भूमिका चुनें</h2>
        {demoUsers.map((u) => (
          <button
            key={u.id}
            type="button"
            disabled={pending}
            onClick={() => quickLogin(u.id)}
            className="flex w-full items-center justify-between rounded-xl border border-stone-300 bg-white p-4 text-left shadow-sm hover:border-brand-600 disabled:opacity-60"
          >
            <span>
              <span className="block text-lg font-semibold text-brand-800">{u.label}</span>
              <span className="block text-sm text-stone-600">
                {u.name} · {u.hint}
              </span>
            </span>
            <span aria-hidden className="text-2xl text-brand-600">→</span>
          </button>
        ))}
      </section>

      <form ref={form} action={formAction} className="space-y-3 rounded-xl border border-stone-300 bg-white p-4">
        <label className="block">
          <span className="text-sm font-medium">उपयोगकर्ता नाम</span>
          <input name="username" autoComplete="username" required className="mt-1 w-full rounded-lg border border-stone-300 px-3 py-2.5 text-base" />
        </label>
        <label className="block">
          <span className="text-sm font-medium">पासवर्ड</span>
          <input name="password" type="password" autoComplete="current-password" required className="mt-1 w-full rounded-lg border border-stone-300 px-3 py-2.5 text-base" />
        </label>
        {state.error && <p className="text-sm text-rose-700">{state.error}</p>}
        <button disabled={pending} className="w-full rounded-lg bg-brand-700 py-3 text-base font-semibold text-white hover:bg-brand-800 disabled:opacity-60">
          {pending ? "प्रवेश हो रहा है…" : "प्रवेश करें"}
        </button>
        <p className="text-center text-xs text-stone-500">
          डेमो लॉगिन: lekhpal / ri / tehsildar · पासवर्ड {demoPassword}
        </p>
      </form>
    </div>
  );
}

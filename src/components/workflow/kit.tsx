"use client";

import { useActionState, useEffect, useRef, useState, useTransition } from "react";
import { useFormStatus } from "react-dom";
import { act, runAssist, type FormState } from "@/app/actions";
import type { AssistKind, AssistResult, ReportInput } from "@/server/ai";
import type { ActionType } from "@/domain/types";

export function useAssist<K extends AssistKind>(appId: string, kind: K) {
  const [result, setResult] = useState<AssistResult<K> | null>(null);
  const [failed, setFailed] = useState(false);
  const [pending, start] = useTransition();
  const run = (report?: ReportInput) =>
    new Promise<AssistResult<K> | null>((resolve) =>
      start(async () => {
        setFailed(false);
        const r = await runAssist(appId, kind, report).catch(() => null);
        setFailed(r === null);
        setResult(r);
        resolve(r);
      }),
    );
  return { result, pending, failed, run };
}

/** Text the officer will submit, remembering the AI draft it started from so the edit can be measured. */
export function useDraft(initial = "") {
  const [text, setText] = useState(initial);
  const [aiDraft, setAiDraft] = useState<string | null>(null);
  return {
    text,
    setText,
    aiDraft,
    fromAi: (draft: string) => {
      setText(draft);
      setAiDraft(draft);
    },
  };
}

export type Draft = ReturnType<typeof useDraft>;

export function AiButton({ onClick, pending, children }: { onClick: () => void; pending: boolean; children: React.ReactNode }) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={pending}
      className="inline-flex items-center gap-2 rounded-lg border border-violet-300 bg-violet-50 px-3 py-2 text-sm font-semibold text-violet-900 hover:bg-violet-100 disabled:opacity-60"
    >
      <span aria-hidden>✦</span>
      {pending ? "AI सोच रहा है…" : children}
    </button>
  );
}

export function AiBox({ source, children }: { source: "claude" | "rules"; children: React.ReactNode }) {
  return (
    <div className="space-y-3 rounded-xl border border-violet-200 bg-violet-50/60 p-4 text-sm">
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
        <span className="font-semibold text-violet-900">✦ AI सुझाव · अंतिम निर्णय आपका</span>
        <span className="rounded-full bg-white px-2 py-0.5 text-violet-800">{source === "claude" ? "Claude Haiku" : "नियम-आधारित ड्राफ़्ट (AI उपलब्ध नहीं)"}</span>
      </div>
      {children}
    </div>
  );
}

export function AiFailed() {
  return <p className="text-sm text-rose-700">AI सुझाव नहीं मिल सका। आप स्वयं भरकर आगे बढ़ सकते हैं।</p>;
}

export function DraftField({ draft, label, rows = 6, placeholder }: { draft: Draft; label: string; rows?: number; placeholder?: string }) {
  const edited = draft.aiDraft !== null && draft.aiDraft !== draft.text;
  return (
    <label className="block">
      <span className="flex items-center justify-between text-sm font-medium">
        {label}
        {draft.aiDraft !== null && (
          <span className="text-xs font-normal text-violet-800">{edited ? "AI ड्राफ़्ट · आपने संपादित किया" : "AI ड्राफ़्ट · पढ़कर जाँचें"}</span>
        )}
      </span>
      <textarea
        name="text"
        required
        rows={rows}
        value={draft.text}
        placeholder={placeholder}
        onChange={(e) => draft.setText(e.target.value)}
        className="mt-1 w-full rounded-lg border border-stone-300 bg-white px-3 py-2 text-base leading-relaxed"
      />
      {draft.aiDraft !== null && <input type="hidden" name="aiDraft" value={draft.aiDraft} />}
    </label>
  );
}

type SpeechRecognitionLike = {
  lang: string;
  interimResults: boolean;
  continuous: boolean;
  onresult: ((e: { resultIndex: number; results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
};

/** Hindi dictation through the browser's speech recogniser, for notes taken standing in a field. */
export function VoiceButton({ onText }: { onText: (text: string) => void }) {
  const [supported, setSupported] = useState(false);
  const [listening, setListening] = useState(false);
  const rec = useRef<SpeechRecognitionLike | null>(null);
  const onTextRef = useRef(onText);
  onTextRef.current = onText;

  useEffect(() => {
    const w = window as unknown as { SpeechRecognition?: new () => SpeechRecognitionLike; webkitSpeechRecognition?: new () => SpeechRecognitionLike };
    const Ctor = w.SpeechRecognition ?? w.webkitSpeechRecognition;
    if (!Ctor) return;
    const r = new Ctor();
    r.lang = "hi-IN";
    r.interimResults = false;
    r.continuous = true;
    r.onresult = (e) => {
      for (let i = e.resultIndex; i < e.results.length; i++) {
        const t = e.results[i]?.[0]?.transcript;
        if (t) onTextRef.current(t.trim());
      }
    };
    r.onend = () => setListening(false);
    rec.current = r;
    setSupported(true);
    return () => r.stop();
  }, []);

  if (!supported) return null;
  return (
    <button
      type="button"
      onClick={() => {
        if (listening) rec.current?.stop();
        else {
          rec.current?.start();
          setListening(true);
        }
      }}
      className={`rounded-lg border px-3 py-1.5 text-sm font-medium ${listening ? "border-rose-400 bg-rose-50 text-rose-800" : "border-stone-300 bg-white text-stone-700"}`}
    >
      {listening ? "● रिकॉर्डिंग… रोकें" : "🎤 बोलकर लिखें"}
    </button>
  );
}

export function StageForm({ appId, type, children, className = "" }: { appId: string; type: ActionType; children: React.ReactNode; className?: string }) {
  const [state, formAction] = useActionState<FormState, FormData>(act.bind(null, appId), { error: null });
  return (
    <form action={formAction} className={`space-y-4 ${className}`}>
      <input type="hidden" name="type" value={type} />
      {children}
      {state.error && <p role="alert" className="rounded-lg bg-rose-50 p-3 text-sm text-rose-800">{state.error}</p>}
    </form>
  );
}

export function SubmitButton({ children, tone = "primary", confirm }: { children: React.ReactNode; tone?: "primary" | "danger" | "secondary"; confirm?: string }) {
  const [armed, setArmed] = useState(false);
  const { pending } = useFormStatus();
  const style = {
    primary: "bg-brand-700 text-white hover:bg-brand-800",
    danger: "bg-rose-700 text-white hover:bg-rose-800",
    secondary: "border border-stone-300 bg-white text-stone-800 hover:bg-stone-50",
  }[tone];
  const base = `w-full rounded-xl px-4 py-3.5 text-base font-semibold ${style}`;
  if (confirm && !armed) {
    return (
      <button type="button" onClick={() => setArmed(true)} className={base}>
        {children}
      </button>
    );
  }
  return (
    <div className="space-y-2">
      {confirm && <p className="rounded-lg bg-amber-50 p-3 text-sm text-amber-950">{confirm}</p>}
      <div className="flex gap-2">
        {confirm && (
          <button type="button" onClick={() => setArmed(false)} className="rounded-xl border border-stone-300 bg-white px-4 py-3 text-base">
            रद्द
          </button>
        )}
        <button type="submit" disabled={pending} className={`${base} disabled:opacity-60`}>
          {pending ? "दर्ज हो रहा है…" : confirm ? "हाँ, पुष्टि करें" : children}
        </button>
      </div>
    </div>
  );
}

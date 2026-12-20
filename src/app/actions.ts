"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { assist, type AssistKind, type AssistResult, type ReportInput } from "@/server/ai";
import { login, logout, requireUser } from "@/server/auth";
import { resetDemo } from "@/server/db";
import { getApplication, listEvents, transition } from "@/server/repo";
import { parseActionForm, ReportInputSchema } from "@/domain/forms";
import { TransitionError } from "@/domain/workflow";
import type { Status } from "@/domain/types";

export type FormState = { error: string | null };

export async function act(id: string, _prev: FormState, formData: FormData): Promise<FormState> {
  const user = await requireUser();
  const form = parseActionForm(Object.fromEntries(formData));
  if (!form.ok) return { error: form.error };
  try {
    transition(id, user, form.action, form.note, form.ai);
  } catch (error) {
    if (error instanceof TransitionError) return { error: "यह आवेदन अब इस चरण में नहीं है। पेज दोबारा खोलें।" };
    throw error;
  }
  revalidatePath("/", "layout");
  redirect(`/?done=${encodeURIComponent(id)}&action=${form.action.type}`);
}

/** Each AI step belongs to one stage; its owner can ask for it only while the file is there. */
const ASSIST_STAGE: Record<AssistKind, Status> = {
  VISIT_BRIEF: "LEKHPAL",
  DRAFT_REPORT: "LEKHPAL",
  RI_REVIEW: "RI",
  DECISION: "TEHSILDAR",
};

export async function runAssist<K extends AssistKind>(id: string, kind: K, report?: ReportInput): Promise<AssistResult<K> | null> {
  const user = await requireUser();
  const app = getApplication(id);
  if (!app || app.status !== ASSIST_STAGE[kind] || user.role !== ASSIST_STAGE[kind]) return null;
  const parsed = report === undefined ? undefined : ReportInputSchema.safeParse(report);
  if (parsed && !parsed.success) return null;
  return assist(kind, { app, events: listEvents(id), report: parsed?.data });
}

export async function loginAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const ok = await login(String(formData.get("username") ?? ""), String(formData.get("password") ?? ""));
  if (!ok) return { error: "उपयोगकर्ता नाम या पासवर्ड गलत है" };
  redirect("/");
}

export async function logoutAction() {
  await logout();
  redirect("/login");
}

export async function resetDemoAction() {
  resetDemo();
  revalidatePath("/", "layout");
  redirect("/login?reset=1");
}

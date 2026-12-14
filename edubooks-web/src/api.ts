// Client for the EduBooks Django API.
// Set VITE_API_URL in .env (for example http://localhost:8000).

export const API_BASE = (import.meta.env.VITE_API_URL ?? "").replace(/\/$/, "");

export type Difficulty = "Easy" | "Medium" | "Hard";

export interface Question {
  id: number;
  subject: string;
  cls: string; // "Class 11" or "Class 12"
  chapter: string;
  concept: string;
  exams: string[];
  type: string;
  text: string;
  options: Record<"A" | "B" | "C" | "D", string | null>;
  numAnswer: number | null;
  answer: string;
  solution: string;
  difficulty: Difficulty;
  status: string; // "pending" | "approved"
}

export interface Chapter {
  key: string;
  name: string;
  count: number;
}

export interface Meta {
  chapters: Chapter[];
  exams: string[];
}

export interface QuestionPage {
  count: number;
  page: number;
  pageSize: number;
  results: Question[];
}

export class AuthRequiredError extends Error {
  constructor() {
    super("Sign in required");
    this.name = "AuthRequiredError";
  }
}

async function getJson<T>(path: string, params: Record<string, string | number | undefined>): Promise<T> {
  const url = new URL(`${API_BASE}/api/${path}`, window.location.origin);
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && value !== "") url.searchParams.set(key, String(value));
  }

  const res = await fetch(url.toString(), {
    credentials: "include",
    headers: { Accept: "application/json" },
  });

  if (res.status === 401 || res.status === 403) throw new AuthRequiredError();
  if (!res.ok) throw new Error(`Request failed (${res.status})`);
  return (await res.json()) as T;
}

// Chapters and exams rarely change, so each subject and class is fetched once per visit.
const metaCache = new Map<string, Promise<Meta>>();

export function fetchMeta(subject: string, cls: string): Promise<Meta> {
  const key = `${subject}|${cls}`;
  let cached = metaCache.get(key);
  if (!cached) {
    cached = getJson<Meta>("questions/meta/", { subject, cls });
    cached.catch(() => metaCache.delete(key));
    metaCache.set(key, cached);
  }
  return cached;
}

export interface QuestionQuery {
  subject: string;
  cls: string;
  chapter?: string;
  exam?: string;
  q?: string;
  page: number;
  pageSize?: number;
}

export function fetchQuestions(query: QuestionQuery): Promise<QuestionPage> {
  return getJson<QuestionPage>("questions/", {
    subject: query.subject,
    cls: query.cls,
    chapter: query.chapter,
    exam: query.exam,
    q: query.q,
    page: query.page,
    page_size: query.pageSize,
  });
}

// ---- Sign in / sign out (Django session login) ----

/** A free Render service sleeps when idle. Asking early means it is awake by the time someone signs in. */
export function wakeServer() {
  fetch(`${API_BASE}/api/auth/csrf/`, { credentials: "include" }).catch(() => undefined);
}

let csrfToken: string | null = null;

async function getCsrfToken(): Promise<string> {
  if (!csrfToken) {
    const res = await fetch(`${API_BASE}/api/auth/csrf/`, { credentials: "include" });
    if (!res.ok) throw new Error("Could not reach the server.");
    csrfToken = ((await res.json()) as { csrfToken: string }).csrfToken;
  }
  return csrfToken;
}

export async function login(username: string, password: string): Promise<{ username: string }> {
  const token = await getCsrfToken();
  const res = await fetch(`${API_BASE}/api/auth/login/`, {
    method: "POST",
    credentials: "include",
    headers: { "Content-Type": "application/json", "X-CSRFToken": token },
    body: JSON.stringify({ username, password }),
  });
  csrfToken = null; // Django rotates the token on sign-in
  const body = (await res.json().catch(() => ({}))) as { username?: string; detail?: string };
  if (!res.ok) throw new Error(body.detail ?? "Sign-in failed. Please try again.");
  return { username: body.username ?? username };
}

export async function logout(): Promise<void> {
  const token = await getCsrfToken();
  await fetch(`${API_BASE}/api/auth/logout/`, {
    method: "POST",
    credentials: "include",
    headers: { "X-CSRFToken": token },
  });
  csrfToken = null;
}

export interface SessionUser {
  username: string;
  demo: { expires: string; limit: number } | null;
}

export async function fetchMe(): Promise<SessionUser | null> {
  const res = await fetch(`${API_BASE}/api/auth/me/`, { credentials: "include" });
  if (!res.ok) return null;
  return (await res.json()) as SessionUser;
}

// ---- Landing page enquiry form ----

export interface EnquiryInput {
  name: string;
  phone: string;
  institution: string;
  message: string;
}

export async function submitEnquiry(input: EnquiryInput): Promise<void> {
  const token = await getCsrfToken();
  const res = await fetch(`${API_BASE}/api/enquiries/`, {
    method: "POST",
    credentials: "include",
    headers: { "Content-Type": "application/json", "X-CSRFToken": token },
    body: JSON.stringify(input),
  });
  if (!res.ok) {
    const body = (await res.json().catch(() => ({}))) as { detail?: string };
    throw new Error(body.detail ?? "Could not send your enquiry. Please try again.");
  }
}

// ---- Signed-in changes (admin portal) ----

export async function send<T>(method: "POST" | "PATCH" | "DELETE", path: string, data: unknown): Promise<T> {
  const token = await getCsrfToken();
  const res = await fetch(`${API_BASE}/api/${path}`, {
    method,
    credentials: "include",
    headers: { "Content-Type": "application/json", "X-CSRFToken": token },
    body: JSON.stringify(data),
  });
  const body = (await res.json().catch(() => ({}))) as { detail?: string };
  if (res.status === 401) throw new AuthRequiredError();
  if (!res.ok) {
    csrfToken = null; // a stale token is one cause; fetch a fresh one next time
    throw new Error(body.detail ?? "That didn't work. Please try again.");
  }
  return body as T;
}

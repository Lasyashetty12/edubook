// Client for the admin portal and the signed-in user's own account.
import { API_BASE, AuthRequiredError, send } from "./api";

export interface Me {
  username: string;
  name: string;
  email: string;
  isAdmin: boolean;
  demo: { expires: string; limit: number } | null;
}

export interface ManagedUser {
  id: number;
  username: string;
  name: string;
  email: string;
  loginLimit: number;
  lastLogin: string | null;
  active: boolean;
  isAdmin: boolean;
  demoExpires: string | null;
}

export interface EnquiryRow {
  id: number;
  name: string;
  phone: string;
  institution: string;
  message: string;
  createdAt: string;
  handled: boolean;
  demo: { username: string; expires: string; ended: boolean } | null;
}

export interface AuditRow {
  id: number;
  at: string;
  actor: string;
  action: string;
  target: string;
  detail: string;
  ip: string | null;
}

export interface Paged<T> {
  count: number;
  page: number;
  pages: number;
  results: T[];
}

async function get<T>(path: string): Promise<T> {
  const res = await fetch(`${API_BASE}/api/${path}`, { credentials: "include", headers: { Accept: "application/json" } });
  if (res.status === 401) throw new AuthRequiredError();
  if (!res.ok) {
    const body = (await res.json().catch(() => ({}))) as { detail?: string };
    throw new Error(body.detail ?? `Request failed (${res.status})`);
  }
  return (await res.json()) as T;
}

export const getMe = () => get<Me>("auth/me/");

export const listUsers = (page: number, q: string, demoOnly = false) =>
  get<Paged<ManagedUser>>(`admin/users/?page=${page}&q=${encodeURIComponent(q)}${demoOnly ? "&demo=1" : ""}`);

export const deleteUser = (id: number) => send<{ ok: boolean }>("DELETE", `admin/users/${id}/`, {});

export const giveFullAccess = (id: number) => send<ManagedUser>("PATCH", `admin/users/${id}/`, { demo: false });

export const createDemo = (enquiry: number, days: number) =>
  send<{ username: string; password: string; expires: string }>("POST", `admin/enquiries/${enquiry}/demo/`, { days });

export const createUser = (input: {
  username: string;
  name: string;
  email: string;
  password: string;
  loginLimit: number;
  isAdmin: boolean;
  isDemo: boolean;
  demoDays: number;
}) => send<ManagedUser>("POST", "admin/users/", input);

export const updateUser = (id: number, input: Partial<Pick<ManagedUser, "name" | "email" | "loginLimit" | "active">>) =>
  send<ManagedUser>("PATCH", `admin/users/${id}/`, input);

export const resetPassword = (id: number, password: string) =>
  send<{ ok: boolean }>("POST", `admin/users/${id}/reset-password/`, { password });

export const changePassword = (currentPassword: string, newPassword: string) =>
  send<{ ok: boolean }>("POST", "auth/password/", { currentPassword, newPassword });

export const listEnquiries = (page: number) => get<Paged<EnquiryRow>>(`admin/enquiries/?page=${page}`);

export const setEnquiryHandled = (id: number, handled: boolean) =>
  send<EnquiryRow>("PATCH", `admin/enquiries/${id}/`, { handled });

export const listAudit = (page: number) => get<Paged<AuditRow>>(`admin/audit/?page=${page}`);

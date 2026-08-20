import { ApiError } from "./api-error";

const baseUrl = process.env.NEXT_PUBLIC_API_BASE_URL;
type Envelope<T> = { data: T };
export type ApiListEnvelope<T, Meta = unknown> = { data: T[]; meta?: Meta };

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const headers = new Headers(init?.headers);
  headers.set("Accept", "application/json");
  if (init?.body) headers.set("Content-Type", "application/json");
  if (init?.method && !["GET", "HEAD"].includes(init.method)) { const csrf = await request<{ csrfToken: string }>("/auth/csrf"); headers.set("x-csrf-token", csrf.csrfToken); }
  if (!baseUrl) throw new ApiError(0, "API base URL is not configured.");
  const response = await fetch(`${baseUrl}${path}`, { ...init, headers, cache: "no-store", credentials: "include" });
  const payload = await response.json().catch(() => null) as Envelope<T> | { error?: { message?: string }; message?: string | string[] } | null;
  if (!response.ok) { const failure = payload as { error?: { message?: string }; message?: string | string[] | { message?: string; fields?: Record<string, string> } } | null; const message = failure?.error?.message ?? failure?.message; const detail = !Array.isArray(message) && typeof message === "object" && message !== null ? message : null; const text: string | string[] | undefined = detail ? Object.values(detail.fields ?? {}).join("\n") || detail.message : typeof message === "string" || Array.isArray(message) ? message : undefined; throw new ApiError(response.status, Array.isArray(text) ? text[0] : text ?? "API request failed."); }
  return (payload as Envelope<T>).data;
}

async function upload<T>(path: string, form: FormData): Promise<T> { const csrf = await request<{ csrfToken: string }>("/auth/csrf"); if (!baseUrl) throw new ApiError(0, "API base URL is not configured."); const response = await fetch(`${baseUrl}${path}`, { method: "POST", body: form, credentials: "include", headers: { Accept: "application/json", "x-csrf-token": csrf.csrfToken } }); const payload = await response.json().catch(() => null) as Envelope<T> | { message?: string | string[] } | null; if (!response.ok) { const message = (payload as { message?: string | string[] } | null)?.message; throw new ApiError(response.status, Array.isArray(message) ? message[0] : message ?? "Upload failed."); } return (payload as Envelope<T>).data; }
export const api = { get: <T>(path: string) => request<T>(path), post: <T>(path: string, body: unknown) => request<T>(path, { method: "POST", body: JSON.stringify(body) }), patch: <T>(path: string, body: unknown) => request<T>(path, { method: "PATCH", body: JSON.stringify(body) }), upload };
export const mediaUrl = (path: string | null) => path && baseUrl ? `${baseUrl}${path}` : null;

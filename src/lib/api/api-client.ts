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
  const payload = await response.json().catch(() => null) as Envelope<T> | { error?: { message?: string } } | null;
  if (!response.ok) throw new ApiError(response.status, (payload as { error?: { message?: string } })?.error?.message ?? "API request failed.");
  return (payload as Envelope<T>).data;
}

export const api = { get: <T>(path: string) => request<T>(path), post: <T>(path: string, body: unknown) => request<T>(path, { method: "POST", body: JSON.stringify(body) }) };

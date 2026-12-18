export type ApiResult<T> =
  | { ok: true; data: T }
  | { ok: false; error: string; status: number; payload: Record<string, unknown> };

/**
 * Small typed fetch wrapper for the ORBIT API routes. Always same-origin with
 * JSON bodies; returns a discriminated result instead of throwing so client
 * components can show precise inline errors.
 */
export async function api<T = Record<string, unknown>>(
  url: string,
  options?: { method?: "GET" | "POST" | "PUT" | "PATCH" | "DELETE"; body?: unknown; signal?: AbortSignal },
): Promise<ApiResult<T>> {
  try {
    const response = await fetch(url, {
      method: options?.method ?? "GET",
      headers: options?.body !== undefined ? { "Content-Type": "application/json" } : undefined,
      body: options?.body !== undefined ? JSON.stringify(options.body) : undefined,
      credentials: "same-origin",
      signal: options?.signal,
      cache: "no-store",
    });
    let payload: Record<string, unknown> = {};
    const text = await response.text();
    if (text) {
      try {
        payload = JSON.parse(text) as Record<string, unknown>;
      } catch {
        payload = {};
      }
    }
    if (!response.ok) {
      return {
        ok: false,
        status: response.status,
        error: typeof payload.error === "string" ? payload.error : "Something went wrong. Please try again.",
        payload,
      };
    }
    return { ok: true, data: payload as T };
  } catch (error) {
    if (error instanceof DOMException && error.name === "AbortError") {
      return { ok: false, status: 0, error: "Request cancelled.", payload: {} };
    }
    return {
      ok: false,
      status: 0,
      error: "Couldn't reach the server. Check your connection and try again.",
      payload: {},
    };
  }
}

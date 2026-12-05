'use client';

export interface ApiError {
  message: string;
  code?: string;
}

export async function postJson<T = Record<string, unknown>>(
  url: string,
  body: unknown,
  method: 'POST' | 'PATCH' = 'POST',
): Promise<{ ok: true; data: T } | { ok: false; error: ApiError }> {
  try {
    const res = await fetch(url, {
      method,
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) return { ok: false, error: data.error ?? { message: 'Something went wrong. Please try again.' } };
    return { ok: true, data };
  } catch {
    return { ok: false, error: { message: 'Network error. Check your connection and try again.' } };
  }
}

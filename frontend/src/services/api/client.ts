export const API_CONFIG = {
  baseUrl: (import.meta.env.VITE_API_BASE_URL as string | undefined) || '/api/v1',
  demoModeDefault: (import.meta.env.VITE_USE_DEMO_DATA as string | undefined) !== 'false',
};

export interface ApiClientError extends Error {
  status?: number;
  endpoint: string;
}

export async function requestJson<T>(endpoint: string, init?: RequestInit): Promise<T> {
  const url = `${API_CONFIG.baseUrl.replace(/\/+$/, '')}${endpoint}`;
  const res = await fetch(url, {
    headers: {
      'Content-Type': 'application/json',
      ...(init?.headers || {}),
    },
    ...init,
  });
  if (!res.ok) {
    const err = new Error(`Backend endpoint ${url} returned ${res.status}`) as ApiClientError;
    err.status = res.status;
    err.endpoint = url;
    throw err;
  }
  return res.json() as Promise<T>;
}

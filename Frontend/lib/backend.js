const DEFAULT_API_URL = 'http://127.0.0.1:8000';

export function getBackendConfig() {
  return {
    url: (process.env.HELPDESK_API_URL || DEFAULT_API_URL).replace(/\/+$/, ''),
    apiKey: process.env.HELPDESK_API_KEY || '',
  };
}

export async function backendFetch(path, { method = 'GET', body, headers = {}, timeoutMs = 8000, requireKey = true } = {}) {
  const { url, apiKey } = getBackendConfig();
  const reqHeaders = { ...headers };
  if (requireKey && apiKey) {
    reqHeaders['X-API-Key'] = apiKey;
  }
  if (body !== undefined && !reqHeaders['Content-Type']) {
    reqHeaders['Content-Type'] = 'application/json';
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const res = await fetch(`${url}${path}`, {
      method,
      headers: reqHeaders,
      body: body !== undefined ? (typeof body === 'string' ? body : JSON.stringify(body)) : undefined,
      signal: controller.signal,
      cache: 'no-store',
    });
    return { ok: res.ok, status: res.status, response: res, offline: false };
  } catch (err) {
    return {
      ok: false,
      status: 503,
      offline: true,
      error: err?.name === 'AbortError' ? 'Backend request timed out' : 'Backend unreachable',
    };
  } finally {
    clearTimeout(timer);
  }
}

export async function backendJson(path, opts = {}) {
  const result = await backendFetch(path, opts);
  if (result.offline) {
    return { ok: false, status: 503, offline: true, data: null, error: result.error };
  }
  let data = null;
  try {
    data = await result.response.json();
  } catch {
    data = null;
  }
  return {
    ok: result.ok,
    status: result.status,
    offline: false,
    data,
    error: result.ok ? null : (data?.detail || `Backend returned ${result.status}`),
  };
}

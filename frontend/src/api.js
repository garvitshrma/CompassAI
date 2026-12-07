export async function request(path, data, options = {}) {
  const init = { credentials: "same-origin", signal: options.signal };
  if (data !== undefined) {
    const token = document.cookie.match(/(?:^|; )csrftoken=([^;]*)/)?.[1];
    init.method = "POST";
    init.headers = { "Content-Type": "application/json" };
    if (token) init.headers["X-CSRFToken"] = decodeURIComponent(token);
    init.body = JSON.stringify(data);
  }

  const response = await fetch(path, init);
  const result = await response.json().catch(() => ({}));
  if (!response.ok) {
    const error = new Error(result.error || "Compass couldn’t complete that request. Please try again.");
    error.status = response.status;
    throw error;
  }
  return result;
}

export function queryWidget(id, query, history) {
  return request(`/embed/${id}/query`, { query, history }, { signal: AbortSignal.timeout?.(28000) });
}

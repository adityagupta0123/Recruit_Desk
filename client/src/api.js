// Every call to the server goes through request(), which adds the current user's id.
let currentUserId = null;

export function setCurrentUser(id) {
  currentUserId = id;
}

async function request(path, { method = 'GET', body, file } = {}) {
  const headers = { 'x-user-id': String(currentUserId ?? '') };
  let payload;
  if (file) {
    payload = new FormData();
    payload.append('file', file);
  } else if (body !== undefined) {
    headers['Content-Type'] = 'application/json';
    payload = JSON.stringify(body);
  }

  const response = await fetch(`/api${path}`, { method, headers, body: payload });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.error || `Request failed (${response.status})`);
  return data;
}

export const api = {
  users: () => request('/users'),
  jobs: () => request('/jobs'),
  candidates: (jobId) => request(`/jobs/${jobId}/candidates`),
  history: (candidateId) => request(`/candidates/${candidateId}/history`),
  moveStage: (candidateId, toStage) => request(`/candidates/${candidateId}/stage`, { method: 'PATCH', body: { toStage } }),
  documents: () => request('/documents'),
  uploadDocument: (file) => request('/documents', { method: 'POST', file }),
  ask: (messages) => request('/assistant', { method: 'POST', body: { messages } }),
  assistantLog: () => request('/assistant-log'),
  confirmAction: (id) => request(`/actions/${id}/confirm`, { method: 'POST' }),
  cancelAction: (id) => request(`/actions/${id}/cancel`, { method: 'POST' }),
};

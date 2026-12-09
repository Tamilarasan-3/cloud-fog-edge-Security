export const API_BASE = import.meta.env.VITE_API_BASE || '';

async function request(path, options = {}) {
  const res = await fetch(`${API_BASE}${path}`, {
    headers: { 'Content-Type': 'application/json', ...(options.headers || {}) },
    ...options,
  });
  if (!res.ok) {
    let msg = `Request failed (${res.status})`;
    try { const b = await res.json(); msg = b.detail || b.message || msg; } catch {}
    throw new Error(msg);
  }
  return res.json();
}

export const api = {
  health: () => request('/api/health'),
  login: (body) => request('/api/auth/login', { method: 'POST', body: JSON.stringify(body) }),
  devices: () => request('/api/devices'),
  device: (id) => request(`/api/devices/${id}`),
  events: (limit=100) => request(`/api/events?limit=${limit}`),
  simulate: (count=5, scenario='mixed') => request('/api/simulate/edge', { method:'POST', body: JSON.stringify({count, scenario}) }),
  fogAnalyze: (event_uid) => request('/api/fog/analyze', { method:'POST', body: JSON.stringify({event_uid}) }),
  fogAnalyzePending: (limit=20) => request(`/api/fog/analyze-pending?limit=${limit}`, { method:'POST' }),
  fogSummary: () => request('/api/fog/summary'),
  predict: (payload) => request('/api/predict', { method:'POST', body: JSON.stringify(payload) }),
  predictions: (limit=100) => request(`/api/predictions?limit=${limit}`),
  markov: () => request('/api/markov/matrix'),
  markovPredict: (current_state) => request(`/api/markov/predict?current_state=${encodeURIComponent(current_state)}`, { method:'POST' }),
  feedback: (payload) => request('/api/feedback', { method:'POST', body: JSON.stringify(payload) }),
  feedbackList: () => request('/api/feedback'),
  alerts: (status) => request(`/api/alerts${status?`?status=${status}`:''}`),
  updateAlert: (id, status) => request(`/api/alerts/${id}`, { method:'PATCH', body: JSON.stringify({status}) }),
  metrics: () => request('/api/ml/metrics'),
  train: () => request('/api/ml/train', { method:'POST' }),
  analytics: () => request('/api/cloud/analytics'),
  stats: () => request('/api/dashboard/stats'),
  audit: () => request('/api/audit'),
};

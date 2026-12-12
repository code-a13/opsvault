import { request } from './client.js';

export const modulesApi = {
  getModules: () => request('/api/modules'),
  createModule: (body) => request('/api/modules', { method: 'POST', body: JSON.stringify(body) }),
  updateModule: (id, body) => request(`/api/modules/${id}`, { method: 'PUT', body: JSON.stringify(body) }),
  deleteModule: (id) => request(`/api/modules/${id}`, { method: 'DELETE' })
};
import { request } from './client.js';

export const tablesApi = {
  getModuleTables: (moduleId) => request(`/api/modules/${moduleId}/tables`),
  getAllTables: () => request('/api/tables'),
  createTable: (body) => request('/api/tables', { method: 'POST', body: JSON.stringify(body) }),
  updateTable: (id, body) => request(`/api/tables/${id}`, { method: 'PUT', body: JSON.stringify(body) }),
  deleteTable: (id) => request(`/api/tables/${id}`, { method: 'DELETE' }),

  getModuleMappings: (moduleId, type = '') =>
    request(`/api/modules/${moduleId}/mappings${type ? `?type=${encodeURIComponent(type)}` : ''}`),
  createMapping: (body) => request('/api/mappings', { method: 'POST', body: JSON.stringify(body) }),
  deleteMapping: (id) => request(`/api/mappings/${id}`, { method: 'DELETE' })
};
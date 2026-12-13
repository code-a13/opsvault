import { request } from './client.js';

export const issuesApi = {
  getModuleIssues: (moduleId) => request(`/api/modules/${moduleId}/issues`),
  getIssueDetail: (id) => request(`/api/issues/${id}`),
  createIssue: (body) => request('/api/issues', { method: 'POST', body: JSON.stringify(body) }),
  updateIssue: (id, body) => request(`/api/issues/${id}`, { method: 'PUT', body: JSON.stringify(body) }),
  deleteIssue: (id) => request(`/api/issues/${id}`, { method: 'DELETE' }),

  getModuleQueries: (moduleId) => request(`/api/modules/${moduleId}/queries`),
  createQuery: (body) => request('/api/queries', { method: 'POST', body: JSON.stringify(body) }),
  updateQuery: (id, body) => request(`/api/queries/${id}`, { method: 'PUT', body: JSON.stringify(body) }),
  deleteQuery: (id) => request(`/api/queries/${id}`, { method: 'DELETE' }),

  createNote: (body) => request('/api/notes', { method: 'POST', body: JSON.stringify(body) }),
  updateNote: (id, body) => request(`/api/notes/${id}`, { method: 'PUT', body: JSON.stringify(body) }),
  reorderNotes: (issueId, noteIds) =>
    request('/api/notes/reorder', {
      method: 'PUT',
      body: JSON.stringify({ issueId, noteIds })
    }),
  deleteNote: (id) => request(`/api/notes/${id}`, { method: 'DELETE' })
};
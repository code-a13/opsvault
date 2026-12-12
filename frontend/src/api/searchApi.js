import { request } from './client.js';

export const searchApi = {
  search: (q) => request(`/api/search?q=${encodeURIComponent(q)}`)
};
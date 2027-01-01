import axios from 'axios';

const api = axios.create({
  baseURL: import.meta.env.VITE_API_URL || 'http://localhost:5000/api',
});

api.interceptors.request.use((config) => {
  const token = localStorage.getItem('token');
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

// A session that expired or is no longer valid would otherwise leave the
// dashboard empty with no explanation.
api.interceptors.response.use(undefined, (error) => {
  if (error.response?.status === 401 && localStorage.getItem('token')) {
    localStorage.removeItem('token');
    localStorage.removeItem('user');
    window.location.assign('/login');
  }
  return Promise.reject(error);
});

/** A message worth showing: the API's own, or that it couldn't be reached. */
export function errorMessage(err, fallback) {
  if (err.response) return err.response.data?.error || fallback;
  return err.isAxiosError ? 'Could not reach the server. Please try again.' : err.message || fallback;
}

export default api;

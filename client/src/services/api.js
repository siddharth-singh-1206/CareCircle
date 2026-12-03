import axios from 'axios';

const api = axios.create({
  baseURL: '/api',
});

// Interceptor to automatically add JWT token
api.interceptors.request.use(
  (config) => {
    const token = localStorage.getItem('carecircle_token');
    if (token) {
      config.headers.Authorization = `Bearer ${token}`;
    }
    return config;
  },
  (error) => Promise.reject(error)
);

// A 401 on a request that carried a token means the session is no longer valid
// (expired, or the account is gone). Clear it and let the app send the user to login.
api.interceptors.response.use(
  (response) => response,
  (error) => {
    const sentToken = Boolean(error.config?.headers?.Authorization);
    if (sentToken && error.response?.status === 401) {
      localStorage.removeItem('carecircle_token');
      localStorage.removeItem('carecircle_user');
      window.dispatchEvent(new Event('carecircle:session-expired'));
    }
    return Promise.reject(error);
  }
);

export default api;

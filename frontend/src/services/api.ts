import axios from 'axios';

const API_BASE_URL = 'http://localhost:8000/api/v1';

export const api = axios.create({
  baseURL: API_BASE_URL,
  headers: {
    'Content-Type': 'application/json',
  },
});

api.interceptors.request.use((config) => {
  const token = localStorage.getItem('aptkeep_token');
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  const activeApartmentContext = localStorage.getItem('aptkeep_superadmin_apartment_context');
  if (activeApartmentContext) {
    config.headers['X-Apartment-Context'] = activeApartmentContext;
  }
  return config;
}, (error) => {
  return Promise.reject(error);
});

api.interceptors.response.use(
  (response) => response,
  (error) => {
    if (error.response?.status === 401) {
      localStorage.removeItem('aptkeep_token');
      localStorage.removeItem('aptkeep_user');
      if (window.location.pathname !== '/login') {
        window.location.href = '/login';
      }
    }
    return Promise.reject(error);
  }
);

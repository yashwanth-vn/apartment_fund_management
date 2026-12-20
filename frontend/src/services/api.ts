import axios, { AxiosError } from 'axios';

// In dev, Vite proxies /api and /uploads to the backend; in Docker, nginx does.
// Set VITE_API_URL only when the API lives on a different origin.
export const API_BASE_URL = import.meta.env.VITE_API_URL || '/api/v1';

export const api = axios.create({
  baseURL: API_BASE_URL,
  headers: { 'Content-Type': 'application/json' },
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
});

api.interceptors.response.use(
  (response) => response,
  (error: AxiosError<{ detail?: unknown }>) => {
    const status = error.response?.status;
    const detail = error.response?.data?.detail;
    if (status === 401) {
      localStorage.removeItem('aptkeep_token');
      localStorage.removeItem('aptkeep_user');
      if (window.location.pathname !== '/login') {
        window.location.href = '/login';
      }
    } else if (status === 403 && detail === 'PASSWORD_CHANGE_REQUIRED') {
      if (window.location.pathname !== '/change-password') {
        window.location.href = '/change-password';
      }
    }
    return Promise.reject(error);
  }
);

/** Human-readable message from an API error (handles FastAPI 422 validation lists). */
export function apiError(err: unknown, fallback = 'Something went wrong'): string {
  const detail = (err as AxiosError<{ detail?: unknown }>)?.response?.data?.detail;
  if (typeof detail === 'string') return detail;
  if (Array.isArray(detail)) {
    return detail
      .map((d: { loc?: (string | number)[]; msg?: string }) => {
        const field = d.loc ? String(d.loc[d.loc.length - 1]) : '';
        return field ? `${field}: ${d.msg}` : d.msg;
      })
      .join('; ');
  }
  return fallback;
}

/** Upload a receipt file; returns its URL. */
export async function uploadReceipt(file: File): Promise<string> {
  const form = new FormData();
  form.append('file', file);
  const res = await api.post('/uploads', form, { headers: { 'Content-Type': 'multipart/form-data' } });
  return res.data.url as string;
}

/** Resolve a stored file URL (e.g. /uploads/...) against the API origin when it is on another host. */
export function fileUrl(url: string | null | undefined): string {
  if (!url) return '';
  if (/^https?:\/\//.test(url) || !/^https?:\/\//.test(API_BASE_URL)) return url;
  return new URL(url, API_BASE_URL).toString();
}

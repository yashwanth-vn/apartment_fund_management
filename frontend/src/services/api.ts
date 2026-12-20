import axios, { AxiosError } from 'axios';

// In dev, Vite proxies /api to the backend; on Render the backend serves the app itself.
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

const STORED_FILE = /^\/api\/v1\/files\/([0-9a-f]{32})$/;

/** Receipts uploaded to AptKeep are private: fetch a short-lived signed link, then open it. */
export async function openReceipt(url: string): Promise<void> {
  const stored = STORED_FILE.exec(url);
  if (!stored) {
    if (/^https?:\/\//i.test(url)) window.open(url, '_blank', 'noopener,noreferrer');
    return;
  }
  // Open the tab synchronously so pop-up blockers allow it, then point it at the file.
  const tab = window.open('', '_blank');
  try {
    const res = await api.get(`/files/${stored[1]}/link`);
    const target = /^https?:\/\//.test(API_BASE_URL)
      ? new URL(res.data.url, API_BASE_URL).toString()
      : res.data.url;
    if (tab) {
      tab.opener = null;
      tab.location.href = target;
    } else {
      window.location.href = target;
    }
  } catch (err) {
    tab?.close();
    alert(apiError(err, 'Could not open the receipt'));
  }
}

import type {
  AlertFindings,
  AuditLog,
  AuthTokens,
  Batch,
  DispenseResult,
  InventoryRow,
  InviteResult,
  Notification,
  Paginated,
  Product,
  ProductDetail,
  ProductForm,
  Role,
  StockMovement,
  TenantSettings,
  UserProfile,
} from './types';

const API_URL = import.meta.env.VITE_API_URL ?? 'http://localhost:3000/api/v1';

const ACCESS_KEY = 'pf_access';
const REFRESH_KEY = 'pf_refresh';

let accessToken: string | null = localStorage.getItem(ACCESS_KEY);
let refreshToken: string | null = localStorage.getItem(REFRESH_KEY);

export function setTokens(access: string | null, refresh: string | null): void {
  accessToken = access;
  refreshToken = refresh;
  if (access) localStorage.setItem(ACCESS_KEY, access);
  else localStorage.removeItem(ACCESS_KEY);
  if (refresh) localStorage.setItem(REFRESH_KEY, refresh);
  else localStorage.removeItem(REFRESH_KEY);
}

export function hasSession(): boolean {
  return accessToken !== null;
}

/** Mirrors the backend problem-shape error so the UI can branch on `code`. */
export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
    readonly details?: unknown
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

async function tryRefresh(): Promise<boolean> {
  if (!refreshToken) return false;
  try {
    const res = await fetch(`${API_URL}/auth/refresh`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ refreshToken }),
    });
    if (!res.ok) {
      setTokens(null, null);
      return false;
    }
    const tokens = (await res.json()) as AuthTokens;
    setTokens(tokens.accessToken, tokens.refreshToken);
    return true;
  } catch {
    return false;
  }
}

async function request<T>(
  method: string,
  path: string,
  body?: unknown,
  retry = true
): Promise<T> {
  const res = await fetch(`${API_URL}${path}`, {
    method,
    headers: {
      'Content-Type': 'application/json',
      ...(accessToken ? { Authorization: `Bearer ${accessToken}` } : {}),
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  });

  if (res.status === 401 && retry && (await tryRefresh())) {
    return request<T>(method, path, body, false);
  }

  if (!res.ok) {
    const problem = (await res
      .json()
      .catch(() => ({ code: 'ERROR', message: res.statusText }))) as {
      code?: string;
      message?: string;
      details?: unknown;
    };
    throw new ApiError(
      res.status,
      problem.code ?? 'ERROR',
      problem.message ?? 'Request failed',
      problem.details
    );
  }

  if (res.status === 204) return undefined as T;
  return (await res.json()) as T;
}

const http = {
  get: <T>(path: string) => request<T>('GET', path),
  post: <T>(path: string, body?: unknown) => request<T>('POST', path, body),
  patch: <T>(path: string, body?: unknown) => request<T>('PATCH', path, body),
};

function qs(params: Record<string, unknown>): string {
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && value !== null && value !== '') {
      search.set(key, String(value));
    }
  }
  const str = search.toString();
  return str ? `?${str}` : '';
}

export const api = {
  // --- auth ---
  signup: (body: {
    pharmacyName: string;
    fullName: string;
    email: string;
    password: string;
  }) => http.post<AuthTokens>('/auth/signup', body),
  login: (body: { tenantSlug: string; email: string; password: string }) =>
    http.post<AuthTokens>('/auth/login', body),
  me: () => http.get<UserProfile>('/auth/me'),
  logout: (token: string) =>
    http.post<void>('/auth/logout', { refreshToken: token }),

  // --- users & invites ---
  listUsers: () => http.get<UserProfile[]>('/users'),
  updateUser: (id: string, body: { role?: Role; status?: string }) =>
    http.patch<UserProfile>(`/users/${id}`, body),
  createInvite: (body: { email: string; role: Role }) =>
    http.post<InviteResult>('/invites', body),
  acceptInvite: (body: { token: string; fullName: string; password: string }) =>
    http.post<AuthTokens>('/invites/accept', body),

  // --- products ---
  listProducts: (params: { q?: string; isActive?: boolean; page?: number }) =>
    http.get<Paginated<Product>>(`/products${qs(params)}`),
  getProduct: (id: string) => http.get<ProductDetail>(`/products/${id}`),
  createProduct: (body: {
    name: string;
    form: ProductForm;
    genericName?: string;
    brand?: string;
    strength?: string;
    barcode?: string;
    unitsPerPack?: number;
    reorderPoint?: number;
  }) => http.post<Product>('/products', body),
  updateProduct: (id: string, body: Record<string, unknown>) =>
    http.patch<Product>(`/products/${id}`, body),

  // --- inventory ---
  listBatches: (productId: string) =>
    http.get<Batch[]>(`/products/${productId}/batches`),
  receiveBatch: (
    productId: string,
    body: {
      batchNumber: string;
      expiryDate: string;
      quantity: number;
      unit?: 'UNIT' | 'PACK';
      costPrice?: number;
      supplierName?: string;
    }
  ) => http.post<Batch>(`/products/${productId}/batches`, body),
  getInventory: (params: {
    lowStock?: boolean;
    nearExpiry?: boolean;
    page?: number;
  }) => http.get<Paginated<InventoryRow>>(`/inventory${qs(params)}`),
  dispense: (body: {
    productId: string;
    quantity: number;
    unit?: 'UNIT' | 'PACK';
  }) => http.post<DispenseResult>('/dispense', body),
  writeOff: (body: {
    batchId: string;
    quantityUnits: number;
    reason: string;
  }) => http.post<Batch>('/write-offs', body),
  getMovements: (params: {
    productId?: string;
    type?: string;
    page?: number;
  }) => http.get<Paginated<StockMovement>>(`/movements${qs(params)}`),

  // --- settings ---
  getSettings: () => http.get<TenantSettings>('/settings'),
  updateSettings: (body: Partial<TenantSettings>) =>
    http.patch<TenantSettings>('/settings', body),

  // --- alerts & notifications ---
  alertsPreview: () => http.get<AlertFindings>('/alerts/preview'),
  listNotifications: (params: { unread?: boolean; page?: number }) =>
    http.get<Paginated<Notification>>(`/notifications${qs(params)}`),
  markNotificationRead: (id: string) =>
    http.post<Notification>(`/notifications/${id}/read`),
  markAllNotificationsRead: () =>
    http.post<{ updated: number }>('/notifications/read-all'),

  // --- audit ---
  getAudit: (params: { action?: string; entityType?: string; page?: number }) =>
    http.get<Paginated<AuditLog>>(`/audit${qs(params)}`),
};

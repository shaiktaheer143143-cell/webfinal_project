import type {
  AdminRecoveryTokenSummary,
  DuplicateCandidate,
  ItemFilterOptions,
  ItemStatus,
  ListingType,
  PortalClaim,
  PortalItem,
  PortalMatch,
  PortalNotification,
  PortalStatistics,
  RecoveryStatus,
  UserRole,
  VerificationStatus,
} from '../shared/portalLogic';

export interface AuthUser {
  userId: number;
  name: string;
  email: string;
  phone?: string | null;
  studentId: string;
  department: string;
  role: UserRole;
}

export interface AuthResponse {
  token: string;
  user: AuthUser;
}

export class ApiError extends Error {
  status: number;
  fieldErrors?: Record<string, string>;

  constructor(message: string, status: number, fieldErrors?: Record<string, string>) {
    super(message);
    this.status = status;
    this.fieldErrors = fieldErrors;
  }
}

async function apiRequest<T>(
  url: string,
  options: {
    method?: string;
    token?: string | null;
    body?: unknown;
  } = {},
): Promise<T> {
  const headers: Record<string, string> = {};
  if (options.body !== undefined) {
    headers['Content-Type'] = 'application/json';
  }
  if (options.token) {
    headers['Authorization'] = `Bearer ${options.token}`;
  }

  const res = await fetch(url, {
    method: options.method ?? 'GET',
    headers,
    body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
  });

  const data = (await res.json().catch(() => ({}))) as Record<string, unknown>;
  if (!res.ok) {
    throw new ApiError(
      String(data.error || `Request failed (${res.status})`),
      res.status,
      data.fieldErrors as Record<string, string> | undefined,
    );
  }
  return data as T;
}

export function fetchItems(filters: ItemFilterOptions = {}): Promise<{ items: PortalItem[] }> {
  const params = new URLSearchParams();
  if (filters.keyword) params.set('keyword', filters.keyword);
  if (filters.type && filters.type !== 'all') params.set('type', filters.type);
  if (filters.category && filters.category !== 'all') params.set('category', filters.category);
  if (filters.status && filters.status !== 'all') params.set('status', filters.status);
  if (filters.dateFrom) params.set('dateFrom', filters.dateFrom);
  if (filters.dateTo) params.set('dateTo', filters.dateTo);
  if (filters.sortBy) params.set('sortBy', filters.sortBy);
  const qs = params.toString();
  return apiRequest<{ items: PortalItem[] }>(`/api/items${qs ? `?${qs}` : ''}`);
}

export function fetchItemDetail(
  id: number,
): Promise<{ item: PortalItem; potentialMatches: DuplicateCandidate[] }> {
  return apiRequest<{ item: PortalItem; potentialMatches: DuplicateCandidate[] }>(
    `/api/items/${id}`,
  );
}

export function createItem(
  token: string,
  payload: {
    title: string;
    type: ListingType;
    category: string;
    eventDate: string;
    eventTime?: string;
    color?: string;
    contactInfo?: string;
    description: string;
    imageDataUrl?: string | null;
  },
): Promise<{ item: PortalItem; matches: DuplicateCandidate[] }> {
  return apiRequest<{ item: PortalItem; matches: DuplicateCandidate[] }>('/api/items', {
    method: 'POST',
    token,
    body: payload,
  });
}

export function updateItemStatus(
  token: string,
  id: number,
  updates: {
    status?: ItemStatus;
    verificationStatus?: VerificationStatus;
    recoveryStatus?: RecoveryStatus;
  },
): Promise<{ item: PortalItem }> {
  return apiRequest<{ item: PortalItem }>(`/api/items/${id}`, {
    method: 'PATCH',
    token,
    body: updates,
  });
}

export function deleteItem(token: string, id: number): Promise<{ deletedId: number }> {
  return apiRequest<{ deletedId: number }>(`/api/items/${id}`, {
    method: 'DELETE',
    token,
  });
}

export function registerStudent(payload: {
  name: string;
  email: string;
  phone: string;
  studentId: string;
  department: string;
  password: string;
}): Promise<AuthResponse> {
  return apiRequest<AuthResponse>('/api/auth/register', {
    method: 'POST',
    body: payload,
  });
}

export function loginUser(payload: {
  email: string;
  password: string;
}): Promise<AuthResponse> {
  return apiRequest<AuthResponse>('/api/auth/login', {
    method: 'POST',
    body: payload,
  });
}

export function requestStudentOtp(
  identifier: string,
): Promise<{
  ok: boolean;
  destinations?: { email: string; phone: string };
  message: string;
  devOtpPreview?: string;
}> {
  return apiRequest('/api/auth/forgot', {
    method: 'POST',
    body: { identifier },
  });
}

export function resetStudentPassword(payload: {
  identifier: string;
  otp: string;
  newPassword: string;
  confirmPassword: string;
}): Promise<AuthResponse & { message: string }> {
  return apiRequest<AuthResponse & { message: string }>('/api/auth/reset', {
    method: 'POST',
    body: payload,
  });
}

export function requestStudentChangePasswordOtp(
  token: string,
): Promise<{
  ok: boolean;
  destinations?: { email: string; phone: string };
  message: string;
  devOtpPreview?: string;
}> {
  return apiRequest('/api/auth/change-password/request-otp', {
    method: 'POST',
    token,
  });
}

export function verifyStudentChangePassword(
  token: string,
  payload: {
    currentPassword: string;
    otp: string;
    newPassword: string;
    confirmPassword: string;
  },
): Promise<{ ok: boolean; message: string }> {
  return apiRequest<{ ok: boolean; message: string }>('/api/auth/change-password/verify', {
    method: 'POST',
    token,
    body: payload,
  });
}

export interface AdminStatusInfo {
  configuredViaEnv: boolean;
  needsBootstrap: boolean;
  hasCustomPasscode: boolean;
  activeSource: 'environment' | 'database' | 'unconfigured';
  hasRecoveryEmail?: boolean;
  maskedRecoveryEmail?: string | null;
  recoveryEmailSource?: 'environment' | 'database' | 'none';
  emailDeliveryConfigured?: boolean;
  activeRecoveryTokenCount?: number;
}

export interface AdminRecoveryConfigResponse {
  recoveryEmail: string | null;
  recoveryEmailSource: 'environment' | 'database' | 'none';
  emailDeliveryConfigured: boolean;
  tokens: AdminRecoveryTokenSummary[];
}

export function fetchAdminStatus(): Promise<AdminStatusInfo> {
  return apiRequest<AdminStatusInfo>('/api/admin/status');
}

export function bootstrapAdmin(passcode: string): Promise<AuthResponse> {
  return apiRequest<AuthResponse>('/api/admin/bootstrap', {
    method: 'POST',
    body: { passcode },
  });
}

export function loginAdmin(passcode: string): Promise<AuthResponse> {
  return apiRequest<AuthResponse>('/api/admin/login', {
    method: 'POST',
    body: { passcode },
  });
}

export function changeAdminPasscode(
  token: string,
  payload: {
    currentPasscode: string;
    newPasscode: string;
    confirmPasscode: string;
  },
): Promise<{ ok: boolean; hasCustomPasscode: boolean; activeSource: 'database' }> {
  return apiRequest<{ ok: boolean; hasCustomPasscode: boolean; activeSource: 'database' }>(
    '/api/admin/passcode',
    {
      method: 'POST',
      token,
      body: payload,
    },
  );
}

export function resetAdminPasscodeToEnv(
  token: string,
  currentPasscode: string,
): Promise<{ ok: boolean; hasCustomPasscode: boolean; activeSource: 'environment' }> {
  return apiRequest<{ ok: boolean; hasCustomPasscode: boolean; activeSource: 'environment' }>(
    '/api/admin/passcode',
    {
      method: 'DELETE',
      token,
      body: { currentPasscode },
    },
  );
}

export function fetchAdminRecoveryConfig(token: string): Promise<AdminRecoveryConfigResponse> {
  return apiRequest<AdminRecoveryConfigResponse>('/api/admin/recovery/config', { token });
}

export function updateAdminRecoveryEmail(
  token: string,
  recoveryEmail: string,
): Promise<{
  ok: boolean;
  recoveryEmail: string;
  maskedRecoveryEmail: string;
  recoveryEmailSource: 'environment' | 'database';
}> {
  return apiRequest('/api/admin/recovery/config', {
    method: 'PUT',
    token,
    body: { recoveryEmail },
  });
}

export function createAdminRecoveryToken(
  token: string,
  ttlMinutes: number,
): Promise<{ token: string; record: AdminRecoveryTokenSummary }> {
  return apiRequest('/api/admin/recovery/tokens', {
    method: 'POST',
    token,
    body: { ttlMinutes },
  });
}

export function revokeAdminRecoveryToken(token: string, id: number): Promise<{ ok: boolean }> {
  return apiRequest(`/api/admin/recovery/tokens/${id}`, {
    method: 'DELETE',
    token,
  });
}

export function requestAdminRecoveryCode(
  recoveryEmail: string,
): Promise<{ ok: boolean; dispatchedVia: 'email' | 'server_log'; message: string }> {
  return apiRequest('/api/admin/recovery/request', {
    method: 'POST',
    body: { recoveryEmail },
  });
}

export function resetAdminPasscodeWithToken(payload: {
  recoveryEmail: string;
  securityToken: string;
  newPasscode: string;
  confirmPasscode: string;
}): Promise<AuthResponse & { message: string }> {
  return apiRequest<AuthResponse & { message: string }>('/api/admin/recovery/reset', {
    method: 'POST',
    body: payload,
  });
}

export function submitClaim(
  token: string,
  payload: { itemId: number; proofDetails: string; contactNote: string },
): Promise<{ claim: PortalClaim }> {
  return apiRequest<{ claim: PortalClaim }>('/api/claims', {
    method: 'POST',
    token,
    body: payload,
  });
}

export function fetchMyDashboard(token: string): Promise<{
  myItems: PortalItem[];
  possibleMatches: PortalMatch[];
  submittedClaims: PortalClaim[];
  incomingClaims: PortalClaim[];
}> {
  return apiRequest('/api/claims/mine', { token });
}

export function reviewClaim(
  token: string,
  claimId: number,
  status: 'approved' | 'rejected' | 'pending',
  reviewerNote?: string,
): Promise<{ claim: PortalClaim }> {
  return apiRequest<{ claim: PortalClaim }>(`/api/claims/${claimId}`, {
    method: 'PATCH',
    token,
    body: { status, reviewerNote },
  });
}

export function verifyMatch(
  token: string,
  matchId: number,
  action: 'verify' | 'dismiss',
  markRecovered = true,
): Promise<{ match: PortalMatch }> {
  return apiRequest<{ match: PortalMatch }>(`/api/matches/${matchId}/verify`, {
    method: 'POST',
    token,
    body: { action, markRecovered },
  });
}

export function fetchNotifications(
  token: string,
): Promise<{ notifications: PortalNotification[] }> {
  return apiRequest<{ notifications: PortalNotification[] }>('/api/notifications', { token });
}

export function markNotificationRead(token: string, id: number): Promise<{ ok: boolean }> {
  return apiRequest<{ ok: boolean }>(`/api/notifications/${id}/read`, {
    method: 'PATCH',
    token,
  });
}

export function fetchAdminOverview(token: string): Promise<{
  items: PortalItem[];
  claims: PortalClaim[];
  matches: PortalMatch[];
  stats: PortalStatistics;
}> {
  return apiRequest('/api/admin/overview', { token });
}

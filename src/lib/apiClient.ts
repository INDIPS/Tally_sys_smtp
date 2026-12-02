import type {
  AuditLog,
  Company,
  CompanyWorkspaceData,
  ConnectedClient,
  ServerConfig,
  UserProfile,
  UserRole,
} from '../types/accounting';

export interface ServerHealthResponse {
  status: 'ok' | 'degraded';
  service?: string;
  mode?: string;
  lanIp?: string;
  port?: number;
  hasAdmin?: boolean;
  bootstrapLocked?: boolean;
  serverTime?: string;
  error?: string;
}

export interface ServerStatusResponse {
  config: ServerConfig;
  detectedLanIp: string;
  uptimeSeconds: number;
  memoryMb: number;
  licenseUsage: {
    usersUsed: number;
    maxUsers: number;
    companiesUsed: number;
    maxCompanies: number;
    totalVouchers: number;
  };
  connectedClients: ConnectedClient[];
}

class ApiClient {
  private baseUrl = '';
  private token: string | null = null;
  private clientHostname = 'WEB-DESKTOP-CLIENT';

  setServerUrl(url: string) {
    const trimmed = url.trim().replace(/\/+$/, '');
    if (!trimmed || trimmed === window.location.origin) {
      this.baseUrl = '';
    } else if (/^https?:\/\//i.test(trimmed)) {
      this.baseUrl = trimmed;
    } else {
      this.baseUrl = `http://${trimmed}`;
    }
  }

  getServerUrl(): string {
    return this.baseUrl || window.location.origin;
  }

  setToken(token: string | null) {
    this.token = token;
  }

  setClientHostname(hostname: string) {
    this.clientHostname = hostname;
  }

  private async request<T>(path: string, options: RequestInit = {}): Promise<T> {
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
      'X-Client-Host': this.clientHostname,
      ...(options.headers as Record<string, string> | undefined),
    };
    if (this.token) {
      headers.Authorization = `Bearer ${this.token}`;
    }

    const res = await fetch(`${this.baseUrl}${path}`, {
      ...options,
      headers,
    });

    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(data.error || `Request failed with status ${res.status}`);
    }
    return data as T;
  }

  health(): Promise<ServerHealthResponse> {
    return this.request<ServerHealthResponse>('/api/health');
  }

  bootstrapAdmin(payload: {
    username: string;
    password: string;
    fullName: string;
    email: string;
  }): Promise<{ token: string; user: UserProfile }> {
    return this.request('/api/auth/bootstrap', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  }

  login(username: string, password: string): Promise<{ token: string; user: UserProfile }> {
    return this.request('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ username, password }),
    });
  }

  me(): Promise<{ user: UserProfile }> {
    return this.request('/api/auth/me');
  }

  logout(): Promise<{ success: boolean }> {
    return this.request('/api/auth/logout', { method: 'POST' });
  }

  listCompanies(): Promise<Company[]> {
    return this.request('/api/companies');
  }

  createCompany(payload: Partial<Company>): Promise<Company> {
    return this.request('/api/companies', { method: 'POST', body: JSON.stringify(payload) });
  }

  updateCompany(id: number, payload: Partial<Company>): Promise<Company> {
    return this.request(`/api/companies/${id}`, { method: 'PUT', body: JSON.stringify(payload) });
  }

  deleteCompany(id: number): Promise<{ deleted: boolean }> {
    return this.request(`/api/companies/${id}`, { method: 'DELETE' });
  }

  getWorkspace(companyId: number): Promise<CompanyWorkspaceData> {
    return this.request(`/api/companies/${companyId}/workspace`);
  }

  createGroup(companyId: number, payload: { name: string; parentGroup: string; nature: string }) {
    return this.request(`/api/companies/${companyId}/groups`, {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  }

  createLedger(companyId: number, payload: Record<string, unknown>) {
    return this.request(`/api/companies/${companyId}/ledgers`, {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  }

  deleteLedger(companyId: number, id: number) {
    return this.request(`/api/companies/${companyId}/ledgers/${id}`, { method: 'DELETE' });
  }

  importLedgers(companyId: number, rows: Array<Record<string, string>>): Promise<{ importedCount: number }> {
    return this.request(`/api/companies/${companyId}/import/ledgers`, {
      method: 'POST',
      body: JSON.stringify({ rows }),
    });
  }

  createVoucher(companyId: number, payload: Record<string, unknown>) {
    return this.request(`/api/companies/${companyId}/vouchers`, {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  }

  cancelVoucher(companyId: number, id: number) {
    return this.request(`/api/companies/${companyId}/vouchers/${id}`, { method: 'DELETE' });
  }

  createStockGroup(companyId: number, payload: { name: string; parentName: string; category: string }) {
    return this.request(`/api/companies/${companyId}/stock-groups`, {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  }

  createUnit(companyId: number, payload: { symbol: string; formalName: string; decimalPlaces: number }) {
    return this.request(`/api/companies/${companyId}/units`, {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  }

  createGodown(companyId: number, payload: { name: string; location: string; address: string; isPrimary: boolean }) {
    return this.request(`/api/companies/${companyId}/godowns`, {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  }

  createStockItem(companyId: number, payload: Record<string, unknown>) {
    return this.request(`/api/companies/${companyId}/stock-items`, {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  }

  createStockBatch(companyId: number, payload: Record<string, unknown>) {
    return this.request(`/api/companies/${companyId}/stock-batches`, {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  }

  updateStockBatch(companyId: number, batchId: number, payload: Record<string, unknown>) {
    return this.request(`/api/companies/${companyId}/stock-batches/${batchId}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    });
  }

  createStockMovement(companyId: number, payload: Record<string, unknown>) {
    return this.request(`/api/companies/${companyId}/stock-movements`, {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  }

  updateGstSettings(companyId: number, payload: Record<string, unknown>) {
    return this.request(`/api/companies/${companyId}/gst-settings`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    });
  }

  getServerStatus(): Promise<ServerStatusResponse> {
    return this.request('/api/server/status');
  }

  updateServerConfig(payload: Partial<ServerConfig>): Promise<ServerConfig> {
    return this.request('/api/server/config', { method: 'PUT', body: JSON.stringify(payload) });
  }

  downloadBackup(): Promise<Record<string, unknown>> {
    return this.request('/api/server/backup');
  }

  listUsers(): Promise<UserProfile[]> {
    return this.request('/api/users');
  }

  createUser(payload: {
    username: string;
    password: string;
    fullName: string;
    email: string;
    role: UserRole;
  }): Promise<UserProfile> {
    return this.request('/api/users', { method: 'POST', body: JSON.stringify(payload) });
  }

  updateUser(id: number, payload: { role?: UserRole; isActive?: boolean }): Promise<UserProfile> {
    return this.request(`/api/users/${id}`, { method: 'PUT', body: JSON.stringify(payload) });
  }

  listAuditLogs(): Promise<AuditLog[]> {
    return this.request('/api/audit-logs');
  }
}

export const apiClient = new ApiClient();

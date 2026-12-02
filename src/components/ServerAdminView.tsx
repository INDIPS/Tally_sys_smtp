import React, { useState } from 'react';
import { DatabaseBackup, RefreshCw, Save, Shield, UserPlus, Users } from 'lucide-react';
import { downloadJson } from '../lib/exportUtils';
import type {
  AuditLog,
  ConnectedClient,
  ServerConfig,
  UserProfile,
  UserRole,
} from '../types/accounting';

interface ServerAdminViewProps {
  isDemoSandbox: boolean;
  currentUser: UserProfile;
  serverConfig: ServerConfig;
  licenseUsage: {
    usersUsed: number;
    maxUsers: number;
    companiesUsed: number;
    maxCompanies: number;
    totalVouchers: number;
  };
  connectedClients: ConnectedClient[];
  usersList: UserProfile[];
  auditLogs: AuditLog[];
  onRefresh: () => Promise<void>;
  onUpdateServerConfig: (payload: Partial<ServerConfig>) => Promise<void>;
  onExportBackup: () => Promise<Record<string, unknown>>;
  onCreateUser: (payload: {
    username: string;
    password: string;
    fullName: string;
    email: string;
    role: UserRole;
  }) => Promise<void>;
  onUpdateUser: (id: number, payload: { role?: UserRole; isActive?: boolean }) => Promise<void>;
}

export const ServerAdminView: React.FC<ServerAdminViewProps> = ({
  isDemoSandbox,
  currentUser,
  serverConfig,
  licenseUsage,
  connectedClients,
  usersList,
  auditLogs,
  onRefresh,
  onUpdateServerConfig,
  onExportBackup,
  onCreateUser,
  onUpdateUser,
}) => {
  const [tab, setTab] = useState<'overview' | 'users' | 'clients' | 'audit'>('overview');
  const [serverName, setServerName] = useState(serverConfig.serverName);
  const [lanIp, setLanIp] = useState(serverConfig.lanIp);
  const [port, setPort] = useState(String(serverConfig.port));
  const [autoBackupEnabled, setAutoBackupEnabled] = useState(serverConfig.autoBackupEnabled);
  const [backupSchedule, setBackupSchedule] = useState(serverConfig.backupSchedule);

  // New user form
  const [uUsername, setUUsername] = useState('');
  const [uFullName, setUFullName] = useState('');
  const [uEmail, setUEmail] = useState('');
  const [uPassword, setUPassword] = useState('');
  const [uRole, setURole] = useState<UserRole>('Accountant');
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const isAdmin = currentUser.role === 'Admin';
  const atUserCap = licenseUsage.usersUsed >= licenseUsage.maxUsers;

  const handleSaveConfig = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    try {
      await onUpdateServerConfig({
        serverName,
        lanIp,
        port: Number(port || 3000),
        autoBackupEnabled,
        backupSchedule,
      });
      setFeedback({ type: 'ok', text: `LAN Server configuration saved (${lanIp}:${port}).` });
    } catch (err) {
      setFeedback({ type: 'err', text: err instanceof Error ? err.message : 'Failed to save config.' });
    }
  };

  const handleBackup = async () => {
    setFeedback(null);
    try {
      const snapshot = await onExportBackup();
      downloadJson(`demo-accounts-prime-backup-${new Date().toISOString().slice(0, 10)}.json`, snapshot);
      setFeedback({ type: 'ok', text: 'Full PostgreSQL database backup exported as JSON snapshot.' });
    } catch (err) {
      setFeedback({ type: 'err', text: err instanceof Error ? err.message : 'Backup export failed.' });
    }
  };

  const handleCreateUserSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    try {
      await onCreateUser({
        username: uUsername,
        password: uPassword,
        fullName: uFullName,
        email: uEmail || `${uUsername}@accounts.local`,
        role: uRole,
      });
      setUUsername('');
      setUFullName('');
      setUEmail('');
      setUPassword('');
      setFeedback({ type: 'ok', text: `Provisioned ${uRole} account "${uUsername}" with scrypt encryption.` });
    } catch (err) {
      setFeedback({ type: 'err', text: err instanceof Error ? err.message : 'Failed to create user.' });
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-xl font-bold text-slate-900 dark:text-white">
            Central LAN Server Control Center
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            License {serverConfig.demoLicenseKey} · {licenseUsage.usersUsed}/{licenseUsage.maxUsers} Users · {licenseUsage.companiesUsed}/{licenseUsage.maxCompanies} Companies · {isDemoSandbox ? 'Local Educational Sandbox' : 'Live PostgreSQL Central Server'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-md">
            {(
              [
                ['overview', 'Server & Backup'],
                ['users', 'Users & RBAC'],
                ['clients', 'Connected Clients'],
                ['audit', 'Audit Trail'],
              ] as const
            ).map(([id, label]) => (
              <button
                key={id}
                type="button"
                onClick={() => setTab(id)}
                className={`px-3 py-1.5 rounded text-xs font-medium whitespace-nowrap transition-colors ${
                  tab === id
                    ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={onRefresh}
            className="px-3 py-1.5 rounded-md border border-slate-300 dark:border-slate-700 text-xs font-medium hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center gap-1.5"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>Sync</span>
          </button>
        </div>
      </div>

      {feedback && (
        <div
          role="status"
          className={`p-3 rounded-md border text-xs ${
            feedback.type === 'ok'
              ? 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-900 text-emerald-800 dark:text-emerald-300'
              : 'bg-red-50 dark:bg-red-950/40 border-red-200 dark:border-red-900 text-red-700 dark:text-red-300'
          }`}
        >
          {feedback.text}
        </div>
      )}

      {tab === 'overview' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Server IP & Port Config */}
          <section className="lg:col-span-7 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-6 space-y-4">
            <h2 className="font-display text-sm font-semibold">LAN IP, Port &amp; Daily Auto-Backup Configuration</h2>
            <form onSubmit={handleSaveConfig} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label htmlFor="srv-name" className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                    Server Hostname
                  </label>
                  <input
                    id="srv-name"
                    type="text"
                    disabled={!isAdmin}
                    value={serverName}
                    onChange={(e) => setServerName(e.target.value)}
                    className="w-full px-3 py-2 text-sm font-mono rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                  />
                </div>
                <div>
                  <label htmlFor="srv-ip" className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                    Static LAN IP
                  </label>
                  <input
                    id="srv-ip"
                    type="text"
                    disabled={!isAdmin}
                    value={lanIp}
                    onChange={(e) => setLanIp(e.target.value)}
                    className="w-full px-3 py-2 text-sm font-mono rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                  />
                </div>
                <div>
                  <label htmlFor="srv-port" className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                    Listening Port
                  </label>
                  <input
                    id="srv-port"
                    type="number"
                    min="1024"
                    max="65535"
                    disabled={!isAdmin}
                    value={port}
                    onChange={(e) => setPort(e.target.value)}
                    className="w-full px-3 py-2 text-sm font-mono rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-center">
                <div>
                  <label htmlFor="srv-sched" className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                    Daily Backup Schedule
                  </label>
                  <input
                    id="srv-sched"
                    type="text"
                    disabled={!isAdmin}
                    value={backupSchedule}
                    onChange={(e) => setBackupSchedule(e.target.value)}
                    className="w-full px-3 py-2 text-sm rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                  />
                </div>
                <label className="flex items-center gap-2 text-xs pt-4">
                  <input
                    type="checkbox"
                    disabled={!isAdmin}
                    checked={autoBackupEnabled}
                    onChange={(e) => setAutoBackupEnabled(e.target.checked)}
                  />
                  <span>Enable Automated Daily Database Backup</span>
                </label>
              </div>

              {isAdmin && (
                <div className="flex flex-wrap items-center gap-3 pt-2">
                  <button
                    type="submit"
                    className="px-4 py-2 rounded-md bg-teal-800 hover:bg-teal-700 text-white text-xs font-semibold flex items-center gap-1.5"
                  >
                    <Save className="w-3.5 h-3.5" />
                    <span>Save Server Config</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleBackup}
                    className="px-4 py-2 rounded-md border border-slate-300 dark:border-slate-700 text-xs font-semibold hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center gap-1.5"
                  >
                    <DatabaseBackup className="w-3.5 h-3.5" />
                    <span>Export Full Backup (JSON)</span>
                  </button>
                </div>
              )}
            </form>
          </section>

          {/* Demo License & Health Summary */}
          <section className="lg:col-span-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-6 space-y-4">
            <div className="flex items-center gap-2">
              <Shield className="w-4 h-4 text-teal-700 dark:text-teal-400" />
              <h2 className="font-display text-sm font-semibold">Demo License &amp; Server Quota</h2>
            </div>

            <div className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
              <div className="py-2.5 flex justify-between">
                <span className="text-slate-500">License Edition</span>
                <span className="font-semibold">Educational Demo</span>
              </div>
              <div className="py-2.5 flex justify-between">
                <span className="text-slate-500">Users Provisioned</span>
                <span className="font-mono font-semibold">
                  {licenseUsage.usersUsed} / {licenseUsage.maxUsers}
                </span>
              </div>
              <div className="py-2.5 flex justify-between">
                <span className="text-slate-500">Active Companies</span>
                <span className="font-mono font-semibold">
                  {licenseUsage.companiesUsed} / {licenseUsage.maxCompanies}
                </span>
              </div>
              <div className="py-2.5 flex justify-between">
                <span className="text-slate-500">Active LAN Clients</span>
                <span className="font-mono font-semibold text-emerald-700 dark:text-emerald-400">
                  {connectedClients.length} online
                </span>
              </div>
              <div className="py-2.5 flex justify-between">
                <span className="text-slate-500">Last Backup Timestamp</span>
                <span className="font-mono text-slate-600 dark:text-slate-300">
                  {serverConfig.lastBackupAt ? new Date(serverConfig.lastBackupAt).toLocaleString() : 'Not yet run'}
                </span>
              </div>
            </div>
          </section>
        </div>
      )}

      {tab === 'users' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <section className="lg:col-span-4 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-5 space-y-4">
            <div className="flex items-center gap-2">
              <UserPlus className="w-4 h-4 text-teal-700 dark:text-teal-400" />
              <h2 className="font-display text-sm font-semibold">Provision LAN User</h2>
            </div>
            <p className="text-xs text-slate-500">
              {atUserCap
                ? 'Demo License cap (5 users) reached.'
                : 'Passwords are encrypted server-side with salted scrypt.'}
            </p>
            <form onSubmit={handleCreateUserSubmit} className="space-y-3">
              <div>
                <label htmlFor="usr-full" className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                  Full Name *
                </label>
                <input
                  id="usr-full"
                  type="text"
                  required
                  disabled={!isAdmin || atUserCap}
                  value={uFullName}
                  onChange={(e) => setUFullName(e.target.value)}
                  placeholder="Meera Deshmukh"
                  className="w-full px-3 py-2 text-sm rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                />
              </div>
              <div>
                <label htmlFor="usr-name" className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                  Username *
                </label>
                <input
                  id="usr-name"
                  type="text"
                  required
                  disabled={!isAdmin || atUserCap}
                  value={uUsername}
                  onChange={(e) => setUUsername(e.target.value)}
                  placeholder="meera_ca"
                  className="w-full px-3 py-2 text-sm font-mono rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                />
              </div>
              <div>
                <label htmlFor="usr-email" className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                  Email
                </label>
                <input
                  id="usr-email"
                  type="email"
                  disabled={!isAdmin || atUserCap}
                  value={uEmail}
                  onChange={(e) => setUEmail(e.target.value)}
                  placeholder="meera@company.in"
                  className="w-full px-3 py-2 text-sm rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                />
              </div>
              <div>
                <label htmlFor="usr-pwd" className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                  Password (min 8 chars) *
                </label>
                <input
                  id="usr-pwd"
                  type="password"
                  required
                  minLength={8}
                  disabled={!isAdmin || atUserCap}
                  value={uPassword}
                  onChange={(e) => setUPassword(e.target.value)}
                  className="w-full px-3 py-2 text-sm rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                />
              </div>
              <div>
                <label htmlFor="usr-role" className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                  Access Role
                </label>
                <select
                  id="usr-role"
                  disabled={!isAdmin || atUserCap}
                  value={uRole}
                  onChange={(e) => setURole(e.target.value as UserRole)}
                  className="w-full px-3 py-2 text-sm rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                >
                  <option value="Admin">Admin (Full Access)</option>
                  <option value="Accountant">Accountant (Masters, Vouchers, Reports)</option>
                  <option value="Data Entry">Data Entry (Vouchers &amp; Stock Only)</option>
                </select>
              </div>
              {isAdmin && (
                <button
                  type="submit"
                  disabled={atUserCap}
                  className="w-full py-2 px-4 rounded-md bg-teal-800 hover:bg-teal-700 disabled:opacity-50 text-white text-xs font-semibold"
                >
                  Create User Account
                </button>
              )}
            </form>
          </section>

          <section className="lg:col-span-8 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg overflow-hidden">
            <div className="px-5 py-3 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
              <div className="flex items-center gap-2 font-display text-sm font-semibold">
                <Users className="w-4 h-4 text-teal-700 dark:text-teal-400" />
                <span>Registered Users ({usersList.length} / {licenseUsage.maxUsers})</span>
              </div>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 dark:bg-slate-950 border-b border-slate-200 dark:border-slate-800 text-slate-500">
                  <tr>
                    <th className="py-2.5 px-4 font-semibold">User</th>
                    <th className="py-2.5 px-4 font-semibold">Username</th>
                    <th className="py-2.5 px-4 font-semibold">Role</th>
                    <th className="py-2.5 px-4 font-semibold">Status</th>
                    {isAdmin && <th className="py-2.5 px-4 font-semibold text-right">Manage</th>}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {usersList.map((u) => (
                    <tr key={u.id}>
                      <td className="py-2.5 px-4">
                        <div className="font-medium">{u.fullName}</div>
                        <div className="text-slate-500">{u.email}</div>
                      </td>
                      <td className="py-2.5 px-4 font-mono">{u.username}</td>
                      <td className="py-2.5 px-4 font-medium">{u.role}</td>
                      <td className="py-2.5 px-4">
                        <span className={u.isActive ? 'text-emerald-700 dark:text-emerald-400' : 'text-red-600'}>
                          {u.isActive ? 'Active' : 'Disabled'}
                        </span>
                      </td>
                      {isAdmin && (
                        <td className="py-2.5 px-4 text-right space-x-2">
                          <select
                            aria-label={`Change role for ${u.username}`}
                            value={u.role}
                            disabled={u.id === currentUser.id}
                            onChange={(e) => onUpdateUser(u.id, { role: e.target.value as UserRole })}
                            className="px-2 py-1 text-xs rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                          >
                            <option value="Admin">Admin</option>
                            <option value="Accountant">Accountant</option>
                            <option value="Data Entry">Data Entry</option>
                          </select>
                          {u.id !== currentUser.id && (
                            <button
                              type="button"
                              onClick={() => onUpdateUser(u.id, { isActive: !u.isActive })}
                              className="text-xs font-medium text-teal-700 dark:text-teal-400 hover:underline"
                            >
                              {u.isActive ? 'Disable' : 'Enable'}
                            </button>
                          )}
                        </td>
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        </div>
      )}

      {tab === 'clients' && (
        <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg overflow-hidden">
          <div className="px-5 py-3 border-b border-slate-200 dark:border-slate-800 font-display text-sm font-semibold">
            Active LAN Client Sessions ({connectedClients.length})
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 dark:bg-slate-950 border-b border-slate-200 dark:border-slate-800 text-slate-500">
                <tr>
                  <th className="py-2.5 px-4 font-semibold">Workstation</th>
                  <th className="py-2.5 px-4 font-semibold">LAN IP Address</th>
                  <th className="py-2.5 px-4 font-semibold">User &amp; Role</th>
                  <th className="py-2.5 px-4 font-semibold">Active Company</th>
                  <th className="py-2.5 px-4 font-semibold text-right">Last Sync</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {connectedClients.map((c) => (
                  <tr key={c.id}>
                    <td className="py-2.5 px-4 font-mono font-medium">{c.hostname}</td>
                    <td className="py-2.5 px-4 font-mono text-slate-500">{c.ipAddress}</td>
                    <td className="py-2.5 px-4">{c.username} · {c.role}</td>
                    <td className="py-2.5 px-4">{c.activeCompany}</td>
                    <td className="py-2.5 px-4 text-right font-mono text-slate-500">
                      {new Date(c.lastSeenAt).toLocaleTimeString()}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {tab === 'audit' && (
        <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg overflow-hidden">
          <div className="px-5 py-3 border-b border-slate-200 dark:border-slate-800 font-display text-sm font-semibold">
            Security &amp; Accounting Audit Trail ({auditLogs.length} events)
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 dark:bg-slate-950 border-b border-slate-200 dark:border-slate-800 text-slate-500">
                <tr>
                  <th className="py-2.5 px-4 font-semibold">Timestamp</th>
                  <th className="py-2.5 px-4 font-semibold">User</th>
                  <th className="py-2.5 px-4 font-semibold">Action</th>
                  <th className="py-2.5 px-4 font-semibold">Details</th>
                  <th className="py-2.5 px-4 font-semibold text-right">Client IP</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {auditLogs.map((log) => (
                  <tr key={log.id}>
                    <td className="py-2.5 px-4 font-mono text-slate-500 whitespace-nowrap">
                      {new Date(log.createdAt).toLocaleString()}
                    </td>
                    <td className="py-2.5 px-4 whitespace-nowrap">
                      {log.username} · <span className="text-slate-500">{log.role}</span>
                    </td>
                    <td className="py-2.5 px-4 font-mono font-medium whitespace-nowrap">{log.action}</td>
                    <td className="py-2.5 px-4 text-slate-600 dark:text-slate-300">{log.details}</td>
                    <td className="py-2.5 px-4 text-right font-mono text-slate-500 whitespace-nowrap">{log.ipAddress}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </div>
  );
};

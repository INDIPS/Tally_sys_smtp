import React, { useEffect, useState } from 'react';
import {
  Building2,
  KeyRound,
  Moon,
  Network,
  RefreshCw,
  Server,
  ShieldCheck,
  Sun,
  UserPlus,
} from 'lucide-react';
import { signInWithPopup } from 'firebase/auth';
import { auth, googleAuthProvider } from '../lib/firebase';
import { apiClient, type ServerHealthResponse } from '../lib/apiClient';
import type { UserProfile } from '../types/accounting';

interface LoginScreenProps {
  darkMode: boolean;
  onToggleTheme: () => void;
  onAuthenticated: (token: string, user: UserProfile, serverAddress: string) => void;
  onLaunchDemoSandbox: () => void;
}

export const LoginScreen: React.FC<LoginScreenProps> = ({
  darkMode,
  onToggleTheme,
  onAuthenticated,
  onLaunchDemoSandbox,
}) => {
  const [serverIp, setServerIp] = useState('127.0.0.1');
  const [serverPort, setServerPort] = useState('3000');
  const [connectionMode, setConnectionMode] = useState<'local' | 'manual'>('local');
  const [health, setHealth] = useState<ServerHealthResponse | null>(null);
  const [checkingHealth, setCheckingHealth] = useState(true);

  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const checkServerConnection = async (mode: 'local' | 'manual', ip = serverIp, port = serverPort) => {
    setCheckingHealth(true);
    setError(null);
    try {
      if (mode === 'local') {
        apiClient.setServerUrl('');
      } else {
        apiClient.setServerUrl(`http://${ip}:${port}`);
      }
      const res = await apiClient.health();
      setHealth(res);
      if (res.lanIp && mode === 'local') {
        setServerIp(res.lanIp);
      }
    } catch (err) {
      setHealth({
        status: 'degraded',
        error: err instanceof Error ? err.message : 'Unable to reach accounting server.',
      });
    } finally {
      setCheckingHealth(false);
    }
  };

  useEffect(() => {
    checkServerConnection('local');
  }, []);

  const needsBootstrap = health?.status === 'ok' && health.hasAdmin === false;

  const handleBootstrapSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      const res = await apiClient.bootstrapAdmin({
        username,
        password,
        fullName: fullName || 'System Administrator',
        email: email || `${username}@accounts.local`,
      });
      onAuthenticated(res.token, res.user, `${serverIp}:${serverPort}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Administrator setup failed.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleLoginSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      const res = await apiClient.login(username, password);
      onAuthenticated(res.token, res.user, `${serverIp}:${serverPort}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Invalid username or password.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleGoogleLogin = async () => {
    setError(null);
    setSubmitting(true);
    try {
      const cred = await signInWithPopup(auth, googleAuthProvider);
      const idToken = await cred.user.getIdToken();
      apiClient.setToken(idToken);
      const res = await apiClient.me();
      onAuthenticated(idToken, res.user, `${serverIp}:${serverPort}`);
    } catch (err) {
      apiClient.setToken(null);
      setError(err instanceof Error ? err.message : 'Google sign-in failed.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 flex flex-col">
      {/* Top Bar */}
      <header className="h-14 border-b border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-6 flex items-center justify-between gap-8">
        <div className="flex items-center gap-3 whitespace-nowrap shrink-0">
          <div className="w-8 h-8 rounded-md bg-teal-800 dark:bg-teal-600 text-white flex items-center justify-center font-display font-bold text-sm">
            DP
          </div>
          <span className="font-display font-bold text-base tracking-tight text-slate-900 dark:text-white">
            Demo Accounts Prime
          </span>
        </div>

        <div className="hidden md:flex items-center gap-6 text-xs text-slate-500 dark:text-slate-400">
          <span>Educational Edition</span>
          <span aria-hidden="true">·</span>
          <span>LAN Client-Server Architecture</span>
          <span aria-hidden="true">·</span>
          <span>PostgreSQL Central Ledger</span>
        </div>

        <button
          type="button"
          onClick={onToggleTheme}
          aria-label={darkMode ? 'Switch to Light Mode' : 'Switch to Dark Mode'}
          className="px-3 py-1.5 rounded-md border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center gap-2 whitespace-nowrap shrink-0 transition-colors"
        >
          {darkMode ? <Sun className="w-3.5 h-3.5" /> : <Moon className="w-3.5 h-3.5" />}
          <span>{darkMode ? 'Light' : 'Dark'}</span>
        </button>
      </header>

      {/* Main Two-Column Desktop Entry */}
      <main className="flex-1 max-w-6xl w-full mx-auto px-6 py-10 grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        {/* Left: LAN Server Discovery & Architecture Overview */}
        <section className="lg:col-span-5 space-y-6">
          <div className="space-y-3">
            <p className="text-xs font-medium text-teal-700 dark:text-teal-400">
              Desktop Accounting &amp; GST Inventory Suite
            </p>
            <h1 className="font-display text-3xl font-bold tracking-tight text-slate-900 dark:text-white [text-wrap:balance]">
              Connect to Central Accounting Server
            </h1>
            <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
              Multi-user double-entry accounting, GST compliance, godown inventory tracking, and keyboard-driven Tally Prime workflows powered by a central PostgreSQL server.
            </p>
          </div>

          {/* Server Connection Panel */}
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-5 space-y-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Server className="w-4 h-4 text-teal-700 dark:text-teal-400" />
                <h2 className="font-display text-sm font-semibold">LAN Server Connection</h2>
              </div>
              <span
                className={`text-xs font-medium flex items-center gap-1.5 ${
                  health?.status === 'ok'
                    ? 'text-emerald-700 dark:text-emerald-400'
                    : 'text-amber-700 dark:text-amber-400'
                }`}
              >
                <span
                  className={`w-2 h-2 rounded-full ${
                    health?.status === 'ok' ? 'bg-emerald-600' : 'bg-amber-500'
                  }`}
                />
                {checkingHealth ? 'Checking...' : health?.status === 'ok' ? 'Connected' : 'Offline'}
              </span>
            </div>

            {/* Mode Switch */}
            <div className="grid grid-cols-2 gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-md">
              <button
                type="button"
                onClick={() => {
                  setConnectionMode('local');
                  checkServerConnection('local');
                }}
                className={`py-1.5 text-xs font-medium rounded transition-colors ${
                  connectionMode === 'local'
                    ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                LAN Auto-Discover
              </button>
              <button
                type="button"
                onClick={() => setConnectionMode('manual')}
                className={`py-1.5 text-xs font-medium rounded transition-colors ${
                  connectionMode === 'manual'
                    ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                Manual Server IP
              </button>
            </div>

            {connectionMode === 'manual' ? (
              <div className="grid grid-cols-3 gap-3">
                <div className="col-span-2">
                  <label htmlFor="lan-ip" className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                    Server IP Address
                  </label>
                  <input
                    id="lan-ip"
                    type="text"
                    value={serverIp}
                    onChange={(e) => setServerIp(e.target.value)}
                    placeholder="192.168.1.100"
                    className="w-full px-3 py-2 text-sm font-mono rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-teal-600"
                  />
                </div>
                <div>
                  <label htmlFor="lan-port" className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                    Port
                  </label>
                  <input
                    id="lan-port"
                    type="text"
                    value={serverPort}
                    onChange={(e) => setServerPort(e.target.value)}
                    placeholder="3000"
                    className="w-full px-3 py-2 text-sm font-mono rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-teal-600"
                  />
                </div>
                <button
                  type="button"
                  onClick={() => checkServerConnection('manual', serverIp, serverPort)}
                  className="col-span-3 py-2 px-3 rounded-md border border-slate-300 dark:border-slate-700 text-xs font-medium hover:bg-slate-50 dark:hover:bg-slate-800 flex items-center justify-center gap-2 transition-colors"
                >
                  <Network className="w-3.5 h-3.5" />
                  <span>Test LAN Server Connection</span>
                </button>
              </div>
            ) : (
              <div className="text-xs text-slate-600 dark:text-slate-400 space-y-1.5 border-t border-slate-100 dark:border-slate-800 pt-3">
                <div className="flex justify-between">
                  <span>Detected Server Host</span>
                  <span className="font-mono text-slate-900 dark:text-slate-200">
                    {health?.lanIp || serverIp}:{health?.port || serverPort}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span>License Tier</span>
                  <span className="text-slate-900 dark:text-slate-200">Demo (Max 5 Users · 2 Companies)</span>
                </div>
                <div className="flex justify-between items-center pt-1">
                  <span>Auto-Reconnect Heartbeat</span>
                  <button
                    type="button"
                    onClick={() => checkServerConnection('local')}
                    className="text-teal-700 dark:text-teal-400 hover:underline flex items-center gap-1"
                  >
                    <RefreshCw className={`w-3 h-3 ${checkingHealth ? 'animate-spin' : ''}`} />
                    <span>Probe Now</span>
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* Instant Educational Sandbox Card */}
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-5 space-y-3">
            <div className="flex items-center gap-2">
              <Building2 className="w-4 h-4 text-teal-700 dark:text-teal-400" />
              <h2 className="font-display text-sm font-semibold">Educational Demo Sandbox</h2>
            </div>
            <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
              Explore the complete Tally Prime interface immediately with preloaded sample ledgers, GST vouchers, warehouse stock, and balanced financial reports in local memory.
            </p>
            <button
              type="button"
              onClick={onLaunchDemoSandbox}
              className="w-full py-2.5 px-4 rounded-md border border-teal-700 dark:border-teal-500 text-teal-800 dark:text-teal-300 text-xs font-semibold hover:bg-teal-50 dark:hover:bg-teal-950/50 transition-colors"
            >
              Open Interactive Educational Demo
            </button>
          </div>
        </section>

        {/* Right: Authentication Card */}
        <section className="lg:col-span-7">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-6 md:p-8 space-y-6">
            <div className="space-y-1">
              <div className="flex items-center gap-2 text-teal-700 dark:text-teal-400">
                {needsBootstrap ? <UserPlus className="w-4 h-4" /> : <KeyRound className="w-4 h-4" />}
                <span className="text-xs font-semibold">
                  {needsBootstrap ? 'First-Run Server Initialization' : 'Multi-User Workstation Login'}
                </span>
              </div>
              <h2 className="font-display text-xl font-bold text-slate-900 dark:text-white">
                {needsBootstrap ? 'Create Primary Server Administrator' : 'Sign in to Central PostgreSQL Server'}
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {needsBootstrap
                  ? 'Set up the first Admin account to lock the central server and automatically seed the sample GST company.'
                  : 'Enter your LAN username and password, or sign in with Google.'}
              </p>
            </div>

            {error && (
              <div
                role="alert"
                className="p-3 rounded-md border border-red-200 dark:border-red-900 bg-red-50 dark:bg-red-950/40 text-xs text-red-700 dark:text-red-300"
              >
                {error}
              </div>
            )}

            <form onSubmit={needsBootstrap ? handleBootstrapSubmit : handleLoginSubmit} className="space-y-4">
              {needsBootstrap && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label htmlFor="admin-fullname" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                      Administrator Full Name
                    </label>
                    <input
                      id="admin-fullname"
                      type="text"
                      required
                      value={fullName}
                      onChange={(e) => setFullName(e.target.value)}
                      placeholder="Rajesh Kulkarni"
                      className="w-full px-3 py-2 text-sm rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-teal-600"
                    />
                  </div>
                  <div>
                    <label htmlFor="admin-email" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                      Work Email
                    </label>
                    <input
                      id="admin-email"
                      type="email"
                      required
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="admin@company.in"
                      className="w-full px-3 py-2 text-sm rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-teal-600"
                    />
                  </div>
                </div>
              )}

              <div>
                <label htmlFor="login-username" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Username
                </label>
                <input
                  id="login-username"
                  type="text"
                  required
                  autoComplete="username"
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  placeholder="admin"
                  className="w-full px-3 py-2 text-sm font-mono rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-teal-600"
                />
              </div>

              <div>
                <label htmlFor="login-password" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Password {needsBootstrap && '(minimum 8 characters)'}
                </label>
                <input
                  id="login-password"
                  type="password"
                  required
                  minLength={needsBootstrap ? 8 : 1}
                  autoComplete={needsBootstrap ? 'new-password' : 'current-password'}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  className="w-full px-3 py-2 text-sm rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-teal-600"
                />
              </div>

              <button
                type="submit"
                disabled={submitting || health?.status !== 'ok'}
                className="w-full py-2.5 px-4 rounded-md bg-teal-800 hover:bg-teal-700 disabled:opacity-50 text-white text-sm font-semibold transition-colors"
              >
                {submitting
                  ? 'Authenticating...'
                  : needsBootstrap
                    ? 'Initialize Admin & Launch Server'
                    : 'Sign In to Server'}
              </button>
            </form>

            <div className="relative">
              <div className="absolute inset-0 flex items-center">
                <div className="w-full border-t border-slate-200 dark:border-slate-800" />
              </div>
              <div className="relative flex justify-center text-xs">
                <span className="px-3 bg-white dark:bg-slate-900 text-slate-500">Or continue with Cloud Auth</span>
              </div>
            </div>

            <button
              type="button"
              onClick={handleGoogleLogin}
              disabled={submitting}
              className="w-full py-2.5 px-4 rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 hover:bg-slate-50 dark:hover:bg-slate-800 text-sm font-medium text-slate-800 dark:text-slate-100 flex items-center justify-center gap-2 transition-colors"
            >
              <ShieldCheck className="w-4 h-4 text-teal-700 dark:text-teal-400" />
              <span>Sign in with Google Account</span>
            </button>

            <div className="pt-2 border-t border-slate-100 dark:border-slate-800 text-xs text-slate-500 dark:text-slate-400 flex flex-wrap items-center justify-between gap-2">
              <span>Passwords hashed with server-side scrypt</span>
              <span>Role-based access: Admin · Accountant · Data Entry</span>
            </div>
          </div>
        </section>
      </main>
    </div>
  );
};

import React, { useCallback, useEffect, useState } from 'react';
import {
  BarChart3,
  BookOpen,
  Building2,
  FileSpreadsheet,
  LayoutDashboard,
  LogOut,
  Menu,
  Moon,
  Package,
  ReceiptIndianRupee,
  Search,
  Server,
  Sun,
  X,
} from 'lucide-react';
import { signOut } from 'firebase/auth';
import { auth } from './lib/firebase';
import { apiClient } from './lib/apiClient';
import { createEducationalDemoState } from './lib/demoSeedData';
import {
  generateNextVoucherNumber,
  roundCurrency,
  validateVoucherBalance,
} from './lib/accountingEngine';
import {
  applyBatchQuantityDelta,
  getVoucherStockDirection,
  validateBatchDates,
} from './lib/batchEngine';
import { LoginScreen } from './components/LoginScreen';
import { DashboardView } from './components/DashboardView';
import { CompaniesView } from './components/CompaniesView';
import { MastersView } from './components/MastersView';
import { VoucherEntryView } from './components/VoucherEntryView';
import { InventoryView } from './components/InventoryView';
import { GstModuleView } from './components/GstModuleView';
import { ReportsView } from './components/ReportsView';
import { ServerAdminView } from './components/ServerAdminView';
import { DocsDeliverablesView } from './components/DocsDeliverablesView';
import { InvoicePrintModal } from './components/InvoicePrintModal';
import { GoToModal } from './components/GoToModal';
import type {
  AccountNature,
  ActiveSection,
  AuditLog,
  Company,
  CompanyWorkspaceData,
  ConnectedClient,
  DrCr,
  ServerConfig,
  UserProfile,
  UserRole,
  Voucher,
  VoucherType,
} from './types/accounting';

const NAV_ITEMS: Array<{
  id: ActiveSection;
  label: string;
  icon: React.FC<{ className?: string }>;
}> = [
  { id: 'dashboard', label: 'Gateway & Dashboard', icon: LayoutDashboard },
  { id: 'vouchers', label: 'Voucher Entry', icon: ReceiptIndianRupee },
  { id: 'masters', label: 'Ledgers & Groups', icon: BookOpen },
  { id: 'inventory', label: 'Inventory & Godowns', icon: Package },
  { id: 'gst', label: 'GST Compliance', icon: FileSpreadsheet },
  { id: 'reports', label: 'Financial Reports', icon: BarChart3 },
  { id: 'companies', label: 'Companies (F3)', icon: Building2 },
  { id: 'server', label: 'LAN Server & Audit', icon: Server },
  { id: 'docs', label: 'Docs & SQL Scripts', icon: BookOpen },
];

const FY_OPTIONS = ['2026-27', '2025-26', 'ALL'];

export default function App() {
  const [darkMode, setDarkMode] = useState(false);
  const [authMode, setAuthMode] = useState<'unauthenticated' | 'server' | 'sandbox'>('unauthenticated');
  const [currentUser, setCurrentUser] = useState<UserProfile | null>(null);
  const [serverAddress, setServerAddress] = useState('127.0.0.1:3000');
  const [connectionState, setConnectionState] = useState<'connected' | 'reconnecting'>('connected');

  const [activeSection, setActiveSection] = useState<ActiveSection>('dashboard');
  const [selectedVoucherType, setSelectedVoucherType] = useState<VoucherType>('Sales');
  const [activeReportTab, setActiveReportTab] = useState<string>('trial-balance');
  const [financialYear, setFinancialYear] = useState<string>('2026-27');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [goToOpen, setGoToOpen] = useState(false);
  const [printVoucher, setPrintVoucher] = useState<Voucher | null>(null);

  // Core Data State
  const [companies, setCompanies] = useState<Company[]>([]);
  const [activeCompanyId, setActiveCompanyId] = useState<number>(0);
  const [workspace, setWorkspace] = useState<CompanyWorkspaceData | null>(null);
  const [sandboxWorkspaces, setSandboxWorkspaces] = useState<Record<number, CompanyWorkspaceData>>({});
  const [loadingWorkspace, setLoadingWorkspace] = useState(false);

  // Server Admin State
  const [serverConfig, setServerConfig] = useState<ServerConfig>({
    id: 1,
    serverName: 'DAP-LAN-SERVER-01',
    lanIp: '192.168.1.100',
    port: 3000,
    autoBackupEnabled: true,
    backupSchedule: 'Daily 23:00 IST',
    lastBackupAt: null,
    demoLicenseKey: 'DAP-EDU-DEMO-2026',
    maxUsers: 5,
    maxCompanies: 2,
  });
  const [licenseUsage, setLicenseUsage] = useState({
    usersUsed: 1,
    maxUsers: 5,
    companiesUsed: 1,
    maxCompanies: 2,
    totalVouchers: 0,
  });
  const [connectedClients, setConnectedClients] = useState<ConnectedClient[]>([]);
  const [usersList, setUsersList] = useState<UserProfile[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLog[]>([]);

  // Sync .dark class on <html>
  useEffect(() => {
    document.documentElement.classList.toggle('dark', darkMode);
  }, [darkMode]);

  // Launch interactive educational sandbox
  const launchDemoSandbox = useCallback(() => {
    const demo = createEducationalDemoState();
    setAuthMode('sandbox');
    setCurrentUser(demo.user);
    setServerAddress('Local Educational Sandbox');
    setConnectionState('connected');
    setCompanies(demo.companies);
    setActiveCompanyId(demo.companies[0].id);
    setSandboxWorkspaces(demo.workspaces);
    setWorkspace(demo.workspaces[demo.companies[0].id]);
    setServerConfig(demo.serverConfig);
    setConnectedClients(demo.connectedClients);
    setUsersList(demo.users);
    setAuditLogs(demo.auditLogs);
    setLicenseUsage({
      usersUsed: demo.users.length,
      maxUsers: 5,
      companiesUsed: demo.companies.length,
      maxCompanies: 2,
      totalVouchers: demo.workspaces[1].vouchers.length,
    });
    setActiveSection('dashboard');
  }, []);

  // Honor ?autostart=1 for instant demo inspection
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.get('autostart') === '1') {
      launchDemoSandbox();
    }
  }, [launchDemoSandbox]);

  const hydrateServerData = useCallback(async (preferredCompanyId?: number) => {
    setLoadingWorkspace(true);
    try {
      const compList = await apiClient.listCompanies();
      setCompanies(compList);
      const targetId =
        preferredCompanyId && compList.some((c) => c.id === preferredCompanyId)
          ? preferredCompanyId
          : compList[0]?.id || 0;
      setActiveCompanyId(targetId);

      if (targetId) {
        const ws = await apiClient.getWorkspace(targetId);
        setWorkspace(ws);
      }

      const statusRes = await apiClient.getServerStatus();
      setServerConfig(statusRes.config);
      setLicenseUsage(statusRes.licenseUsage);
      setConnectedClients(statusRes.connectedClients);

      const [uRes, aRes] = await Promise.allSettled([
        apiClient.listUsers(),
        apiClient.listAuditLogs(),
      ]);
      if (uRes.status === 'fulfilled') setUsersList(uRes.value);
      if (aRes.status === 'fulfilled') setAuditLogs(aRes.value);
      setConnectionState('connected');
    } catch (err) {
      console.error('Failed to hydrate server workspace:', err);
      setConnectionState('reconnecting');
    } finally {
      setLoadingWorkspace(false);
    }
  }, []);

  // Auto-reconnect heartbeat when in live server mode
  useEffect(() => {
    if (authMode !== 'server') return;
    const interval = window.setInterval(async () => {
      try {
        await apiClient.health();
        setConnectionState('connected');
      } catch {
        setConnectionState('reconnecting');
      }
    }, 15000);
    return () => window.clearInterval(interval);
  }, [authMode]);

  const handleAuthenticated = async (token: string, user: UserProfile, address: string) => {
    apiClient.setToken(token);
    setCurrentUser(user);
    setServerAddress(address);
    setAuthMode('server');
    await hydrateServerData();
  };

  const handleLogout = async () => {
    if (authMode === 'server') {
      try {
        await apiClient.logout();
      } catch {
        // Ignore network errors during logout
      }
      try {
        await signOut(auth);
      } catch {
        // Ignore if not Firebase session
      }
      apiClient.setToken(null);
    }
    setAuthMode('unauthenticated');
    setCurrentUser(null);
    setWorkspace(null);
    setActiveSection('dashboard');
  };

  const appendSandboxAudit = (action: string, entityType: string, entityId: string, details: string) => {
    if (!currentUser) return;
    setAuditLogs((prev) => [
      {
        id: Date.now(),
        companyId: activeCompanyId,
        userId: currentUser.id,
        username: currentUser.username,
        role: currentUser.role,
        action,
        entityType,
        entityId,
        details,
        ipAddress: '192.168.1.100',
        createdAt: new Date().toISOString(),
      },
      ...prev,
    ]);
  };

  const updateSandboxWorkspace = (updater: (ws: CompanyWorkspaceData) => CompanyWorkspaceData) => {
    setSandboxWorkspaces((prev) => {
      const current = prev[activeCompanyId];
      if (!current) return prev;
      const updated = updater(current);
      setWorkspace(updated);
      return { ...prev, [activeCompanyId]: updated };
    });
  };

  const handleSelectCompany = async (id: number) => {
    setActiveCompanyId(id);
    if (authMode === 'sandbox') {
      setWorkspace(sandboxWorkspaces[id] || null);
      return;
    }
    await hydrateServerData(id);
  };

  const handleCreateCompany = async (payload: Partial<Company>) => {
    if (authMode === 'sandbox') {
      if (companies.length >= 2) throw new Error('Demo License limit reached: maximum 2 companies are allowed.');
      const newId = Math.max(0, ...companies.map((c) => c.id)) + 1;
      const newComp: Company = {
        id: newId,
        name: payload.name || 'New Demo Company',
        mailingName: payload.mailingName || payload.name || 'New Demo Company',
        address: payload.address || '',
        state: payload.state || 'Maharashtra',
        stateCode: payload.stateCode || '27',
        country: payload.country || 'India',
        pincode: payload.pincode || '400001',
        phone: payload.phone || '',
        email: payload.email || '',
        financialYearStart: payload.financialYearStart || '2026-04-01',
        booksBeginningFrom: payload.booksBeginningFrom || '2026-04-01',
        currencySymbol: payload.currencySymbol || '₹',
        gstin: payload.gstin || '',
        gstRegistrationType: payload.gstRegistrationType || 'Regular',
        isActive: true,
      };
      const baseWs = createEducationalDemoState().workspaces[1];
      const freshWs: CompanyWorkspaceData = {
        company: newComp,
        groups: baseWs.groups.map((g) => ({ ...g, companyId: newId })),
        ledgers: baseWs.ledgers.slice(0, 12).map((l) => ({ ...l, companyId: newId, openingBalance: 0 })),
        vouchers: [],
        voucherEntries: [],
        stockGroups: baseWs.stockGroups.map((s) => ({ ...s, companyId: newId })),
        units: baseWs.units.map((u) => ({ ...u, companyId: newId })),
        godowns: [{ id: 1, companyId: newId, name: 'Main Location', location: newComp.state, address: '', isPrimary: true }],
        stockItems: [],
        stockBatches: [],
        stockMovements: [],
        gstSetting: {
          id: newId,
          companyId: newId,
          gstin: newComp.gstin,
          stateName: newComp.state,
          stateCode: newComp.stateCode,
          registrationType: newComp.gstRegistrationType,
          filingPeriodicity: 'Monthly',
          eWayBillEnabled: true,
          eInvoicingEnabled: false,
          defaultTaxRate: 18,
        },
      };
      setCompanies((prev) => [...prev, newComp]);
      setSandboxWorkspaces((prev) => ({ ...prev, [newId]: freshWs }));
      setActiveCompanyId(newId);
      setWorkspace(freshWs);
      setLicenseUsage((prev) => ({ ...prev, companiesUsed: prev.companiesUsed + 1 }));
      appendSandboxAudit('COMPANY_CREATED', 'Company', String(newId), `Created company "${newComp.name}"`);
      return;
    }

    const created = await apiClient.createCompany(payload);
    await hydrateServerData(created.id);
  };

  const handleUpdateCompany = async (id: number, payload: Partial<Company>) => {
    if (authMode === 'sandbox') {
      setCompanies((prev) => prev.map((c) => (c.id === id ? { ...c, ...payload } : c)));
      setSandboxWorkspaces((prev) => {
        const target = prev[id];
        if (!target) return prev;
        const updated = { ...target, company: { ...target.company, ...payload } };
        if (id === activeCompanyId) setWorkspace(updated);
        return { ...prev, [id]: updated };
      });
      appendSandboxAudit('COMPANY_ALTERED', 'Company', String(id), `Altered company "${payload.name}"`);
      return;
    }

    await apiClient.updateCompany(id, payload);
    await hydrateServerData(id);
  };

  const handleDeleteCompany = async (id: number) => {
    if (authMode === 'sandbox') {
      const remaining = companies.filter((c) => c.id !== id);
      setCompanies(remaining);
      const nextId = remaining[0]?.id || 0;
      setActiveCompanyId(nextId);
      setWorkspace(sandboxWorkspaces[nextId] || null);
      setLicenseUsage((prev) => ({ ...prev, companiesUsed: remaining.length }));
      appendSandboxAudit('COMPANY_DELETED', 'Company', String(id), 'Deleted company');
      return;
    }

    await apiClient.deleteCompany(id);
    await hydrateServerData();
  };

  const handlePostVoucher = async (payload: Record<string, unknown>) => {
    if (authMode === 'sandbox' && workspace) {
      const entriesInput = (payload.entries as Array<Record<string, unknown>>) || [];
      const check = validateVoucherBalance(
        entriesInput.map((e) => ({
          ledgerId: Number(e.ledgerId),
          entryType: (e.entryType === 'Cr' ? 'Cr' : 'Dr') as DrCr,
          amount: Number(e.amount || 0),
        }))
      );
      if (!check.valid) throw new Error(check.error);

      const newVId = Math.max(0, ...workspace.vouchers.map((v) => v.id)) + 1;
      const vType = payload.voucherType as VoucherType;
      const vNum =
        String(payload.voucherNumber || '').trim() ||
        generateNextVoucherNumber(
          vType,
          String(payload.financialYear || '2026-27'),
          workspace.vouchers.filter((v) => v.voucherType === vType).map((v) => v.voucherNumber)
        );

      const newVoucher: Voucher = {
        id: newVId,
        companyId: activeCompanyId,
        voucherType: vType,
        voucherNumber: vNum,
        voucherDate: String(payload.voucherDate),
        financialYear: String(payload.financialYear || '2026-27'),
        partyLedgerId: payload.partyLedgerId ? Number(payload.partyLedgerId) : null,
        referenceNo: String(payload.referenceNo || ''),
        narration: String(payload.narration || ''),
        totalAmount: check.totalDr,
        taxableAmount: Number(payload.taxableAmount || 0),
        cgstAmount: Number(payload.cgstAmount || 0),
        sgstAmount: Number(payload.sgstAmount || 0),
        igstAmount: Number(payload.igstAmount || 0),
        gstType: (payload.gstType as Voucher['gstType']) || 'None',
        status: 'Posted',
      };

      const baseLineId = Math.max(0, ...workspace.voucherEntries.map((e) => e.id)) + 1;
      const newLines = entriesInput.map((e, i) => ({
        id: baseLineId + i,
        voucherId: newVId,
        companyId: activeCompanyId,
        ledgerId: Number(e.ledgerId),
        entryType: (e.entryType === 'Cr' ? 'Cr' : 'Dr') as DrCr,
        amount: roundCurrency(Number(e.amount || 0)),
        stockItemId: e.stockItemId ? Number(e.stockItemId) : null,
        godownId: e.godownId ? Number(e.godownId) : null,
        batchNumber: String(e.batchNumber || '').trim(),
        manufacturingDate: String(e.manufacturingDate || '').trim(),
        expiryDate: String(e.expiryDate || '').trim(),
        quantity: Number(e.quantity || 0),
        rate: Number(e.rate || 0),
        gstRate: Number(e.gstRate || 0),
      }));

      for (const line of newLines) {
        if (line.manufacturingDate || line.expiryDate) {
          const checkDates = validateBatchDates(line.manufacturingDate, line.expiryDate);
          if (!checkDates.valid) throw new Error(checkDates.error);
        }
      }

      const direction = getVoucherStockDirection(vType);

      updateSandboxWorkspace((ws) => {
        let nextBatches = ws.stockBatches;
        const itemQtyDeltas = new Map<number, number>();

        for (const line of newLines) {
          if (line.stockItemId && (line.quantity || 0) > 0 && direction !== 0) {
            const delta = roundCurrency((line.quantity || 0) * direction);
            itemQtyDeltas.set(
              line.stockItemId,
              roundCurrency((itemQtyDeltas.get(line.stockItemId) || 0) + delta)
            );
            const item = ws.stockItems.find((s) => s.id === line.stockItemId);
            const batchNo = line.batchNumber || item?.batchNumber || '';
            if (batchNo && item) {
              nextBatches = applyBatchQuantityDelta(nextBatches, {
                companyId: activeCompanyId,
                stockItemId: item.id,
                godownId: line.godownId ?? item.godownId,
                batchNumber: batchNo,
                manufacturingDate: line.manufacturingDate || item.manufacturingDate,
                expiryDate: line.expiryDate || item.expiryDate,
                deltaQty: delta,
                costRate: direction > 0 && (line.rate || 0) > 0 ? line.rate || item.openingRate : item.openingRate,
              });
            }
          }
        }

        return {
          ...ws,
          vouchers: [newVoucher, ...ws.vouchers],
          voucherEntries: [...ws.voucherEntries, ...newLines],
          stockBatches: nextBatches,
          stockItems: ws.stockItems.map((item) => {
            const delta = itemQtyDeltas.get(item.id) || 0;
            if (delta === 0) return item;
            return { ...item, currentQty: Math.max(0, roundCurrency(item.currentQty + delta)) };
          }),
        };
      });
      appendSandboxAudit('VOUCHER_POSTED', 'Voucher', vNum, `Posted ${vType} voucher ${vNum} for ₹${check.totalDr}`);
      return;
    }

    await apiClient.createVoucher(activeCompanyId, payload);
    await hydrateServerData(activeCompanyId);
  };

  // Global Tally Prime Keyboard Shortcuts (F2-F12, Alt+G, Ctrl+K, Esc)
  useEffect(() => {
    if (authMode === 'unauthenticated') return;
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.altKey && e.key.toLowerCase() === 'g') || ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k')) {
        e.preventDefault();
        setGoToOpen((prev) => !prev);
        return;
      }
      if (e.key === 'Escape') {
        if (printVoucher) {
          setPrintVoucher(null);
        } else if (goToOpen) {
          setGoToOpen(false);
        } else if (activeSection !== 'dashboard') {
          setActiveSection('dashboard');
        }
        return;
      }
      if (e.key === 'F2') {
        e.preventDefault();
        setFinancialYear((prev) => FY_OPTIONS[(FY_OPTIONS.indexOf(prev) + 1) % FY_OPTIONS.length]);
      } else if (e.key === 'F3') {
        e.preventDefault();
        setActiveSection('companies');
      } else if (e.key === 'F4') {
        e.preventDefault();
        setSelectedVoucherType('Contra');
        setActiveSection('vouchers');
      } else if (e.key === 'F5' && e.altKey) {
        e.preventDefault();
        setSelectedVoucherType('Debit Note');
        setActiveSection('vouchers');
      } else if (e.key === 'F5') {
        e.preventDefault();
        setSelectedVoucherType('Payment');
        setActiveSection('vouchers');
      } else if (e.key === 'F6' && e.altKey) {
        e.preventDefault();
        setSelectedVoucherType('Credit Note');
        setActiveSection('vouchers');
      } else if (e.key === 'F6') {
        e.preventDefault();
        setSelectedVoucherType('Receipt');
        setActiveSection('vouchers');
      } else if (e.key === 'F7') {
        e.preventDefault();
        setSelectedVoucherType('Journal');
        setActiveSection('vouchers');
      } else if (e.key === 'F8') {
        e.preventDefault();
        setSelectedVoucherType('Sales');
        setActiveSection('vouchers');
      } else if (e.key === 'F9') {
        e.preventDefault();
        setSelectedVoucherType('Purchase');
        setActiveSection('vouchers');
      } else if (e.key === 'F11') {
        e.preventDefault();
        setActiveSection('gst');
      } else if (e.key === 'F12') {
        e.preventDefault();
        setActiveSection('reports');
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [authMode, activeSection, goToOpen, printVoucher]);

  if (authMode === 'unauthenticated' || !currentUser) {
    return (
      <LoginScreen
        darkMode={darkMode}
        onToggleTheme={() => setDarkMode((d) => !d)}
        onAuthenticated={handleAuthenticated}
        onLaunchDemoSandbox={launchDemoSandbox}
      />
    );
  }

  const openVoucher = (vt: VoucherType) => {
    setSelectedVoucherType(vt);
    setActiveSection('vouchers');
    setMobileMenuOpen(false);
  };

  const openReport = (tab: string) => {
    setActiveReportTab(tab);
    setActiveSection('reports');
    setMobileMenuOpen(false);
  };

  const functionKeys = [
    { key: 'F2', label: `FY ${financialYear}`, action: () => setFinancialYear((p) => FY_OPTIONS[(FY_OPTIONS.indexOf(p) + 1) % FY_OPTIONS.length]) },
    { key: 'F3', label: 'Company', action: () => setActiveSection('companies') },
    { key: 'F4', label: 'Contra', action: () => openVoucher('Contra') },
    { key: 'F5', label: 'Payment', action: () => openVoucher('Payment') },
    { key: 'F6', label: 'Receipt', action: () => openVoucher('Receipt') },
    { key: 'F7', label: 'Journal', action: () => openVoucher('Journal') },
    { key: 'F8', label: 'Sales', action: () => openVoucher('Sales') },
    { key: 'F9', label: 'Purchase', action: () => openVoucher('Purchase') },
    { key: 'Alt+F5', label: 'Debit Note', action: () => openVoucher('Debit Note') },
    { key: 'Alt+F6', label: 'Credit Note', action: () => openVoucher('Credit Note') },
    { key: 'F11', label: 'GST Return', action: () => setActiveSection('gst') },
    { key: 'F12', label: 'Reports', action: () => setActiveSection('reports') },
  ];

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 flex flex-col">
      {/* Top Application Header Bar */}
      <header className="no-print h-14 bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 px-4 lg:px-5 flex items-center justify-between gap-4 sticky top-0 z-30">
        {/* Zone 1: Brand + Active Company */}
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={() => setMobileMenuOpen((v) => !v)}
            aria-label="Toggle navigation menu"
            className="lg:hidden p-1.5 rounded-md hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
          <button
            type="button"
            onClick={() => setActiveSection('dashboard')}
            className="font-display font-bold text-sm tracking-tight text-teal-900 dark:text-teal-300 whitespace-nowrap shrink-0"
          >
            Demo Accounts Prime
          </button>
          {workspace && (
            <div className="hidden md:flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400 truncate">
              <span aria-hidden="true">/</span>
              <span className="font-medium text-slate-800 dark:text-slate-200 truncate max-w-xs">
                {workspace.company.name}
              </span>
              <span aria-hidden="true">·</span>
              <span className="font-mono">FY {financialYear}</span>
            </div>
          )}
        </div>

        {/* Zone 2: Tally Prime Go To Command Trigger */}
        <button
          type="button"
          onClick={() => setGoToOpen(true)}
          className="hidden sm:flex items-center justify-between gap-6 px-3 py-1.5 w-64 md:w-80 rounded-md border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-xs text-slate-500 hover:border-teal-600 transition-colors"
        >
          <span className="flex items-center gap-2 truncate">
            <Search className="w-3.5 h-3.5 shrink-0" />
            <span>Go To report, voucher, or ledger...</span>
          </span>
          <span className="font-mono text-[11px] text-slate-400 shrink-0">Alt+G</span>
        </button>

        {/* Zone 3: Connection Status, Theme, Account & Sign Out */}
        <div className="flex items-center gap-3 shrink-0">
          <div className="hidden xl:flex items-center gap-1.5 text-xs text-slate-600 dark:text-slate-400 whitespace-nowrap">
            <span
              className={`w-2 h-2 rounded-full ${
                connectionState === 'connected' ? 'bg-emerald-600' : 'bg-amber-500'
              }`}
            />
            <span className="font-mono">
              {authMode === 'sandbox'
                ? 'Demo Sandbox'
                : connectionState === 'connected'
                  ? serverAddress
                  : 'Reconnecting...'}
            </span>
          </div>

          <button
            type="button"
            onClick={() => setDarkMode((d) => !d)}
            aria-label={darkMode ? 'Switch to Light Mode' : 'Switch to Dark Mode'}
            className="p-2 rounded-md border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200"
          >
            {darkMode ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
          </button>

          <button
            type="button"
            onClick={handleLogout}
            aria-label="Sign out"
            className="px-3 py-1.5 rounded-md border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-xs font-medium flex items-center gap-1.5 whitespace-nowrap"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Sign Out</span>
          </button>
        </div>
      </header>

      {/* Main 3-Pane Tally Desktop Workspace */}
      <div className="flex-1 flex min-h-0">
        {/* Left Navigation Sidebar */}
        <aside
          className={`no-print ${
            mobileMenuOpen ? 'fixed inset-y-14 left-0 z-40 block' : 'hidden'
          } lg:static lg:block w-60 shrink-0 bg-white dark:bg-slate-900 border-r border-slate-200 dark:border-slate-800 flex flex-col justify-between overflow-y-auto`}
        >
          <div className="p-3 space-y-4">
            {/* Company & FY Selector */}
            <div className="p-3 rounded-md bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 space-y-2">
              <div className="text-[11px] font-medium text-slate-500">Active Company &amp; Period</div>
              <select
                aria-label="Switch active company"
                value={activeCompanyId}
                onChange={(e) => handleSelectCompany(Number(e.target.value))}
                className="w-full px-2 py-1.5 text-xs font-semibold rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900"
              >
                {companies.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
              <div className="flex items-center justify-between text-[11px] text-slate-500">
                <span>Period (F2)</span>
                <select
                  aria-label="Financial Year"
                  value={financialYear}
                  onChange={(e) => setFinancialYear(e.target.value)}
                  className="font-mono bg-transparent text-slate-800 dark:text-slate-200 font-semibold focus:outline-none"
                >
                  {FY_OPTIONS.map((fy) => (
                    <option key={fy} value={fy}>
                      {fy === 'ALL' ? 'All FYs' : `FY ${fy}`}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <nav aria-label="Primary Modules" className="space-y-0.5">
              {NAV_ITEMS.map((item) => {
                const Icon = item.icon;
                const active = activeSection === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      setActiveSection(item.id);
                      setMobileMenuOpen(false);
                    }}
                    className={`w-full px-3 py-2 rounded-md text-xs font-medium flex items-center gap-2.5 transition-colors whitespace-nowrap ${
                      active
                        ? 'bg-teal-800 text-white'
                        : 'text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                    }`}
                  >
                    <Icon className="w-4 h-4 shrink-0" />
                    <span className="truncate">{item.label}</span>
                  </button>
                );
              })}
            </nav>
          </div>

          <div className="p-4 border-t border-slate-200 dark:border-slate-800 text-xs space-y-1">
            <div className="font-semibold text-slate-800 dark:text-slate-200 truncate">
              {currentUser.fullName}
            </div>
            <div className="text-slate-500 dark:text-slate-400">
              {currentUser.role} · {currentUser.username}
            </div>
          </div>
        </aside>

        {/* Center Main Viewport */}
        <main className="flex-1 min-w-0 p-5 lg:p-6 overflow-y-auto">
          {loadingWorkspace && !workspace ? (
            <div className="py-20 text-center text-sm text-slate-500">
              Synchronizing accounting workspace from PostgreSQL server...
            </div>
          ) : !workspace ? (
            <div className="py-20 text-center text-sm text-slate-500">
              No active company loaded. Select or create a company under Companies (F3).
            </div>
          ) : (
            <>
              {activeSection === 'dashboard' && (
                <DashboardView
                  workspace={workspace}
                  financialYear={financialYear}
                  onNavigate={setActiveSection}
                  onOpenVoucher={openVoucher}
                  onOpenReport={openReport}
                  onPrintVoucher={setPrintVoucher}
                />
              )}

              {activeSection === 'companies' && (
                <CompaniesView
                  companies={companies}
                  activeCompanyId={activeCompanyId}
                  userRole={currentUser.role}
                  onSelectCompany={handleSelectCompany}
                  onCreateCompany={handleCreateCompany}
                  onUpdateCompany={handleUpdateCompany}
                  onDeleteCompany={handleDeleteCompany}
                />
              )}

              {activeSection === 'masters' && (
                <MastersView
                  workspace={workspace}
                  userRole={currentUser.role}
                  onCreateGroup={async (payload: { name: string; parentGroup: string; nature: AccountNature }) => {
                    if (authMode === 'sandbox') {
                      const newId = Math.max(0, ...workspace.groups.map((g) => g.id)) + 1;
                      updateSandboxWorkspace((ws) => ({
                        ...ws,
                        groups: [...ws.groups, { id: newId, companyId: activeCompanyId, ...payload, isPrimary: false }],
                      }));
                      appendSandboxAudit('GROUP_CREATED', 'Group', String(newId), `Created group "${payload.name}"`);
                      return;
                    }
                    await apiClient.createGroup(activeCompanyId, payload);
                    await hydrateServerData(activeCompanyId);
                  }}
                  onCreateLedger={async (payload) => {
                    if (authMode === 'sandbox') {
                      const newId = Math.max(0, ...workspace.ledgers.map((l) => l.id)) + 1;
                      updateSandboxWorkspace((ws) => ({
                        ...ws,
                        ledgers: [
                          ...ws.ledgers,
                          {
                            id: newId,
                            companyId: activeCompanyId,
                            groupId: Number(payload.groupId),
                            name: String(payload.name),
                            code: String(payload.code || ''),
                            openingBalance: Number(payload.openingBalance || 0),
                            openingType: (payload.openingType === 'Cr' ? 'Cr' : 'Dr') as DrCr,
                            gstin: String(payload.gstin || ''),
                            state: String(payload.state || 'Maharashtra'),
                            taxType: (payload.taxType as 'None' | 'CGST' | 'SGST' | 'IGST') || 'None',
                            taxRate: Number(payload.taxRate || 0),
                            bankAccountNo: String(payload.bankAccountNo || ''),
                            ifscCode: String(payload.ifscCode || ''),
                            creditLimit: 0,
                          },
                        ],
                      }));
                      appendSandboxAudit('LEDGER_CREATED', 'Ledger', String(newId), `Created ledger "${payload.name}"`);
                      return;
                    }
                    await apiClient.createLedger(activeCompanyId, payload);
                    await hydrateServerData(activeCompanyId);
                  }}
                  onDeleteLedger={async (id) => {
                    if (authMode === 'sandbox') {
                      const used = workspace.voucherEntries.some((e) => e.ledgerId === id);
                      if (used) throw new Error('Cannot delete a ledger referenced by existing vouchers.');
                      updateSandboxWorkspace((ws) => ({
                        ...ws,
                        ledgers: ws.ledgers.filter((l) => l.id !== id),
                      }));
                      return;
                    }
                    await apiClient.deleteLedger(activeCompanyId, id);
                    await hydrateServerData(activeCompanyId);
                  }}
                  onImportLedgers={async (rows) => {
                    if (authMode === 'sandbox') {
                      let nextId = Math.max(0, ...workspace.ledgers.map((l) => l.id)) + 1;
                      const added = rows
                        .filter((r) => r.name)
                        .map((r) => {
                          const grp = workspace.groups.find(
                            (g) => g.name.toLowerCase() === (r.group || '').toLowerCase()
                          );
                          return {
                            id: nextId++,
                            companyId: activeCompanyId,
                            groupId: grp?.id || workspace.groups[0].id,
                            name: r.name,
                            code: (r.code || '').toUpperCase(),
                            openingBalance: Number(r.opening_balance || r.openingbalance || 0),
                            openingType: ((r.type || 'Dr').toLowerCase() === 'cr' ? 'Cr' : 'Dr') as DrCr,
                            gstin: (r.gstin || '').toUpperCase(),
                            state: r.state || workspace.company.state,
                            taxType: 'None' as const,
                            taxRate: 0,
                            bankAccountNo: '',
                            ifscCode: '',
                            creditLimit: 0,
                          };
                        });
                      updateSandboxWorkspace((ws) => ({ ...ws, ledgers: [...ws.ledgers, ...added] }));
                      appendSandboxAudit('EXCEL_IMPORT', 'Ledger', String(added.length), `Imported ${added.length} ledgers`);
                      return added.length;
                    }
                    const res = await apiClient.importLedgers(activeCompanyId, rows);
                    await hydrateServerData(activeCompanyId);
                    return res.importedCount;
                  }}
                />
              )}

              {activeSection === 'vouchers' && (
                <VoucherEntryView
                  workspace={workspace}
                  selectedVoucherType={selectedVoucherType}
                  financialYear={financialYear}
                  userRole={currentUser.role}
                  onChangeVoucherType={setSelectedVoucherType}
                  onPostVoucher={handlePostVoucher}
                  onCancelVoucher={async (id) => {
                    if (authMode === 'sandbox') {
                      updateSandboxWorkspace((ws) => ({
                        ...ws,
                        vouchers: ws.vouchers.map((v) => (v.id === id ? { ...v, status: 'Cancelled' } : v)),
                      }));
                      appendSandboxAudit('VOUCHER_CANCELLED', 'Voucher', String(id), 'Cancelled voucher');
                      return;
                    }
                    await apiClient.cancelVoucher(activeCompanyId, id);
                    await hydrateServerData(activeCompanyId);
                  }}
                  onPrintVoucher={setPrintVoucher}
                />
              )}

              {activeSection === 'inventory' && (
                <InventoryView
                  workspace={workspace}
                  userRole={currentUser.role}
                  onCreateStockItem={async (payload) => {
                    if (authMode === 'sandbox') {
                      const mfg = String(payload.manufacturingDate || '').trim();
                      const exp = String(payload.expiryDate || '').trim();
                      const dateCheck = validateBatchDates(mfg, exp);
                      if (!dateCheck.valid) throw new Error(dateCheck.error);

                      const newId = Math.max(0, ...workspace.stockItems.map((s) => s.id)) + 1;
                      const openingQty = Number(payload.openingQty || 0);
                      const openingRate = Number(payload.openingRate || 0);
                      const batchNo = String(payload.batchNumber || 'BT-001').trim();
                      const godownId = payload.godownId ? Number(payload.godownId) : null;

                      updateSandboxWorkspace((ws) => {
                        const nextBatchId = Math.max(0, ...ws.stockBatches.map((b) => b.id)) + 1;
                        return {
                          ...ws,
                          stockItems: [
                            ...ws.stockItems,
                            {
                              id: newId,
                              companyId: activeCompanyId,
                              stockGroupId: Number(payload.stockGroupId),
                              unitId: Number(payload.unitId),
                              godownId,
                              name: String(payload.name),
                              sku: String(payload.sku || ''),
                              category: String(payload.category || 'Standard'),
                              hsnCode: String(payload.hsnCode || ''),
                              gstRate: Number(payload.gstRate || 18),
                              openingQty,
                              currentQty: openingQty,
                              openingRate,
                              standardSellingRate: Number(payload.standardSellingRate || 0),
                              batchNumber: batchNo,
                              manufacturingDate: mfg,
                              expiryDate: exp,
                              trackBatches: payload.trackBatches !== false,
                              reorderLevel: Number(payload.reorderLevel || 5),
                            },
                          ],
                          stockBatches: batchNo
                            ? [
                                ...ws.stockBatches,
                                {
                                  id: nextBatchId,
                                  companyId: activeCompanyId,
                                  stockItemId: newId,
                                  godownId,
                                  batchNumber: batchNo,
                                  manufacturingDate: mfg,
                                  expiryDate: exp,
                                  openingQty,
                                  currentQty: openingQty,
                                  costRate: openingRate,
                                },
                              ]
                            : ws.stockBatches,
                        };
                      });
                      appendSandboxAudit('STOCK_ITEM_CREATED', 'StockItem', String(newId), `Created stock item "${payload.name}" (Batch ${batchNo})`);
                      return;
                    }
                    await apiClient.createStockItem(activeCompanyId, payload);
                    await hydrateServerData(activeCompanyId);
                  }}
                  onCreateStockBatch={async (payload) => {
                    if (authMode === 'sandbox') {
                      const mfg = String(payload.manufacturingDate || '').trim();
                      const exp = String(payload.expiryDate || '').trim();
                      const dateCheck = validateBatchDates(mfg, exp);
                      if (!dateCheck.valid) throw new Error(dateCheck.error);
                      const batchNo = String(payload.batchNumber || '').trim();
                      const stockItemId = Number(payload.stockItemId);
                      const openingQty = roundCurrency(Number(payload.openingQty ?? 0));
                      if (!batchNo || !stockItemId) throw new Error('Stock item and batch number are required.');

                      updateSandboxWorkspace((ws) => {
                        const nextId = Math.max(0, ...ws.stockBatches.map((b) => b.id)) + 1;
                        const item = ws.stockItems.find((s) => s.id === stockItemId);
                        return {
                          ...ws,
                          stockBatches: [
                            ...ws.stockBatches,
                            {
                              id: nextId,
                              companyId: activeCompanyId,
                              stockItemId,
                              godownId: payload.godownId ? Number(payload.godownId) : item?.godownId ?? null,
                              batchNumber: batchNo,
                              manufacturingDate: mfg,
                              expiryDate: exp,
                              openingQty,
                              currentQty: openingQty,
                              costRate: roundCurrency(Number(payload.costRate || item?.openingRate || 0)),
                            },
                          ],
                          stockItems: ws.stockItems.map((s) =>
                            s.id === stockItemId
                              ? { ...s, currentQty: roundCurrency(s.currentQty + openingQty) }
                              : s
                          ),
                        };
                      });
                      appendSandboxAudit('STOCK_BATCH_CREATED', 'StockBatch', batchNo, `Added batch ${batchNo} (Qty ${openingQty}, Mfg ${mfg || 'N/A'}, Exp ${exp || 'None'})`);
                      return;
                    }
                    await apiClient.createStockBatch(activeCompanyId, payload);
                    await hydrateServerData(activeCompanyId);
                  }}
                  onUpdateStockBatch={async (batchId, payload) => {
                    if (authMode === 'sandbox') {
                      const mfg = String(payload.manufacturingDate ?? '').trim();
                      const exp = String(payload.expiryDate ?? '').trim();
                      const dateCheck = validateBatchDates(mfg, exp);
                      if (!dateCheck.valid) throw new Error(dateCheck.error);
                      const batchNo = String(payload.batchNumber || '').trim();
                      if (!batchNo) throw new Error('Batch number is required.');

                      updateSandboxWorkspace((ws) => ({
                        ...ws,
                        stockBatches: ws.stockBatches.map((b) =>
                          b.id === batchId
                            ? {
                                ...b,
                                batchNumber: batchNo,
                                manufacturingDate: mfg,
                                expiryDate: exp,
                                godownId: payload.godownId !== undefined ? (payload.godownId ? Number(payload.godownId) : null) : b.godownId,
                                costRate: payload.costRate !== undefined ? roundCurrency(Number(payload.costRate)) : b.costRate,
                              }
                            : b
                        ),
                      }));
                      appendSandboxAudit('STOCK_BATCH_UPDATED', 'StockBatch', batchNo, `Updated batch ${batchNo} (Mfg ${mfg || 'N/A'}, Exp ${exp || 'None'})`);
                      return;
                    }
                    await apiClient.updateStockBatch(activeCompanyId, batchId, payload);
                    await hydrateServerData(activeCompanyId);
                  }}
                  onCreateStockMovement={async (payload) => {
                    if (authMode === 'sandbox') {
                      const newId = Math.max(0, ...workspace.stockMovements.map((m) => m.id)) + 1;
                      const qty = Number(payload.quantity || 0);
                      const type = payload.movementType as 'Transfer' | 'Adjustment-In' | 'Adjustment-Out';
                      const itemId = Number(payload.stockItemId);
                      const batchNo = String(payload.batchNumber || '').trim();
                      const mfg = String(payload.manufacturingDate || '').trim();
                      const exp = String(payload.expiryDate || '').trim();

                      updateSandboxWorkspace((ws) => ({
                        ...ws,
                        stockMovements: [
                          {
                            id: newId,
                            companyId: activeCompanyId,
                            movementType: type,
                            stockItemId: itemId,
                            fromGodownId: payload.fromGodownId ? Number(payload.fromGodownId) : null,
                            toGodownId: payload.toGodownId ? Number(payload.toGodownId) : null,
                            batchNumber: batchNo,
                            manufacturingDate: mfg,
                            expiryDate: exp,
                            quantity: qty,
                            rate: 0,
                            movementDate: String(payload.movementDate),
                            referenceNo: `MOV-${newId}`,
                            notes: String(payload.notes || ''),
                          },
                          ...ws.stockMovements,
                        ],
                        stockItems: ws.stockItems.map((s) => {
                          if (s.id !== itemId) return s;
                          if (type === 'Adjustment-In') return { ...s, currentQty: roundCurrency(s.currentQty + qty) };
                          if (type === 'Adjustment-Out') return { ...s, currentQty: Math.max(0, roundCurrency(s.currentQty - qty)) };
                          return { ...s, godownId: payload.toGodownId ? Number(payload.toGodownId) : s.godownId };
                        }),
                        stockBatches: ws.stockBatches.map((b) => {
                          if (b.stockItemId !== itemId || (batchNo && b.batchNumber !== batchNo)) return b;
                          if (type === 'Adjustment-In') return { ...b, currentQty: roundCurrency(b.currentQty + qty) };
                          if (type === 'Adjustment-Out') return { ...b, currentQty: Math.max(0, roundCurrency(b.currentQty - qty)) };
                          return { ...b, godownId: payload.toGodownId ? Number(payload.toGodownId) : b.godownId };
                        }),
                      }));
                      return;
                    }
                    await apiClient.createStockMovement(activeCompanyId, payload);
                    await hydrateServerData(activeCompanyId);
                  }}
                  onCreateStockGroup={async (payload) => {
                    if (authMode === 'sandbox') {
                      const newId = Math.max(0, ...workspace.stockGroups.map((g) => g.id)) + 1;
                      updateSandboxWorkspace((ws) => ({
                        ...ws,
                        stockGroups: [...ws.stockGroups, { id: newId, companyId: activeCompanyId, ...payload }],
                      }));
                      return;
                    }
                    await apiClient.createStockGroup(activeCompanyId, payload);
                    await hydrateServerData(activeCompanyId);
                  }}
                  onCreateUnit={async (payload) => {
                    if (authMode === 'sandbox') {
                      const newId = Math.max(0, ...workspace.units.map((u) => u.id)) + 1;
                      updateSandboxWorkspace((ws) => ({
                        ...ws,
                        units: [...ws.units, { id: newId, companyId: activeCompanyId, ...payload }],
                      }));
                      return;
                    }
                    await apiClient.createUnit(activeCompanyId, payload);
                    await hydrateServerData(activeCompanyId);
                  }}
                  onCreateGodown={async (payload) => {
                    if (authMode === 'sandbox') {
                      const newId = Math.max(0, ...workspace.godowns.map((g) => g.id)) + 1;
                      updateSandboxWorkspace((ws) => ({
                        ...ws,
                        godowns: [...ws.godowns, { id: newId, companyId: activeCompanyId, ...payload }],
                      }));
                      return;
                    }
                    await apiClient.createGodown(activeCompanyId, payload);
                    await hydrateServerData(activeCompanyId);
                  }}
                />
              )}

              {activeSection === 'gst' && (
                <GstModuleView
                  workspace={workspace}
                  financialYear={financialYear}
                  userRole={currentUser.role}
                  onSaveGstSettings={async (payload) => {
                    if (authMode === 'sandbox') {
                      updateSandboxWorkspace((ws) => ({
                        ...ws,
                        gstSetting: {
                          id: ws.gstSetting?.id || 1,
                          companyId: activeCompanyId,
                          gstin: String(payload.gstin || ''),
                          stateName: String(payload.stateName || 'Maharashtra'),
                          stateCode: String(payload.stateCode || '27'),
                          registrationType: (payload.registrationType as 'Regular' | 'Composition' | 'Unregistered') || 'Regular',
                          filingPeriodicity: (payload.filingPeriodicity as 'Monthly' | 'Quarterly') || 'Monthly',
                          eWayBillEnabled: Boolean(payload.eWayBillEnabled),
                          eInvoicingEnabled: Boolean(payload.eInvoicingEnabled),
                          defaultTaxRate: Number(payload.defaultTaxRate || 18),
                        },
                      }));
                      return;
                    }
                    await apiClient.updateGstSettings(activeCompanyId, payload);
                    await hydrateServerData(activeCompanyId);
                  }}
                />
              )}

              {activeSection === 'reports' && (
                <ReportsView
                  workspace={workspace}
                  financialYear={financialYear}
                  initialReportTab={activeReportTab}
                  onPrintVoucher={setPrintVoucher}
                />
              )}

              {activeSection === 'server' && (
                <ServerAdminView
                  isDemoSandbox={authMode === 'sandbox'}
                  currentUser={currentUser}
                  serverConfig={serverConfig}
                  licenseUsage={licenseUsage}
                  connectedClients={connectedClients}
                  usersList={usersList}
                  auditLogs={auditLogs}
                  onRefresh={async () => {
                    if (authMode === 'server') await hydrateServerData(activeCompanyId);
                  }}
                  onUpdateServerConfig={async (payload) => {
                    if (authMode === 'sandbox') {
                      setServerConfig((prev) => ({ ...prev, ...payload }));
                      appendSandboxAudit('SERVER_CONFIG_UPDATED', 'ServerConfig', '1', `Updated LAN IP ${payload.lanIp}:${payload.port}`);
                      return;
                    }
                    const updated = await apiClient.updateServerConfig(payload);
                    setServerConfig(updated);
                  }}
                  onExportBackup={async () => {
                    if (authMode === 'sandbox') {
                      setServerConfig((prev) => ({ ...prev, lastBackupAt: new Date().toISOString() }));
                      appendSandboxAudit('DATABASE_BACKUP', 'Backup', 'sandbox', 'Exported sandbox snapshot');
                      return { backupVersion: '1.0', generatedAt: new Date().toISOString(), companies, workspace };
                    }
                    const snap = await apiClient.downloadBackup();
                    await hydrateServerData(activeCompanyId);
                    return snap;
                  }}
                  onCreateUser={async (payload) => {
                    if (authMode === 'sandbox') {
                      if (usersList.length >= 5) throw new Error('Demo License limit reached: maximum 5 users.');
                      const newUser: UserProfile = {
                        id: Math.max(0, ...usersList.map((u) => u.id)) + 1,
                        uid: `sandbox:${payload.username}`,
                        username: payload.username,
                        email: payload.email,
                        fullName: payload.fullName,
                        role: payload.role,
                        isActive: true,
                      };
                      setUsersList((prev) => [...prev, newUser]);
                      setLicenseUsage((prev) => ({ ...prev, usersUsed: prev.usersUsed + 1 }));
                      appendSandboxAudit('USER_CREATED', 'User', payload.username, `Provisioned ${payload.role} user`);
                      return;
                    }
                    await apiClient.createUser(payload);
                    await hydrateServerData(activeCompanyId);
                  }}
                  onUpdateUser={async (id, payload) => {
                    if (authMode === 'sandbox') {
                      setUsersList((prev) => prev.map((u) => (u.id === id ? { ...u, ...payload } : u)));
                      return;
                    }
                    await apiClient.updateUser(id, payload);
                    await hydrateServerData(activeCompanyId);
                  }}
                />
              )}

              {activeSection === 'docs' && <DocsDeliverablesView />}
            </>
          )}
        </main>

        {/* Right Tally Prime Function Key Shortcut Rail */}
        <aside
          aria-label="Tally Function Key Shortcuts"
          className="no-print hidden xl:flex flex-col w-44 shrink-0 bg-slate-100/70 dark:bg-slate-900/70 border-l border-slate-200 dark:border-slate-800 p-2.5 space-y-1.5 overflow-y-auto"
        >
          <div className="px-2 py-1 text-[11px] font-semibold text-slate-500 dark:text-slate-400">
            Function Keys
          </div>
          {functionKeys.map((fk) => (
            <button
              key={fk.key}
              type="button"
              onClick={fk.action}
              className="w-full px-2.5 py-2 rounded bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:border-teal-600 dark:hover:border-teal-500 text-left text-xs flex items-center justify-between gap-2 transition-colors"
            >
              <span className="font-mono font-semibold text-amber-700 dark:text-amber-400 shrink-0">
                {fk.key}
              </span>
              <span className="text-slate-700 dark:text-slate-200 truncate font-medium">{fk.label}</span>
            </button>
          ))}
        </aside>
      </div>

      {/* Go To Modal */}
      {goToOpen && workspace && (
        <GoToModal
          ledgers={workspace.ledgers}
          stockItems={workspace.stockItems}
          onNavigate={setActiveSection}
          onOpenVoucher={openVoucher}
          onOpenReport={openReport}
          onClose={() => setGoToOpen(false)}
        />
      )}

      {/* Printable GST Tax Invoice / Voucher Modal */}
      {printVoucher && workspace && (
        <InvoicePrintModal
          voucher={printVoucher}
          entries={workspace.voucherEntries.filter((e) => e.voucherId === printVoucher.id)}
          company={workspace.company}
          ledgers={workspace.ledgers}
          stockItems={workspace.stockItems}
          onClose={() => setPrintVoucher(null)}
        />
      )}
    </div>
  );
}

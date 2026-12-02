import express from 'express';
import path from 'node:path';
import os from 'node:os';
import { fileURLToPath } from 'node:url';
import { createServer as createViteServer } from 'vite';
import { and, count, desc, eq } from 'drizzle-orm';
import { db } from './src/db/index.ts';
import {
  auditLogs,
  companies,
  godowns,
  groups,
  gstSettings,
  ledgers,
  serverConfig,
  stockBatches,
  stockGroups,
  stockItems,
  stockMovements,
  units,
  users,
  voucherEntries,
  vouchers,
} from './src/db/schema.ts';
import {
  ensureDemoServerConfig,
  seedDefaultMastersForCompany,
  seedSampleDemoCompany,
} from './src/db/seedCompany.ts';
import {
  listConnectedClients,
  removeClientSession,
  requireAuth,
  requireRole,
  trackClientSession,
  type AuthRequest,
} from './src/middleware/auth.ts';
import { hashPassword, signSessionToken, verifyPassword } from './src/lib/passwordCrypto.ts';
import {
  generateNextVoucherNumber,
  roundCurrency,
  validateVoucherBalance,
} from './src/lib/accountingEngine.ts';
import { validateBatchDates } from './src/lib/batchEngine.ts';
import type { DrCr, UserRole, VoucherType } from './src/types/accounting.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const DEMO_MAX_USERS = 5;
const DEMO_MAX_COMPANIES = 2;

const app = express();
app.use(express.json({ limit: '5mb' }));

function getClientIp(req: express.Request): string {
  const fwd = req.headers['x-forwarded-for'];
  if (typeof fwd === 'string' && fwd.length > 0) {
    return fwd.split(',')[0].trim();
  }
  return req.socket.remoteAddress || '127.0.0.1';
}

function getLocalLanIp(): string {
  const interfaces = os.networkInterfaces();
  for (const name of Object.keys(interfaces)) {
    for (const iface of interfaces[name] || []) {
      if (iface.family === 'IPv4' && !iface.internal) {
        return iface.address;
      }
    }
  }
  return '127.0.0.1';
}

async function recordAudit(params: {
  companyId?: number | null;
  userId?: number | null;
  username: string;
  role: string;
  action: string;
  entityType: string;
  entityId?: string | number;
  details: string;
  ipAddress: string;
}) {
  try {
    await db.insert(auditLogs).values({
      companyId: params.companyId ?? null,
      userId: params.userId ?? null,
      username: params.username,
      role: params.role,
      action: params.action,
      entityType: params.entityType,
      entityId: String(params.entityId ?? ''),
      details: params.details,
      ipAddress: params.ipAddress,
    });
  } catch (err) {
    console.error('Audit log insert failed:', err);
  }
}

// ---------------------------------------------------------------------------
// 1. Public Health & LAN Discovery Endpoint
// ---------------------------------------------------------------------------
app.get('/api/health', async (_req, res) => {
  try {
    const [userCountRow] = await db.select({ total: count() }).from(users);
    const hasAdmin = (userCountRow?.total ?? 0) > 0;
    const hasEnvBootstrap = Boolean(process.env.ADMIN_BOOTSTRAP_PASSCODE?.trim());
    return res.json({
      status: 'ok',
      service: 'Demo Accounts Prime Server',
      mode: 'Demo License (Max 5 Users · Max 2 Companies)',
      lanIp: getLocalLanIp(),
      port: Number(process.env.SERVER_PORT || process.env.PORT || 3000),
      hasAdmin,
      bootstrapLocked: hasAdmin || hasEnvBootstrap,
      serverTime: new Date().toISOString(),
    });
  } catch (error) {
    console.error('Health check database query failed:', error);
    return res.status(503).json({
      status: 'degraded',
      error: 'Database service temporarily unavailable.',
    });
  }
});

// ---------------------------------------------------------------------------
// 2. Authentication (First-Run Admin Bootstrap, Username/Password, Firebase)
// ---------------------------------------------------------------------------
app.post('/api/auth/bootstrap', async (req, res) => {
  try {
    const envPasscode = process.env.ADMIN_BOOTSTRAP_PASSCODE?.trim();
    const [existingUsers] = await db.select({ total: count() }).from(users);
    if ((existingUsers?.total ?? 0) > 0) {
      return res.status(409).json({ error: 'Server administrator is already initialized. Please sign in.' });
    }

    const username = String(req.body?.username || '').trim().toLowerCase();
    const password = String(req.body?.password || '');
    const fullName = String(req.body?.fullName || 'System Administrator').trim();
    const email = String(req.body?.email || `${username || 'admin'}@accounts.local`).trim();

    if (!/^[a-z0-9._-]{3,32}$/.test(username)) {
      return res.status(400).json({ error: 'Username must be 3–32 characters (letters, numbers, dot, underscore, hyphen).' });
    }
    if (password.length < 8) {
      return res.status(400).json({ error: 'Password must be at least 8 characters long.' });
    }
    if (envPasscode && password !== envPasscode) {
      return res.status(403).json({ error: 'Provided password does not match configured server bootstrap passcode.' });
    }

    const passwordHash = hashPassword(password);
    const [created] = await db
      .insert(users)
      .values({
        uid: `local:${username}`,
        username,
        email,
        fullName,
        passwordHash,
        role: 'Admin',
        isActive: true,
        lastLoginAt: new Date(),
      })
      .returning();

    await seedSampleDemoCompany(created.id);

    const ipAddress = getClientIp(req);
    await recordAudit({
      userId: created.id,
      username: created.username,
      role: 'Admin',
      action: 'ADMIN_BOOTSTRAP',
      entityType: 'User',
      entityId: created.id,
      details: 'Initialized primary server Admin account and seeded sample demo company',
      ipAddress,
    });

    const token = signSessionToken({
      userId: created.id,
      uid: created.uid,
      username: created.username,
      role: created.role,
    });

    trackClientSession(
      {
        id: created.id,
        uid: created.uid,
        username: created.username,
        email: created.email,
        fullName: created.fullName,
        role: 'Admin',
        isActive: true,
      },
      ipAddress,
      String(req.headers['x-client-host'] || 'Admin-Workstation')
    );

    return res.status(201).json({
      token,
      user: {
        id: created.id,
        uid: created.uid,
        username: created.username,
        email: created.email,
        fullName: created.fullName,
        role: created.role,
        isActive: created.isActive,
      },
    });
  } catch (error) {
    console.error('Admin bootstrap failed:', error);
    return res.status(500).json({ error: 'Failed to initialize server administrator.' });
  }
});

app.post('/api/auth/login', async (req, res) => {
  try {
    const username = String(req.body?.username || '').trim().toLowerCase();
    const password = String(req.body?.password || '');

    if (!username || !password) {
      return res.status(400).json({ error: 'Username and password are required.' });
    }

    const found = await db.select().from(users).where(eq(users.username, username)).limit(1);
    if (found.length === 0) {
      return res.status(401).json({ error: 'Invalid username or password.' });
    }

    const account = found[0];
    if (!account.isActive) {
      return res.status(403).json({ error: 'This user account is disabled. Contact Admin.' });
    }

    const envPasscode = process.env.ADMIN_BOOTSTRAP_PASSCODE?.trim();
    const envMatches = Boolean(envPasscode && account.role === 'Admin' && password === envPasscode);
    const hashMatches = account.passwordHash ? verifyPassword(password, account.passwordHash) : false;

    if (!envMatches && !hashMatches) {
      return res.status(401).json({ error: 'Invalid username or password.' });
    }

    await db.update(users).set({ lastLoginAt: new Date() }).where(eq(users.id, account.id));

    const ipAddress = getClientIp(req);
    await recordAudit({
      userId: account.id,
      username: account.username,
      role: account.role,
      action: 'USER_LOGIN',
      entityType: 'Session',
      entityId: account.id,
      details: `Authenticated via LAN credentials from ${ipAddress}`,
      ipAddress,
    });

    const token = signSessionToken({
      userId: account.id,
      uid: account.uid,
      username: account.username,
      role: account.role,
    });

    return res.json({
      token,
      user: {
        id: account.id,
        uid: account.uid,
        username: account.username,
        email: account.email,
        fullName: account.fullName,
        role: account.role,
        isActive: account.isActive,
      },
    });
  } catch (error) {
    console.error('Login error:', error);
    return res.status(500).json({ error: 'Authentication service error.' });
  }
});

app.get('/api/auth/me', requireAuth, async (req: AuthRequest, res) => {
  try {
    // Ensure a sample company exists for newly signed-in Firebase users when database is fresh
    if (req.authUser) {
      await seedSampleDemoCompany(req.authUser.id);
    }
    return res.json({ user: req.authUser });
  } catch (error) {
    console.error('Error loading profile:', error);
    return res.status(500).json({ error: 'Failed to load user profile.' });
  }
});

app.post('/api/auth/logout', requireAuth, async (req: AuthRequest, res) => {
  const ipAddress = getClientIp(req);
  if (req.authUser) {
    removeClientSession(req.authUser.username, ipAddress);
    await recordAudit({
      userId: req.authUser.id,
      username: req.authUser.username,
      role: req.authUser.role,
      action: 'USER_LOGOUT',
      entityType: 'Session',
      entityId: req.authUser.id,
      details: 'Closed active accounting session',
      ipAddress,
    });
  }
  return res.json({ success: true });
});

// ---------------------------------------------------------------------------
// 3. Company Management (Demo Limit: Max 2 Companies)
// ---------------------------------------------------------------------------
app.get('/api/companies', requireAuth, async (_req, res) => {
  try {
    const rows = await db.select().from(companies).orderBy(companies.id);
    return res.json(rows);
  } catch (error) {
    console.error('Failed to list companies:', error);
    return res.status(500).json({ error: 'Failed to load companies.' });
  }
});

app.post('/api/companies', requireAuth, requireRole(['Admin', 'Accountant']), async (req: AuthRequest, res) => {
  try {
    const [existing] = await db.select({ total: count() }).from(companies);
    if ((existing?.total ?? 0) >= DEMO_MAX_COMPANIES) {
      return res.status(400).json({
        error: `Demo License limit reached: maximum ${DEMO_MAX_COMPANIES} companies are allowed.`,
      });
    }

    const name = String(req.body?.name || '').trim();
    if (!name) {
      return res.status(400).json({ error: 'Company name is required.' });
    }

    const state = String(req.body?.state || 'Maharashtra').trim();
    const stateCode = String(req.body?.stateCode || '27').trim();
    const gstin = String(req.body?.gstin || '').trim().toUpperCase();

    const [created] = await db
      .insert(companies)
      .values({
        name,
        mailingName: String(req.body?.mailingName || name).trim(),
        address: String(req.body?.address || '').trim(),
        state,
        stateCode,
        country: String(req.body?.country || 'India').trim(),
        pincode: String(req.body?.pincode || '400001').trim(),
        phone: String(req.body?.phone || '').trim(),
        email: String(req.body?.email || '').trim(),
        financialYearStart: String(req.body?.financialYearStart || '2026-04-01'),
        booksBeginningFrom: String(req.body?.booksBeginningFrom || '2026-04-01'),
        currencySymbol: String(req.body?.currencySymbol || '₹'),
        gstin,
        gstRegistrationType: String(req.body?.gstRegistrationType || 'Regular'),
        createdBy: req.authUser!.id,
      })
      .returning();

    await seedDefaultMastersForCompany(created.id, state, gstin, stateCode);

    await recordAudit({
      companyId: created.id,
      userId: req.authUser!.id,
      username: req.authUser!.username,
      role: req.authUser!.role,
      action: 'COMPANY_CREATED',
      entityType: 'Company',
      entityId: created.id,
      details: `Created company "${created.name}" (${created.state})`,
      ipAddress: getClientIp(req),
    });

    return res.status(201).json(created);
  } catch (error) {
    console.error('Failed to create company:', error);
    return res.status(500).json({ error: 'Failed to create company.' });
  }
});

app.put('/api/companies/:id', requireAuth, requireRole(['Admin', 'Accountant']), async (req: AuthRequest, res) => {
  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id)) return res.status(400).json({ error: 'Invalid company ID.' });

    const name = String(req.body?.name || '').trim();
    if (!name) return res.status(400).json({ error: 'Company name is required.' });

    const [updated] = await db
      .update(companies)
      .set({
        name,
        mailingName: String(req.body?.mailingName || name).trim(),
        address: String(req.body?.address || '').trim(),
        state: String(req.body?.state || 'Maharashtra').trim(),
        stateCode: String(req.body?.stateCode || '27').trim(),
        country: String(req.body?.country || 'India').trim(),
        pincode: String(req.body?.pincode || '').trim(),
        phone: String(req.body?.phone || '').trim(),
        email: String(req.body?.email || '').trim(),
        financialYearStart: String(req.body?.financialYearStart || '2026-04-01'),
        booksBeginningFrom: String(req.body?.booksBeginningFrom || '2026-04-01'),
        currencySymbol: String(req.body?.currencySymbol || '₹'),
        gstin: String(req.body?.gstin || '').trim().toUpperCase(),
        gstRegistrationType: String(req.body?.gstRegistrationType || 'Regular'),
      })
      .where(eq(companies.id, id))
      .returning();

    if (!updated) return res.status(404).json({ error: 'Company not found.' });

    await db
      .update(gstSettings)
      .set({
        gstin: updated.gstin,
        stateName: updated.state,
        stateCode: updated.stateCode,
        registrationType: updated.gstRegistrationType,
        updatedAt: new Date(),
      })
      .where(eq(gstSettings.companyId, id));

    await recordAudit({
      companyId: id,
      userId: req.authUser!.id,
      username: req.authUser!.username,
      role: req.authUser!.role,
      action: 'COMPANY_ALTERED',
      entityType: 'Company',
      entityId: id,
      details: `Altered company settings for "${updated.name}"`,
      ipAddress: getClientIp(req),
    });

    return res.json(updated);
  } catch (error) {
    console.error('Failed to update company:', error);
    return res.status(500).json({ error: 'Failed to alter company.' });
  }
});

app.delete('/api/companies/:id', requireAuth, requireRole(['Admin']), async (req: AuthRequest, res) => {
  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id)) return res.status(400).json({ error: 'Invalid company ID.' });

    const [deleted] = await db.delete(companies).where(eq(companies.id, id)).returning();
    if (!deleted) return res.status(404).json({ error: 'Company not found.' });

    await recordAudit({
      companyId: null,
      userId: req.authUser!.id,
      username: req.authUser!.username,
      role: req.authUser!.role,
      action: 'COMPANY_DELETED',
      entityType: 'Company',
      entityId: id,
      details: `Deleted company "${deleted.name}"`,
      ipAddress: getClientIp(req),
    });

    return res.json({ deleted: true, id });
  } catch (error) {
    console.error('Failed to delete company:', error);
    return res.status(500).json({ error: 'Failed to delete company.' });
  }
});

app.get('/api/companies/:companyId/workspace', requireAuth, async (req: AuthRequest, res) => {
  try {
    const companyId = Number(req.params.companyId);
    if (!Number.isInteger(companyId)) return res.status(400).json({ error: 'Invalid company ID.' });

    const [company] = await db.select().from(companies).where(eq(companies.id, companyId)).limit(1);
    if (!company) return res.status(404).json({ error: 'Company not found.' });

    const [
      companyGroups,
      companyLedgers,
      companyVouchers,
      companyEntries,
      companyStockGroups,
      companyUnits,
      companyGodowns,
      companyStockItems,
      companyStockBatches,
      companyStockMovements,
      companyGstSettings,
    ] = await Promise.all([
      db.select().from(groups).where(eq(groups.companyId, companyId)).orderBy(groups.name),
      db.select().from(ledgers).where(eq(ledgers.companyId, companyId)).orderBy(ledgers.name),
      db.select().from(vouchers).where(eq(vouchers.companyId, companyId)).orderBy(desc(vouchers.voucherDate), desc(vouchers.id)),
      db.select().from(voucherEntries).where(eq(voucherEntries.companyId, companyId)),
      db.select().from(stockGroups).where(eq(stockGroups.companyId, companyId)).orderBy(stockGroups.name),
      db.select().from(units).where(eq(units.companyId, companyId)).orderBy(units.symbol),
      db.select().from(godowns).where(eq(godowns.companyId, companyId)).orderBy(godowns.name),
      db.select().from(stockItems).where(eq(stockItems.companyId, companyId)).orderBy(stockItems.name),
      db.select().from(stockBatches).where(eq(stockBatches.companyId, companyId)).orderBy(stockBatches.expiryDate, stockBatches.batchNumber),
      db.select().from(stockMovements).where(eq(stockMovements.companyId, companyId)).orderBy(desc(stockMovements.id)),
      db.select().from(gstSettings).where(eq(gstSettings.companyId, companyId)).limit(1),
    ]);

    trackClientSession(req.authUser!, getClientIp(req), String(req.headers['x-client-host'] || 'Desktop Client'), company.name);

    return res.json({
      company,
      groups: companyGroups,
      ledgers: companyLedgers,
      vouchers: companyVouchers,
      voucherEntries: companyEntries,
      stockGroups: companyStockGroups,
      units: companyUnits,
      godowns: companyGodowns,
      stockItems: companyStockItems,
      stockBatches: companyStockBatches,
      stockMovements: companyStockMovements,
      gstSetting: companyGstSettings[0] ?? null,
    });
  } catch (error) {
    console.error('Failed to fetch company workspace:', error);
    return res.status(500).json({ error: 'Failed to load company workspace.' });
  }
});

// ---------------------------------------------------------------------------
// 4. Accounting Groups & Ledgers
// ---------------------------------------------------------------------------
app.post('/api/companies/:companyId/groups', requireAuth, requireRole(['Admin', 'Accountant']), async (req: AuthRequest, res) => {
  try {
    const companyId = Number(req.params.companyId);
    const name = String(req.body?.name || '').trim();
    const nature = String(req.body?.nature || 'Assets');
    const parentGroup = String(req.body?.parentGroup || 'Primary').trim();

    if (!name) return res.status(400).json({ error: 'Group name is required.' });
    if (!['Assets', 'Liabilities', 'Income', 'Expenses'].includes(nature)) {
      return res.status(400).json({ error: 'Invalid account nature.' });
    }

    const [created] = await db
      .insert(groups)
      .values({ companyId, name, parentGroup, nature, isPrimary: false })
      .returning();

    await recordAudit({
      companyId,
      userId: req.authUser!.id,
      username: req.authUser!.username,
      role: req.authUser!.role,
      action: 'GROUP_CREATED',
      entityType: 'Group',
      entityId: created.id,
      details: `Created accounting group "${created.name}" (${created.nature})`,
      ipAddress: getClientIp(req),
    });

    return res.status(201).json(created);
  } catch (error) {
    console.error('Failed to create group:', error);
    return res.status(500).json({ error: 'Failed to create group.' });
  }
});

app.post('/api/companies/:companyId/ledgers', requireAuth, requireRole(['Admin', 'Accountant']), async (req: AuthRequest, res) => {
  try {
    const companyId = Number(req.params.companyId);
    const groupId = Number(req.body?.groupId);
    const name = String(req.body?.name || '').trim();

    if (!name || !Number.isInteger(groupId)) {
      return res.status(400).json({ error: 'Ledger name and valid group are required.' });
    }

    const [created] = await db
      .insert(ledgers)
      .values({
        companyId,
        groupId,
        name,
        code: String(req.body?.code || '').trim().toUpperCase(),
        openingBalance: roundCurrency(Number(req.body?.openingBalance || 0)),
        openingType: req.body?.openingType === 'Cr' ? 'Cr' : 'Dr',
        gstin: String(req.body?.gstin || '').trim().toUpperCase(),
        state: String(req.body?.state || 'Maharashtra').trim(),
        taxType: ['None', 'CGST', 'SGST', 'IGST'].includes(req.body?.taxType) ? req.body.taxType : 'None',
        taxRate: Number(req.body?.taxRate || 0),
        bankAccountNo: String(req.body?.bankAccountNo || '').trim(),
        ifscCode: String(req.body?.ifscCode || '').trim().toUpperCase(),
        creditLimit: roundCurrency(Number(req.body?.creditLimit || 0)),
      })
      .returning();

    await recordAudit({
      companyId,
      userId: req.authUser!.id,
      username: req.authUser!.username,
      role: req.authUser!.role,
      action: 'LEDGER_CREATED',
      entityType: 'Ledger',
      entityId: created.id,
      details: `Created ledger "${created.name}" (Opening: ${created.openingBalance} ${created.openingType})`,
      ipAddress: getClientIp(req),
    });

    return res.status(201).json(created);
  } catch (error) {
    console.error('Failed to create ledger:', error);
    return res.status(500).json({ error: 'Failed to create ledger.' });
  }
});

app.delete('/api/companies/:companyId/ledgers/:id', requireAuth, requireRole(['Admin', 'Accountant']), async (req: AuthRequest, res) => {
  try {
    const companyId = Number(req.params.companyId);
    const id = Number(req.params.id);
    const [deleted] = await db
      .delete(ledgers)
      .where(and(eq(ledgers.id, id), eq(ledgers.companyId, companyId)))
      .returning();
    if (!deleted) return res.status(404).json({ error: 'Ledger not found.' });

    await recordAudit({
      companyId,
      userId: req.authUser!.id,
      username: req.authUser!.username,
      role: req.authUser!.role,
      action: 'LEDGER_DELETED',
      entityType: 'Ledger',
      entityId: id,
      details: `Deleted ledger "${deleted.name}"`,
      ipAddress: getClientIp(req),
    });

    return res.json({ deleted: true });
  } catch (error) {
    console.error('Failed to delete ledger:', error);
    return res.status(400).json({ error: 'Cannot delete a ledger referenced by existing vouchers.' });
  }
});

// ---------------------------------------------------------------------------
// 5. Vouchers (Double-Entry Validation + Auto Numbering + Stock Updates)
// ---------------------------------------------------------------------------
const VALID_VOUCHER_TYPES: VoucherType[] = [
  'Contra',
  'Payment',
  'Receipt',
  'Journal',
  'Sales',
  'Purchase',
  'Debit Note',
  'Credit Note',
];

app.post('/api/companies/:companyId/vouchers', requireAuth, async (req: AuthRequest, res) => {
  try {
    const companyId = Number(req.params.companyId);
    const voucherType = req.body?.voucherType as VoucherType;
    if (!VALID_VOUCHER_TYPES.includes(voucherType)) {
      return res.status(400).json({ error: 'Invalid voucher type.' });
    }

    const voucherDate = String(req.body?.voucherDate || new Date().toISOString().slice(0, 10));
    const financialYear = String(req.body?.financialYear || '2026-27');
    const rawEntries = Array.isArray(req.body?.entries) ? req.body.entries : [];

    interface NormalizedVoucherLine {
      ledgerId: number;
      entryType: DrCr;
      amount: number;
      stockItemId: number | null;
      godownId: number | null;
      batchNumber: string;
      manufacturingDate: string;
      expiryDate: string;
      quantity: number;
      rate: number;
      gstRate: number;
    }

    const normalizedEntries: NormalizedVoucherLine[] = rawEntries.map((e: Record<string, unknown>) => ({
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

    for (const line of normalizedEntries) {
      if (line.manufacturingDate || line.expiryDate) {
        const dateCheck = validateBatchDates(line.manufacturingDate, line.expiryDate);
        if (!dateCheck.valid) {
          return res.status(400).json({ error: dateCheck.error });
        }
      }
    }

    const validation = validateVoucherBalance(normalizedEntries);
    if (!validation.valid) {
      return res.status(400).json({ error: validation.error });
    }

    let voucherNumber = String(req.body?.voucherNumber || '').trim();
    if (!voucherNumber) {
      const existingNums = await db
        .select({ voucherNumber: vouchers.voucherNumber })
        .from(vouchers)
        .where(and(eq(vouchers.companyId, companyId), eq(vouchers.voucherType, voucherType)));
      voucherNumber = generateNextVoucherNumber(
        voucherType,
        financialYear,
        existingNums.map((r) => r.voucherNumber)
      );
    }

    const createdResult = await db.transaction(async (tx) => {
      const [createdVoucher] = await tx
        .insert(vouchers)
        .values({
          companyId,
          voucherType,
          voucherNumber,
          voucherDate,
          financialYear,
          partyLedgerId: req.body?.partyLedgerId ? Number(req.body.partyLedgerId) : null,
          referenceNo: String(req.body?.referenceNo || '').trim(),
          narration: String(req.body?.narration || '').trim(),
          totalAmount: validation.totalDr,
          taxableAmount: roundCurrency(Number(req.body?.taxableAmount || 0)),
          cgstAmount: roundCurrency(Number(req.body?.cgstAmount || 0)),
          sgstAmount: roundCurrency(Number(req.body?.sgstAmount || 0)),
          igstAmount: roundCurrency(Number(req.body?.igstAmount || 0)),
          gstType: ['None', 'Intra-State', 'Inter-State'].includes(req.body?.gstType) ? req.body.gstType : 'None',
          status: 'Posted',
          createdBy: req.authUser!.id,
        })
        .returning();

      const createdLines = await tx
        .insert(voucherEntries)
        .values(
          normalizedEntries.map((line) => ({
            voucherId: createdVoucher.id,
            companyId,
            ledgerId: line.ledgerId,
            entryType: line.entryType,
            amount: line.amount,
            stockItemId: line.stockItemId,
            godownId: line.godownId,
            batchNumber: line.batchNumber,
            manufacturingDate: line.manufacturingDate,
            expiryDate: line.expiryDate,
            quantity: line.quantity,
            rate: line.rate,
            gstRate: line.gstRate,
          }))
        )
        .returning();

      // Update inventory stock quantities & per-batch lots on inventory-linked lines
      for (const line of normalizedEntries) {
        if (line.stockItemId && line.quantity > 0) {
          const [item] = await tx
            .select()
            .from(stockItems)
            .where(and(eq(stockItems.id, line.stockItemId), eq(stockItems.companyId, companyId)))
            .limit(1);
          if (item) {
            const delta =
              voucherType === 'Sales' || voucherType === 'Debit Note'
                ? -line.quantity
                : voucherType === 'Purchase' || voucherType === 'Credit Note'
                  ? line.quantity
                  : 0;
            if (delta !== 0) {
              await tx
                .update(stockItems)
                .set({ currentQty: Math.max(0, roundCurrency(item.currentQty + delta)) })
                .where(eq(stockItems.id, item.id));

              const batchCode = line.batchNumber || item.batchNumber;
              if (batchCode) {
                const [existingBatch] = await tx
                  .select()
                  .from(stockBatches)
                  .where(
                    and(
                      eq(stockBatches.companyId, companyId),
                      eq(stockBatches.stockItemId, item.id),
                      eq(stockBatches.batchNumber, batchCode)
                    )
                  )
                  .limit(1);

                if (existingBatch) {
                  await tx
                    .update(stockBatches)
                    .set({
                      currentQty: Math.max(0, roundCurrency(existingBatch.currentQty + delta)),
                      manufacturingDate: line.manufacturingDate || existingBatch.manufacturingDate,
                      expiryDate: line.expiryDate || existingBatch.expiryDate,
                      godownId: line.godownId ?? existingBatch.godownId,
                      costRate:
                        delta > 0 && line.rate > 0 ? roundCurrency(line.rate) : existingBatch.costRate,
                    })
                    .where(eq(stockBatches.id, existingBatch.id));
                } else if (delta > 0) {
                  await tx.insert(stockBatches).values({
                    companyId,
                    stockItemId: item.id,
                    godownId: line.godownId ?? item.godownId,
                    batchNumber: batchCode,
                    manufacturingDate: line.manufacturingDate || item.manufacturingDate || '',
                    expiryDate: line.expiryDate || item.expiryDate || '',
                    openingQty: roundCurrency(delta),
                    currentQty: roundCurrency(delta),
                    costRate: roundCurrency(line.rate > 0 ? line.rate : item.openingRate),
                  });
                }
              }
            }
          }
        }
      }

      return { voucher: createdVoucher, entries: createdLines };
    });

    await recordAudit({
      companyId,
      userId: req.authUser!.id,
      username: req.authUser!.username,
      role: req.authUser!.role,
      action: 'VOUCHER_POSTED',
      entityType: 'Voucher',
      entityId: createdResult.voucher.voucherNumber,
      details: `Posted ${voucherType} voucher ${createdResult.voucher.voucherNumber} for ${validation.totalDr}`,
      ipAddress: getClientIp(req),
    });

    return res.status(201).json(createdResult);
  } catch (error) {
    console.error('Failed to post voucher:', error);
    return res.status(500).json({ error: 'Failed to save voucher.' });
  }
});

app.delete('/api/companies/:companyId/vouchers/:id', requireAuth, requireRole(['Admin', 'Accountant']), async (req: AuthRequest, res) => {
  try {
    const companyId = Number(req.params.companyId);
    const id = Number(req.params.id);
    const [updated] = await db
      .update(vouchers)
      .set({ status: 'Cancelled' })
      .where(and(eq(vouchers.id, id), eq(vouchers.companyId, companyId)))
      .returning();
    if (!updated) return res.status(404).json({ error: 'Voucher not found.' });

    await recordAudit({
      companyId,
      userId: req.authUser!.id,
      username: req.authUser!.username,
      role: req.authUser!.role,
      action: 'VOUCHER_CANCELLED',
      entityType: 'Voucher',
      entityId: updated.voucherNumber,
      details: `Cancelled ${updated.voucherType} voucher ${updated.voucherNumber}`,
      ipAddress: getClientIp(req),
    });

    return res.json(updated);
  } catch (error) {
    console.error('Failed to cancel voucher:', error);
    return res.status(500).json({ error: 'Failed to cancel voucher.' });
  }
});

// ---------------------------------------------------------------------------
// 6. Inventory Module (Groups, Units, Godowns, Stock Items, Movements)
// ---------------------------------------------------------------------------
app.post('/api/companies/:companyId/stock-groups', requireAuth, requireRole(['Admin', 'Accountant']), async (req: AuthRequest, res) => {
  try {
    const companyId = Number(req.params.companyId);
    const name = String(req.body?.name || '').trim();
    if (!name) return res.status(400).json({ error: 'Stock group name is required.' });

    const [created] = await db
      .insert(stockGroups)
      .values({
        companyId,
        name,
        parentName: String(req.body?.parentName || 'Primary').trim(),
        category: String(req.body?.category || 'General').trim(),
      })
      .returning();
    return res.status(201).json(created);
  } catch (error) {
    console.error('Failed to create stock group:', error);
    return res.status(500).json({ error: 'Failed to create stock group.' });
  }
});

app.post('/api/companies/:companyId/units', requireAuth, requireRole(['Admin', 'Accountant']), async (req: AuthRequest, res) => {
  try {
    const companyId = Number(req.params.companyId);
    const symbol = String(req.body?.symbol || '').trim();
    const formalName = String(req.body?.formalName || symbol).trim();
    if (!symbol) return res.status(400).json({ error: 'Unit symbol is required.' });

    const [created] = await db
      .insert(units)
      .values({
        companyId,
        symbol,
        formalName,
        decimalPlaces: Math.min(4, Math.max(0, Number(req.body?.decimalPlaces ?? 2))),
      })
      .returning();
    return res.status(201).json(created);
  } catch (error) {
    console.error('Failed to create unit:', error);
    return res.status(500).json({ error: 'Failed to create unit.' });
  }
});

app.post('/api/companies/:companyId/godowns', requireAuth, requireRole(['Admin', 'Accountant']), async (req: AuthRequest, res) => {
  try {
    const companyId = Number(req.params.companyId);
    const name = String(req.body?.name || '').trim();
    if (!name) return res.status(400).json({ error: 'Godown name is required.' });

    const [created] = await db
      .insert(godowns)
      .values({
        companyId,
        name,
        location: String(req.body?.location || '').trim(),
        address: String(req.body?.address || '').trim(),
        isPrimary: Boolean(req.body?.isPrimary),
      })
      .returning();
    return res.status(201).json(created);
  } catch (error) {
    console.error('Failed to create godown:', error);
    return res.status(500).json({ error: 'Failed to create godown.' });
  }
});

app.post('/api/companies/:companyId/stock-items', requireAuth, requireRole(['Admin', 'Accountant']), async (req: AuthRequest, res) => {
  try {
    const companyId = Number(req.params.companyId);
    const name = String(req.body?.name || '').trim();
    const stockGroupId = Number(req.body?.stockGroupId);
    const unitId = Number(req.body?.unitId);
    if (!name || !Number.isInteger(stockGroupId) || !Number.isInteger(unitId)) {
      return res.status(400).json({ error: 'Stock item name, stock group, and unit are required.' });
    }

    const manufacturingDate = String(req.body?.manufacturingDate || '').trim();
    const expiryDate = String(req.body?.expiryDate || '').trim();
    const dateCheck = validateBatchDates(manufacturingDate, expiryDate);
    if (!dateCheck.valid) {
      return res.status(400).json({ error: dateCheck.error });
    }

    const openingQty = roundCurrency(Number(req.body?.openingQty || 0));
    const openingRate = roundCurrency(Number(req.body?.openingRate || 0));
    const batchNumber = String(req.body?.batchNumber || 'BATCH-001').trim();
    const godownId = req.body?.godownId ? Number(req.body.godownId) : null;

    const [created] = await db
      .insert(stockItems)
      .values({
        companyId,
        stockGroupId,
        unitId,
        godownId,
        name,
        sku: String(req.body?.sku || '').trim().toUpperCase(),
        category: String(req.body?.category || 'Standard').trim(),
        hsnCode: String(req.body?.hsnCode || '').trim(),
        gstRate: Number(req.body?.gstRate ?? 18),
        openingQty,
        currentQty: openingQty,
        openingRate,
        standardSellingRate: roundCurrency(Number(req.body?.standardSellingRate || 0)),
        batchNumber,
        manufacturingDate,
        expiryDate,
        trackBatches: req.body?.trackBatches !== false,
        reorderLevel: roundCurrency(Number(req.body?.reorderLevel ?? 5)),
      })
      .returning();

    if (batchNumber) {
      await db.insert(stockBatches).values({
        companyId,
        stockItemId: created.id,
        godownId,
        batchNumber,
        manufacturingDate,
        expiryDate,
        openingQty,
        currentQty: openingQty,
        costRate: openingRate,
      });
    }

    await recordAudit({
      companyId,
      userId: req.authUser!.id,
      username: req.authUser!.username,
      role: req.authUser!.role,
      action: 'STOCK_ITEM_CREATED',
      entityType: 'StockItem',
      entityId: created.id,
      details: `Created stock item "${created.name}" (Qty: ${created.openingQty}, Batch: ${batchNumber}, HSN: ${created.hsnCode})`,
      ipAddress: getClientIp(req),
    });

    return res.status(201).json(created);
  } catch (error) {
    console.error('Failed to create stock item:', error);
    return res.status(500).json({ error: 'Failed to create stock item.' });
  }
});

app.post('/api/companies/:companyId/stock-batches', requireAuth, requireRole(['Admin', 'Accountant']), async (req: AuthRequest, res) => {
  try {
    const companyId = Number(req.params.companyId);
    const stockItemId = Number(req.body?.stockItemId);
    const batchNumber = String(req.body?.batchNumber || '').trim();
    const manufacturingDate = String(req.body?.manufacturingDate || '').trim();
    const expiryDate = String(req.body?.expiryDate || '').trim();
    const openingQty = roundCurrency(Number(req.body?.openingQty ?? req.body?.quantity ?? 0));

    if (!Number.isInteger(stockItemId) || !batchNumber) {
      return res.status(400).json({ error: 'Stock item and batch number are required.' });
    }
    if (openingQty < 0) {
      return res.status(400).json({ error: 'Batch quantity cannot be negative.' });
    }
    const dateCheck = validateBatchDates(manufacturingDate, expiryDate);
    if (!dateCheck.valid) {
      return res.status(400).json({ error: dateCheck.error });
    }

    const [item] = await db
      .select()
      .from(stockItems)
      .where(and(eq(stockItems.id, stockItemId), eq(stockItems.companyId, companyId)))
      .limit(1);
    if (!item) return res.status(404).json({ error: 'Stock item not found.' });

    const godownId = req.body?.godownId ? Number(req.body.godownId) : item.godownId;
    const costRate = roundCurrency(Number(req.body?.costRate || item.openingRate));

    const [created] = await db.transaction(async (tx) => {
      const [batch] = await tx
        .insert(stockBatches)
        .values({
          companyId,
          stockItemId,
          godownId,
          batchNumber,
          manufacturingDate,
          expiryDate,
          openingQty,
          currentQty: openingQty,
          costRate,
        })
        .returning();

      if (openingQty > 0) {
        await tx
          .update(stockItems)
          .set({ currentQty: roundCurrency(item.currentQty + openingQty) })
          .where(eq(stockItems.id, item.id));
      }
      return [batch];
    });

    await recordAudit({
      companyId,
      userId: req.authUser!.id,
      username: req.authUser!.username,
      role: req.authUser!.role,
      action: 'STOCK_BATCH_CREATED',
      entityType: 'StockBatch',
      entityId: created.batchNumber,
      details: `Added batch ${created.batchNumber} (${openingQty} units, Mfg ${manufacturingDate || 'N/A'}, Exp ${expiryDate || 'None'}) for "${item.name}"`,
      ipAddress: getClientIp(req),
    });

    return res.status(201).json(created);
  } catch (error) {
    console.error('Failed to create stock batch:', error);
    return res.status(500).json({ error: 'Failed to create stock batch.' });
  }
});

app.put('/api/companies/:companyId/stock-batches/:batchId', requireAuth, requireRole(['Admin', 'Accountant']), async (req: AuthRequest, res) => {
  try {
    const companyId = Number(req.params.companyId);
    const batchId = Number(req.params.batchId);
    const [existing] = await db
      .select()
      .from(stockBatches)
      .where(and(eq(stockBatches.id, batchId), eq(stockBatches.companyId, companyId)))
      .limit(1);
    if (!existing) return res.status(404).json({ error: 'Stock batch not found.' });

    const batchNumber = String(req.body?.batchNumber ?? existing.batchNumber).trim();
    const manufacturingDate = String(req.body?.manufacturingDate ?? existing.manufacturingDate).trim();
    const expiryDate = String(req.body?.expiryDate ?? existing.expiryDate).trim();
    const godownId = req.body?.godownId !== undefined ? (req.body.godownId ? Number(req.body.godownId) : null) : existing.godownId;
    const costRate = req.body?.costRate !== undefined ? roundCurrency(Number(req.body.costRate)) : existing.costRate;

    if (!batchNumber) {
      return res.status(400).json({ error: 'Batch number is required.' });
    }
    const dateCheck = validateBatchDates(manufacturingDate, expiryDate);
    if (!dateCheck.valid) {
      return res.status(400).json({ error: dateCheck.error });
    }

    const [updated] = await db
      .update(stockBatches)
      .set({
        batchNumber,
        manufacturingDate,
        expiryDate,
        godownId,
        costRate,
      })
      .where(eq(stockBatches.id, batchId))
      .returning();

    await recordAudit({
      companyId,
      userId: req.authUser!.id,
      username: req.authUser!.username,
      role: req.authUser!.role,
      action: 'STOCK_BATCH_UPDATED',
      entityType: 'StockBatch',
      entityId: updated.batchNumber,
      details: `Updated batch ${updated.batchNumber} dates (Mfg ${manufacturingDate || 'N/A'}, Exp ${expiryDate || 'None'})`,
      ipAddress: getClientIp(req),
    });

    return res.json(updated);
  } catch (error) {
    console.error('Failed to update stock batch:', error);
    return res.status(500).json({ error: 'Failed to update stock batch.' });
  }
});

app.post('/api/companies/:companyId/stock-movements', requireAuth, async (req: AuthRequest, res) => {
  try {
    const companyId = Number(req.params.companyId);
    const stockItemId = Number(req.body?.stockItemId);
    const movementType = String(req.body?.movementType || 'Transfer');
    const quantity = roundCurrency(Number(req.body?.quantity || 0));

    if (!['Transfer', 'Adjustment-In', 'Adjustment-Out'].includes(movementType)) {
      return res.status(400).json({ error: 'Invalid stock movement type.' });
    }
    if (!Number.isInteger(stockItemId) || quantity <= 0) {
      return res.status(400).json({ error: 'Valid stock item and positive quantity are required.' });
    }

    const [item] = await db
      .select()
      .from(stockItems)
      .where(and(eq(stockItems.id, stockItemId), eq(stockItems.companyId, companyId)))
      .limit(1);
    if (!item) return res.status(404).json({ error: 'Stock item not found.' });

    const batchNumber = String(req.body?.batchNumber || item.batchNumber).trim();
    const manufacturingDate = String(req.body?.manufacturingDate || item.manufacturingDate || '').trim();
    const expiryDate = String(req.body?.expiryDate || item.expiryDate || '').trim();

    const [movement] = await db
      .insert(stockMovements)
      .values({
        companyId,
        movementType,
        stockItemId,
        fromGodownId: req.body?.fromGodownId ? Number(req.body.fromGodownId) : item.godownId,
        toGodownId: req.body?.toGodownId ? Number(req.body.toGodownId) : item.godownId,
        batchNumber,
        manufacturingDate,
        expiryDate,
        quantity,
        rate: roundCurrency(Number(req.body?.rate || item.openingRate)),
        movementDate: String(req.body?.movementDate || new Date().toISOString().slice(0, 10)),
        referenceNo: String(req.body?.referenceNo || `MOV-${Date.now().toString().slice(-5)}`),
        notes: String(req.body?.notes || '').trim(),
        createdBy: req.authUser!.id,
      })
      .returning();

    let nextQty = item.currentQty;
    let nextGodownId = item.godownId;
    if (movementType === 'Adjustment-In') nextQty = roundCurrency(item.currentQty + quantity);
    if (movementType === 'Adjustment-Out') nextQty = Math.max(0, roundCurrency(item.currentQty - quantity));
    if (movementType === 'Transfer' && req.body?.toGodownId) nextGodownId = Number(req.body.toGodownId);

    await db
      .update(stockItems)
      .set({ currentQty: nextQty, godownId: nextGodownId })
      .where(eq(stockItems.id, item.id));

    if (batchNumber) {
      const [batch] = await db
        .select()
        .from(stockBatches)
        .where(
          and(
            eq(stockBatches.companyId, companyId),
            eq(stockBatches.stockItemId, item.id),
            eq(stockBatches.batchNumber, batchNumber)
          )
        )
        .limit(1);
      if (batch) {
        await db
          .update(stockBatches)
          .set({
            currentQty:
              movementType === 'Adjustment-In'
                ? roundCurrency(batch.currentQty + quantity)
                : movementType === 'Adjustment-Out'
                  ? Math.max(0, roundCurrency(batch.currentQty - quantity))
                  : batch.currentQty,
            godownId: movementType === 'Transfer' && req.body?.toGodownId ? Number(req.body.toGodownId) : batch.godownId,
          })
          .where(eq(stockBatches.id, batch.id));
      }
    }

    await recordAudit({
      companyId,
      userId: req.authUser!.id,
      username: req.authUser!.username,
      role: req.authUser!.role,
      action: 'STOCK_MOVEMENT',
      entityType: 'StockMovement',
      entityId: movement.referenceNo,
      details: `${movementType} of ${quantity} units for "${item.name}" (Batch ${batchNumber || 'N/A'})`,
      ipAddress: getClientIp(req),
    });

    return res.status(201).json(movement);
  } catch (error) {
    console.error('Failed to save stock movement:', error);
    return res.status(500).json({ error: 'Failed to record stock movement.' });
  }
});

// ---------------------------------------------------------------------------
// 7. GST Settings & CSV/Excel Bulk Import
// ---------------------------------------------------------------------------
app.put('/api/companies/:companyId/gst-settings', requireAuth, requireRole(['Admin', 'Accountant']), async (req: AuthRequest, res) => {
  try {
    const companyId = Number(req.params.companyId);
    const gstin = String(req.body?.gstin || '').trim().toUpperCase();
    const stateName = String(req.body?.stateName || 'Maharashtra').trim();
    const stateCode = String(req.body?.stateCode || '27').trim();
    const registrationType = String(req.body?.registrationType || 'Regular');
    const filingPeriodicity = String(req.body?.filingPeriodicity || 'Monthly');
    const eWayBillEnabled = Boolean(req.body?.eWayBillEnabled);
    const eInvoicingEnabled = Boolean(req.body?.eInvoicingEnabled);
    const defaultTaxRate = Number(req.body?.defaultTaxRate ?? 18);

    const [saved] = await db
      .insert(gstSettings)
      .values({
        companyId,
        gstin,
        stateName,
        stateCode,
        registrationType,
        filingPeriodicity,
        eWayBillEnabled,
        eInvoicingEnabled,
        defaultTaxRate,
        updatedAt: new Date(),
      })
      .onConflictDoUpdate({
        target: gstSettings.companyId,
        set: {
          gstin,
          stateName,
          stateCode,
          registrationType,
          filingPeriodicity,
          eWayBillEnabled,
          eInvoicingEnabled,
          defaultTaxRate,
          updatedAt: new Date(),
        },
      })
      .returning();

    await db
      .update(companies)
      .set({ gstin, state: stateName, stateCode, gstRegistrationType: registrationType })
      .where(eq(companies.id, companyId));

    await recordAudit({
      companyId,
      userId: req.authUser!.id,
      username: req.authUser!.username,
      role: req.authUser!.role,
      action: 'GST_SETTINGS_UPDATED',
      entityType: 'GSTSettings',
      entityId: companyId,
      details: `Updated GSTIN (${gstin || 'N/A'}), ${registrationType}, ${filingPeriodicity} filing`,
      ipAddress: getClientIp(req),
    });

    return res.json(saved);
  } catch (error) {
    console.error('Failed to save GST settings:', error);
    return res.status(500).json({ error: 'Failed to save GST settings.' });
  }
});

app.post('/api/companies/:companyId/import/ledgers', requireAuth, requireRole(['Admin', 'Accountant']), async (req: AuthRequest, res) => {
  try {
    const companyId = Number(req.params.companyId);
    const rows = Array.isArray(req.body?.rows) ? req.body.rows : [];
    if (rows.length === 0) return res.status(400).json({ error: 'No rows provided for import.' });

    const companyGroups = await db.select().from(groups).where(eq(groups.companyId, companyId));
    const fallbackGroup = companyGroups[0];
    if (!fallbackGroup) return res.status(400).json({ error: 'Company has no accounting groups.' });

    let importedCount = 0;
    for (const row of rows.slice(0, 100)) {
      const name = String(row.name || '').trim();
      if (!name) continue;
      const groupMatch = companyGroups.find(
        (g) => g.name.toLowerCase() === String(row.group || '').trim().toLowerCase()
      );
      await db.insert(ledgers).values({
        companyId,
        groupId: groupMatch?.id ?? fallbackGroup.id,
        name,
        code: String(row.code || '').trim().toUpperCase(),
        openingBalance: roundCurrency(Number(row.openingbalance || row.opening_balance || 0)),
        openingType: String(row.type || row.opening_type || 'Dr').toLowerCase() === 'cr' ? 'Cr' : 'Dr',
        gstin: String(row.gstin || '').trim().toUpperCase(),
        state: String(row.state || 'Maharashtra').trim(),
      });
      importedCount += 1;
    }

    await recordAudit({
      companyId,
      userId: req.authUser!.id,
      username: req.authUser!.username,
      role: req.authUser!.role,
      action: 'EXCEL_IMPORT_LEDGERS',
      entityType: 'Ledger',
      entityId: String(importedCount),
      details: `Imported ${importedCount} ledgers from spreadsheet file`,
      ipAddress: getClientIp(req),
    });

    return res.status(201).json({ importedCount });
  } catch (error) {
    console.error('Failed to import ledgers:', error);
    return res.status(500).json({ error: 'Failed to import ledger rows.' });
  }
});

// ---------------------------------------------------------------------------
// 8. Server Control Center, User Management (Max 5 Users), Backup & Audit Logs
// ---------------------------------------------------------------------------
app.get('/api/server/status', requireAuth, async (_req, res) => {
  try {
    await ensureDemoServerConfig();
    const [cfg] = await db.select().from(serverConfig).limit(1);
    const [userTotal] = await db.select({ total: count() }).from(users);
    const [companyTotal] = await db.select({ total: count() }).from(companies);
    const [voucherTotal] = await db.select({ total: count() }).from(vouchers);

    return res.json({
      config: cfg,
      detectedLanIp: getLocalLanIp(),
      uptimeSeconds: Math.floor(process.uptime()),
      memoryMb: Math.round(process.memoryUsage().rss / (1024 * 1024)),
      licenseUsage: {
        usersUsed: userTotal?.total ?? 0,
        maxUsers: DEMO_MAX_USERS,
        companiesUsed: companyTotal?.total ?? 0,
        maxCompanies: DEMO_MAX_COMPANIES,
        totalVouchers: voucherTotal?.total ?? 0,
      },
      connectedClients: listConnectedClients(),
    });
  } catch (error) {
    console.error('Failed to load server status:', error);
    return res.status(500).json({ error: 'Failed to fetch server telemetry.' });
  }
});

app.put('/api/server/config', requireAuth, requireRole(['Admin']), async (req: AuthRequest, res) => {
  try {
    await ensureDemoServerConfig();
    const [existing] = await db.select().from(serverConfig).limit(1);
    const port = Math.min(65535, Math.max(1024, Number(req.body?.port || 3000)));
    const [updated] = await db
      .update(serverConfig)
      .set({
        serverName: String(req.body?.serverName || existing.serverName).trim(),
        lanIp: String(req.body?.lanIp || existing.lanIp).trim(),
        port,
        autoBackupEnabled: Boolean(req.body?.autoBackupEnabled),
        backupSchedule: String(req.body?.backupSchedule || existing.backupSchedule).trim(),
        updatedAt: new Date(),
      })
      .where(eq(serverConfig.id, existing.id))
      .returning();

    await recordAudit({
      userId: req.authUser!.id,
      username: req.authUser!.username,
      role: req.authUser!.role,
      action: 'SERVER_CONFIG_UPDATED',
      entityType: 'ServerConfig',
      entityId: updated.id,
      details: `Updated LAN server bind ${updated.lanIp}:${updated.port}, auto-backup ${updated.autoBackupEnabled ? 'ON' : 'OFF'}`,
      ipAddress: getClientIp(req),
    });

    return res.json(updated);
  } catch (error) {
    console.error('Failed to update server config:', error);
    return res.status(500).json({ error: 'Failed to update server configuration.' });
  }
});

app.get('/api/server/backup', requireAuth, requireRole(['Admin']), async (req: AuthRequest, res) => {
  try {
    const [allCompanies, allGroups, allLedgers, allVouchers, allEntries, allStockGroups, allUnits, allGodowns, allStockItems, allGst] =
      await Promise.all([
        db.select().from(companies),
        db.select().from(groups),
        db.select().from(ledgers),
        db.select().from(vouchers),
        db.select().from(voucherEntries),
        db.select().from(stockGroups),
        db.select().from(units),
        db.select().from(godowns),
        db.select().from(stockItems),
        db.select().from(gstSettings),
      ]);

    const [cfg] = await db.select().from(serverConfig).limit(1);
    if (cfg) {
      await db.update(serverConfig).set({ lastBackupAt: new Date() }).where(eq(serverConfig.id, cfg.id));
    }

    await recordAudit({
      userId: req.authUser!.id,
      username: req.authUser!.username,
      role: req.authUser!.role,
      action: 'DATABASE_BACKUP',
      entityType: 'Backup',
      entityId: new Date().toISOString(),
      details: `Exported complete PostgreSQL snapshot (${allCompanies.length} companies, ${allVouchers.length} vouchers)`,
      ipAddress: getClientIp(req),
    });

    return res.json({
      backupVersion: '1.0',
      generatedAt: new Date().toISOString(),
      service: 'Demo Accounts Prime',
      data: {
        companies: allCompanies,
        groups: allGroups,
        ledgers: allLedgers,
        vouchers: allVouchers,
        voucherEntries: allEntries,
        stockGroups: allStockGroups,
        units: allUnits,
        godowns: allGodowns,
        stockItems: allStockItems,
        gstSettings: allGst,
      },
    });
  } catch (error) {
    console.error('Database backup failed:', error);
    return res.status(500).json({ error: 'Failed to create database backup.' });
  }
});

app.get('/api/users', requireAuth, requireRole(['Admin', 'Accountant']), async (_req, res) => {
  try {
    const rows = await db
      .select({
        id: users.id,
        uid: users.uid,
        username: users.username,
        email: users.email,
        fullName: users.fullName,
        role: users.role,
        isActive: users.isActive,
        lastLoginAt: users.lastLoginAt,
        createdAt: users.createdAt,
      })
      .from(users)
      .orderBy(users.id);
    return res.json(rows);
  } catch (error) {
    console.error('Failed to list users:', error);
    return res.status(500).json({ error: 'Failed to load user directory.' });
  }
});

app.post('/api/users', requireAuth, requireRole(['Admin']), async (req: AuthRequest, res) => {
  try {
    const [existing] = await db.select({ total: count() }).from(users);
    if ((existing?.total ?? 0) >= DEMO_MAX_USERS) {
      return res.status(400).json({
        error: `Demo License limit reached: maximum ${DEMO_MAX_USERS} users are permitted.`,
      });
    }

    const username = String(req.body?.username || '').trim().toLowerCase();
    const password = String(req.body?.password || '');
    const fullName = String(req.body?.fullName || '').trim();
    const email = String(req.body?.email || `${username}@accounts.local`).trim();
    const role = (['Admin', 'Accountant', 'Data Entry'].includes(req.body?.role)
      ? req.body.role
      : 'Data Entry') as UserRole;

    if (!/^[a-z0-9._-]{3,32}$/.test(username)) {
      return res.status(400).json({ error: 'Username must be 3–32 lowercase characters.' });
    }
    if (password.length < 8) {
      return res.status(400).json({ error: 'Password must be at least 8 characters.' });
    }
    if (!fullName) {
      return res.status(400).json({ error: 'Full name is required.' });
    }

    const [created] = await db
      .insert(users)
      .values({
        uid: `local:${username}`,
        username,
        email,
        fullName,
        passwordHash: hashPassword(password),
        role,
        isActive: true,
      })
      .returning({
        id: users.id,
        uid: users.uid,
        username: users.username,
        email: users.email,
        fullName: users.fullName,
        role: users.role,
        isActive: users.isActive,
        createdAt: users.createdAt,
      });

    await recordAudit({
      userId: req.authUser!.id,
      username: req.authUser!.username,
      role: req.authUser!.role,
      action: 'USER_CREATED',
      entityType: 'User',
      entityId: created.id,
      details: `Provisioned ${created.role} user "${created.username}"`,
      ipAddress: getClientIp(req),
    });

    return res.status(201).json(created);
  } catch (error) {
    console.error('Failed to create user:', error);
    return res.status(400).json({ error: 'Username already exists or invalid user data.' });
  }
});

app.put('/api/users/:id', requireAuth, requireRole(['Admin']), async (req: AuthRequest, res) => {
  try {
    const id = Number(req.params.id);
    const role = ['Admin', 'Accountant', 'Data Entry'].includes(req.body?.role) ? req.body.role : undefined;
    const isActive = typeof req.body?.isActive === 'boolean' ? req.body.isActive : undefined;

    if (id === req.authUser!.id && isActive === false) {
      return res.status(400).json({ error: 'You cannot deactivate your own active Admin account.' });
    }

    const updateFields: Partial<typeof users.$inferInsert> = {};
    if (role) updateFields.role = role;
    if (typeof isActive === 'boolean') updateFields.isActive = isActive;

    const [updated] = await db
      .update(users)
      .set(updateFields)
      .where(eq(users.id, id))
      .returning({
        id: users.id,
        uid: users.uid,
        username: users.username,
        email: users.email,
        fullName: users.fullName,
        role: users.role,
        isActive: users.isActive,
      });

    if (!updated) return res.status(404).json({ error: 'User not found.' });

    await recordAudit({
      userId: req.authUser!.id,
      username: req.authUser!.username,
      role: req.authUser!.role,
      action: 'USER_UPDATED',
      entityType: 'User',
      entityId: updated.id,
      details: `Updated user "${updated.username}" -> role: ${updated.role}, active: ${updated.isActive}`,
      ipAddress: getClientIp(req),
    });

    return res.json(updated);
  } catch (error) {
    console.error('Failed to update user:', error);
    return res.status(500).json({ error: 'Failed to update user.' });
  }
});

app.get('/api/audit-logs', requireAuth, requireRole(['Admin', 'Accountant']), async (_req, res) => {
  try {
    const rows = await db.select().from(auditLogs).orderBy(desc(auditLogs.createdAt)).limit(150);
    return res.json(rows);
  } catch (error) {
    console.error('Failed to fetch audit logs:', error);
    return res.status(500).json({ error: 'Failed to load audit trail.' });
  }
});

// ---------------------------------------------------------------------------
// 9. Start Express + Vite Dev/Production Server on Port 3000
// ---------------------------------------------------------------------------
async function startServer() {
  const PORT = Number(process.env.PORT || 3000);
  const isProd = process.env.NODE_ENV === 'production';

  if (!isProd) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Demo Accounts Prime Server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer();

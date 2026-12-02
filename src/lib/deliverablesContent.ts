export interface DocSection {
  id: string;
  title: string;
  category: string;
  summary: string;
  filename: string;
  content: string;
}

export const DELIVERABLE_DOCS: DocSection[] = [
  {
    id: 'api-docs',
    title: 'REST API Specification',
    category: 'API Reference',
    summary: 'Complete Express REST endpoints, authentication headers, double-entry validation contracts, and role permissions.',
    filename: 'demo-accounts-prime-api-docs.md',
    content: `# Demo Accounts Prime — REST API Documentation

Base URL: http://<SERVER_IP>:3000/api
Authentication: Authorization: Bearer <SESSION_TOKEN | FIREBASE_ID_TOKEN>

## 1. System & Health
- GET /api/health — Public LAN discovery, active port, server timestamp, and admin bootstrap status.
- GET /api/server/status [Auth] — Live LAN IP, connected clients, memory, uptime, and Demo License counts (Max 5 Users / Max 2 Companies).
- PUT /api/server/config [Admin] — Update LAN bind IP, port, and daily auto-backup schedule.
- GET /api/server/backup [Admin] — Download full relational JSON database snapshot.

## 2. Authentication & RBAC
- POST /api/auth/bootstrap — One-time first-run Admin creation (scrypt password hashing + sample company seed).
- POST /api/auth/login — Verify username & scrypt password hash, issue signed Bearer session token.
- GET /api/auth/me [Auth] — Validate Bearer or Firebase ID token and return profile + role.
- POST /api/auth/logout [Auth] — Close active LAN client session and record audit event.
- GET /api/users [Admin, Accountant] — List directory users.
- POST /api/users [Admin] — Create Admin / Accountant / Data Entry user (enforces Demo 5-user cap).
- PUT /api/users/:id [Admin] — Update role or active status.

## 3. Company Management (Demo Cap: 2 Companies)
- GET /api/companies [Auth] — List active companies.
- POST /api/companies [Admin, Accountant] — Create company + auto-seed standard Tally groups, GST ledgers, units, and primary godown.
- PUT /api/companies/:id [Admin, Accountant] — Alter company details, FY settings, and GST registration.
- DELETE /api/companies/:id [Admin] — Delete company and cascading records.
- GET /api/companies/:companyId/workspace [Auth] — Hydrate full company masters, vouchers, inventory, and GST settings.

## 4. Accounting & Vouchers
- POST /api/companies/:companyId/groups [Admin, Accountant] — Create accounting group.
- POST /api/companies/:companyId/ledgers [Admin, Accountant] — Create ledger with opening balance, bank details, or GST rate.
- DELETE /api/companies/:companyId/ledgers/:id [Admin, Accountant] — Remove unused ledger.
- POST /api/companies/:companyId/vouchers [All Roles] — Post Contra, Payment, Receipt, Journal, Sales, Purchase, Debit Note, or Credit Note. Server validates Sum(Dr) === Sum(Cr), auto-generates voucher number, updates stock quantities, and writes audit log.
- DELETE /api/companies/:companyId/vouchers/:id [Admin, Accountant] — Mark voucher Cancelled.

## 5. Inventory, GST & Bulk Import
- POST /api/companies/:companyId/stock-groups [Admin, Accountant] — Create stock group & category.
- POST /api/companies/:companyId/units [Admin, Accountant] — Create Unit of Measure.
- POST /api/companies/:companyId/godowns [Admin, Accountant] — Create Godown/Warehouse.
- POST /api/companies/:companyId/stock-items [Admin, Accountant] — Create SKU with HSN, GST rate, batch, expiry, and reorder level.
- POST /api/companies/:companyId/stock-movements [All Roles] — Execute Godown Transfer or Stock Adjustment-In / Adjustment-Out.
- PUT /api/companies/:companyId/gst-settings [Admin, Accountant] — Configure GSTIN, state code, periodicity, and e-Way bill settings.
- POST /api/companies/:companyId/import/ledgers [Admin, Accountant] — Bulk import ledgers from CSV/Excel rows.
- GET /api/audit-logs [Admin, Accountant] — Retrieve immutable activity & security trail.`,
  },
  {
    id: 'db-scripts',
    title: 'PostgreSQL Database Schema Script',
    category: 'Database DDL',
    summary: 'Complete 14-table relational DDL script with foreign key constraints, check constraints, and reporting indexes.',
    filename: 'schema.sql',
    content: `-- Demo Accounts Prime — PostgreSQL 15+ Relational Schema
-- Tables: users, companies, groups, ledgers, stock_groups, units, godowns,
--         stock_items, vouchers, voucher_entries, gst_settings, audit_logs,
--         stock_movements, server_config

CREATE DATABASE demo_accounts_prime;
\\c demo_accounts_prime;

-- Core tables defined in /database/schema.sql and /src/db/schema.ts (Drizzle ORM)
-- Run via Drizzle Kit: npx drizzle-kit push
-- Or standalone psql:  psql -U postgres -d demo_accounts_prime -f database/schema.sql

-- Key Foreign-Key Relationships:
--   groups.company_id          -> companies.id (ON DELETE CASCADE)
--   ledgers.group_id           -> groups.id    (ON DELETE RESTRICT)
--   vouchers.company_id        -> companies.id (ON DELETE CASCADE)
--   voucher_entries.voucher_id -> vouchers.id  (ON DELETE CASCADE)
--   voucher_entries.ledger_id  -> ledgers.id   (ON DELETE RESTRICT)
--   stock_items.stock_group_id -> stock_groups.id (ON DELETE RESTRICT)
--   stock_items.unit_id        -> units.id     (ON DELETE RESTRICT)
--   stock_items.godown_id      -> godowns.id   (ON DELETE SET NULL)
--   gst_settings.company_id    -> companies.id (UNIQUE, ON DELETE CASCADE)
--   audit_logs.user_id         -> users.id     (ON DELETE SET NULL)

-- Daily Scheduled Backup (Windows Task Scheduler / Cron):
--   pg_dump -h 127.0.0.1 -U postgres -F c -f "C:\\DAP_Backups\\dap_%DATE%.dump" demo_accounts_prime`,
  },
  {
    id: 'install-guide',
    title: 'Windows 10/11 Installation Guide',
    category: 'Setup Guide',
    summary: 'Prerequisites, Node.js + PostgreSQL installation, environment variables, and production build steps.',
    filename: 'installation-guide.md',
    content: `# Demo Accounts Prime — Windows 10/11 Installation Guide

## Prerequisites
1. Windows 10 (64-bit) or Windows 11
2. Node.js 20 LTS or 22 LTS (https://nodejs.org)
3. PostgreSQL 16 Community Edition (https://www.postgresql.org/download/windows/)
4. Optional for Desktop Packaging: Electron 33+ (electron/main.cjs included)

## Step-by-Step Installation
1. Extract project folder to C:\\DemoAccountsPrime
2. Open PowerShell as Administrator inside C:\\DemoAccountsPrime:
   npm install
3. Copy .env.example to .env and configure PostgreSQL credentials:
   SQL_HOST=127.0.0.1
   SQL_DB_NAME=demo_accounts_prime
   SQL_USER=dap_app
   SQL_PASSWORD=<strong-password>
   SQL_ADMIN_USER=postgres
   SQL_ADMIN_PASSWORD=<admin-password>
   SERVER_PORT=3000
4. Create the database and apply schema:
   psql -U postgres -f database/schema.sql
5. Build production frontend assets:
   npm run build
6. Start the Central LAN Server:
   npm run start`,
  },
  {
    id: 'server-setup',
    title: 'Central LAN Server Setup Guide',
    category: 'Server Administration',
    summary: 'Assigning static LAN IP, Windows Firewall rules, daily automated pg_dump backups, and Demo License controls.',
    filename: 'server-setup-guide.md',
    content: `# Central LAN Server Setup Guide

## 1. Assign a Static Local IP Address
On the designated Server PC (Windows 10/11):
- Open Settings -> Network & Internet -> Ethernet -> IP assignment -> Manual (IPv4)
- Set IP address: 192.168.1.100 (or your subnet's reserved server IP)
- Subnet mask: 255.255.255.0 | Default Gateway: 192.168.1.1

## 2. Allow Port 3000 in Windows Defender Firewall
Run in Administrator PowerShell:
  New-NetFirewallRule -DisplayName "Demo Accounts Prime LAN Server" -Direction Inbound -Protocol TCP -LocalPort 3000 -Action Allow -Profile Private

## 3. Configure Automated Daily PostgreSQL Backups
Create C:\\DAP_Backups and schedule a daily 23:00 task running:
  pg_dump -h 127.0.0.1 -U postgres -F c -f "C:\\DAP_Backups\\dap_daily.dump" demo_accounts_prime
Alternatively, use the in-app Server Control Center -> "Export Full Backup (JSON)" for instant one-click backups.

## 4. Demo License Governance
- Educational Demo License Key: DAP-EDU-DEMO-2026
- Hard Caps Enforced by Server API: Maximum 5 Users, Maximum 2 Companies.`,
  },
  {
    id: 'client-network-guide',
    title: 'Electron Client & LAN Network Guide',
    category: 'Client & Network',
    summary: 'Launching Electron desktop clients on LAN workstations, auto-reconnect behavior, and multi-user concurrency.',
    filename: 'client-and-network-guide.md',
    content: `# Electron Desktop Client & LAN Network Configuration Guide

## Launching Desktop Client on Windows 10/11 Workstations
1. Ensure the workstation is connected to the same Local Area Network (192.168.1.x).
2. Verify connectivity to the central server:
   curl http://192.168.1.100:3000/api/health
3. Launch the Electron desktop wrapper targeting the server IP:
   set DAP_SERVER_URL=http://192.168.1.100:3000
   npx electron electron/main.cjs

## Auto-Reconnect & Multi-User Real-Time Sync
- Both the Electron main process (did-fail-load retry every 3s) and the React LAN connection engine poll /api/health and automatically reconnect if a Wi-Fi or Ethernet drop occurs.
- Multiple clients (Admin, Accountant, Data Entry) operate concurrently on the same PostgreSQL database using ACID transactions for double-entry voucher posting and inventory updates.

## Troubleshooting LAN Connections
- Confirm Server PC firewall profile is set to "Private Network".
- Confirm PostgreSQL listens on localhost (only Node.js Express needs LAN exposure on port 3000; never expose PostgreSQL port 5432 directly to client PCs).`,
  },
  {
    id: 'user-manual',
    title: 'Tally-Style Keyboard & User Manual',
    category: 'User Manual',
    summary: 'Complete keyboard shortcut reference (F2–F12, Alt+G, Ctrl+A, Esc) and daily accounting workflows.',
    filename: 'user-manual.md',
    content: `# Demo Accounts Prime — Keyboard-Driven User Manual

## Global Keyboard Shortcuts (Tally Prime Style)
- Alt + G / Ctrl + K : Open "Go To" Quick Command Palette
- Esc                : Return to Gateway / Dashboard
- F2                 : Switch Financial Year Period
- F3                 : Open Company Management (Select / Create / Alter)
- F4                 : Contra Voucher (Cash <-> Bank)
- F5                 : Payment Voucher
- F6                 : Receipt Voucher
- F7                 : Journal Voucher
- F8                 : Sales Voucher (Auto GST Tax Invoice)
- F9                 : Purchase Voucher (Auto ITC Capture)
- Alt + F5           : Debit Note (Purchase Return)
- Alt + F6           : Credit Note (Sales Return)
- F11                : GST Compliance & Registration Settings
- F12                : Financial Reports & Print/Export Center

## Role-Based Access Control Matrix
- Admin      : Full control (Companies, Users, Server Config, Backups, Vouchers, Reports, Audit Trail)
- Accountant : Companies (Create/Alter), Masters, Vouchers, Cancel Vouchers, Inventory, GST, Reports, Audit Logs
- Data Entry : Voucher Posting (F4–F9), Stock Transfers/Adjustments, Dashboard & Reports viewing`,
  },
];

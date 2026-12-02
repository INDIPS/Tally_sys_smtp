import React, { useMemo, useState } from 'react';
import { Download, Plus, Search, Trash2, Upload } from 'lucide-react';
import { formatINR } from '../lib/accountingEngine';
import { downloadExcelXml, parseCsvTable } from '../lib/exportUtils';
import type { AccountNature, CompanyWorkspaceData, DrCr, UserRole } from '../types/accounting';

interface MastersViewProps {
  workspace: CompanyWorkspaceData;
  userRole: UserRole;
  onCreateGroup: (payload: { name: string; parentGroup: string; nature: AccountNature }) => Promise<void>;
  onCreateLedger: (payload: Record<string, unknown>) => Promise<void>;
  onDeleteLedger: (id: number) => Promise<void>;
  onImportLedgers: (rows: Array<Record<string, string>>) => Promise<number>;
}

export const MastersView: React.FC<MastersViewProps> = ({
  workspace,
  userRole,
  onCreateGroup,
  onCreateLedger,
  onDeleteLedger,
  onImportLedgers,
}) => {
  const [tab, setTab] = useState<'ledgers' | 'groups' | 'import'>('ledgers');
  const [search, setSearch] = useState('');
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  // Ledger form
  const [lName, setLName] = useState('');
  const [lCode, setLCode] = useState('');
  const [lGroupId, setLGroupId] = useState<number>(workspace.groups[0]?.id || 0);
  const [lOpening, setLOpening] = useState('0');
  const [lType, setLType] = useState<DrCr>('Dr');
  const [lState, setLState] = useState(workspace.company.state || 'Maharashtra');
  const [lGstin, setLGstin] = useState('');
  const [lTaxType, setLTaxType] = useState<'None' | 'CGST' | 'SGST' | 'IGST'>('None');
  const [lTaxRate, setLTaxRate] = useState('0');
  const [lBankAcc, setLBankAcc] = useState('');
  const [lIfsc, setLIfsc] = useState('');

  // Group form
  const [gName, setGName] = useState('');
  const [gParent, setGParent] = useState('Primary');
  const [gNature, setGNature] = useState<AccountNature>('Expenses');

  // Import state
  const [csvText, setCsvText] = useState(
    'name,group,code,opening_balance,type,state,gstin\nReliance Polymers Ltd,Sundry Debtors,DEB-009,0,Dr,Gujarat,24AAACR5055K1Z1\nAtlas Logistics Express,Indirect Expenses,EXP-011,0,Dr,Maharashtra,'
  );

  const canManage = userRole === 'Admin' || userRole === 'Accountant';
  const groupMap = useMemo(() => new Map(workspace.groups.map((g) => [g.id, g])), [workspace.groups]);
  const symbol = workspace.company.currencySymbol || '₹';

  const filteredLedgers = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return workspace.ledgers;
    return workspace.ledgers.filter((l) => {
      const gNameStr = groupMap.get(l.groupId)?.name.toLowerCase() || '';
      return l.name.toLowerCase().includes(q) || l.code.toLowerCase().includes(q) || gNameStr.includes(q);
    });
  }, [workspace.ledgers, groupMap, search]);

  const handleLedgerSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    try {
      await onCreateLedger({
        name: lName,
        code: lCode,
        groupId: lGroupId || workspace.groups[0]?.id,
        openingBalance: Number(lOpening || 0),
        openingType: lType,
        state: lState,
        gstin: lGstin,
        taxType: lTaxType,
        taxRate: Number(lTaxRate || 0),
        bankAccountNo: lBankAcc,
        ifscCode: lIfsc,
      });
      setLName('');
      setLCode('');
      setLOpening('0');
      setLGstin('');
      setLBankAcc('');
      setLIfsc('');
      setFeedback({ type: 'ok', text: `Ledger "${lName}" created.` });
    } catch (err) {
      setFeedback({ type: 'err', text: err instanceof Error ? err.message : 'Failed to create ledger.' });
    }
  };

  const handleGroupSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    try {
      await onCreateGroup({ name: gName, parentGroup: gParent, nature: gNature });
      setFeedback({ type: 'ok', text: `Accounting group "${gName}" created.` });
      setGName('');
    } catch (err) {
      setFeedback({ type: 'err', text: err instanceof Error ? err.message : 'Failed to create group.' });
    }
  };

  const handleCsvFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setCsvText(reader.result);
      }
    };
    reader.readAsText(file);
  };

  const handleBulkImport = async () => {
    setFeedback(null);
    const parsed = parseCsvTable(csvText);
    if (parsed.length === 0) {
      setFeedback({ type: 'err', text: 'Provide valid CSV headers and at least one data row.' });
      return;
    }
    try {
      const count = await onImportLedgers(parsed);
      setFeedback({ type: 'ok', text: `Imported ${count} ledgers into ${workspace.company.name}.` });
      setTab('ledgers');
    } catch (err) {
      setFeedback({ type: 'err', text: err instanceof Error ? err.message : 'Bulk import failed.' });
    }
  };

  const handleExportLedgers = () => {
    downloadExcelXml(
      `${workspace.company.name.replace(/\s+/g, '_')}_Ledgers.xls`,
      'Chart of Accounts',
      ['Code', 'Ledger Name', 'Group', 'Nature', 'Opening Balance', 'Dr/Cr', 'State', 'GSTIN'],
      workspace.ledgers.map((l) => {
        const g = groupMap.get(l.groupId);
        return [l.code, l.name, g?.name || '', g?.nature || '', l.openingBalance, l.openingType, l.state, l.gstin];
      })
    );
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-xl font-bold text-slate-900 dark:text-white">
            Chart of Accounts &amp; Masters
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            {workspace.ledgers.length} ledgers · {workspace.groups.length} groups · Excel import/export supported
          </p>
        </div>

        <div className="flex items-center gap-2">
          <div className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-md">
            {(
              [
                ['ledgers', 'Ledgers'],
                ['groups', 'Account Groups'],
                ['import', 'Import CSV/Excel'],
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
            onClick={handleExportLedgers}
            className="px-3 py-1.5 rounded-md border border-slate-300 dark:border-slate-700 text-xs font-medium hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center gap-1.5 whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Export Excel</span>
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

      {tab === 'ledgers' && (
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
          {/* Create Ledger Form */}
          <section className="xl:col-span-4 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-5 space-y-4">
            <h2 className="font-display text-sm font-semibold">Create Accounting Ledger</h2>
            <form onSubmit={handleLedgerSubmit} className="space-y-3">
              <div className="grid grid-cols-3 gap-3">
                <div className="col-span-2">
                  <label htmlFor="ledger-name" className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                    Ledger Name *
                  </label>
                  <input
                    id="ledger-name"
                    type="text"
                    required
                    disabled={!canManage}
                    value={lName}
                    onChange={(e) => setLName(e.target.value)}
                    placeholder="Infosys Tech Services"
                    className="w-full px-3 py-2 text-sm rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                  />
                </div>
                <div>
                  <label htmlFor="ledger-code" className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                    Code
                  </label>
                  <input
                    id="ledger-code"
                    type="text"
                    disabled={!canManage}
                    value={lCode}
                    onChange={(e) => setLCode(e.target.value)}
                    placeholder="DEB-03"
                    className="w-full px-3 py-2 text-sm font-mono rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                  />
                </div>
              </div>

              <div>
                <label htmlFor="ledger-group" className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                  Under Group *
                </label>
                <select
                  id="ledger-group"
                  disabled={!canManage}
                  value={lGroupId || workspace.groups[0]?.id || ''}
                  onChange={(e) => setLGroupId(Number(e.target.value))}
                  className="w-full px-3 py-2 text-sm rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                >
                  {workspace.groups.map((g) => (
                    <option key={g.id} value={g.id}>
                      {g.name} ({g.nature})
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div className="col-span-2">
                  <label htmlFor="ledger-ob" className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                    Opening Balance
                  </label>
                  <input
                    id="ledger-ob"
                    type="number"
                    step="0.01"
                    min="0"
                    disabled={!canManage}
                    value={lOpening}
                    onChange={(e) => setLOpening(e.target.value)}
                    className="w-full px-3 py-2 text-sm font-mono tabular-nums rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                  />
                </div>
                <div>
                  <label htmlFor="ledger-dr-cr" className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                    Dr / Cr
                  </label>
                  <select
                    id="ledger-dr-cr"
                    disabled={!canManage}
                    value={lType}
                    onChange={(e) => setLType(e.target.value as DrCr)}
                    className="w-full px-3 py-2 text-sm rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                  >
                    <option value="Dr">Dr</option>
                    <option value="Cr">Cr</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label htmlFor="ledger-state" className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                    State (for GST)
                  </label>
                  <input
                    id="ledger-state"
                    type="text"
                    disabled={!canManage}
                    value={lState}
                    onChange={(e) => setLState(e.target.value)}
                    className="w-full px-3 py-2 text-sm rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                  />
                </div>
                <div>
                  <label htmlFor="ledger-gstin" className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                    Party GSTIN
                  </label>
                  <input
                    id="ledger-gstin"
                    type="text"
                    disabled={!canManage}
                    value={lGstin}
                    onChange={(e) => setLGstin(e.target.value.toUpperCase())}
                    placeholder="27AAAAA0000A1Z5"
                    className="w-full px-3 py-2 text-sm font-mono rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label htmlFor="ledger-tax-type" className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                    GST Duty Type
                  </label>
                  <select
                    id="ledger-tax-type"
                    disabled={!canManage}
                    value={lTaxType}
                    onChange={(e) => setLTaxType(e.target.value as 'None' | 'CGST' | 'SGST' | 'IGST')}
                    className="w-full px-3 py-2 text-sm rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                  >
                    <option value="None">Not a Tax Ledger</option>
                    <option value="CGST">CGST</option>
                    <option value="SGST">SGST</option>
                    <option value="IGST">IGST</option>
                  </select>
                </div>
                <div>
                  <label htmlFor="ledger-tax-rate" className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                    Tax Rate (%)
                  </label>
                  <input
                    id="ledger-tax-rate"
                    type="number"
                    min="0"
                    max="28"
                    step="0.5"
                    disabled={!canManage}
                    value={lTaxRate}
                    onChange={(e) => setLTaxRate(e.target.value)}
                    className="w-full px-3 py-2 text-sm font-mono rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label htmlFor="ledger-bank" className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                    Bank A/c (optional)
                  </label>
                  <input
                    id="ledger-bank"
                    type="text"
                    disabled={!canManage}
                    value={lBankAcc}
                    onChange={(e) => setLBankAcc(e.target.value)}
                    className="w-full px-3 py-2 text-sm font-mono rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                  />
                </div>
                <div>
                  <label htmlFor="ledger-ifsc" className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                    IFSC Code
                  </label>
                  <input
                    id="ledger-ifsc"
                    type="text"
                    disabled={!canManage}
                    value={lIfsc}
                    onChange={(e) => setLIfsc(e.target.value.toUpperCase())}
                    className="w-full px-3 py-2 text-sm font-mono rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                  />
                </div>
              </div>

              {canManage && (
                <button
                  type="submit"
                  className="w-full py-2 px-4 rounded-md bg-teal-800 hover:bg-teal-700 text-white text-xs font-semibold flex items-center justify-center gap-1.5"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Create Ledger</span>
                </button>
              )}
            </form>
          </section>

          {/* Ledgers Directory */}
          <section className="xl:col-span-8 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg overflow-hidden">
            <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-4">
              <div className="relative flex-1 max-w-sm">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Filter ledgers by name, code, or group..."
                  className="w-full pl-8 pr-3 py-1.5 text-xs rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                />
              </div>
              <span className="text-xs text-slate-500 font-mono">{filteredLedgers.length} accounts</span>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 dark:bg-slate-950 border-b border-slate-200 dark:border-slate-800 text-slate-500">
                  <tr>
                    <th className="py-2.5 px-4 font-semibold">Code</th>
                    <th className="py-2.5 px-4 font-semibold">Ledger Name</th>
                    <th className="py-2.5 px-4 font-semibold">Group</th>
                    <th className="py-2.5 px-4 font-semibold">State / GSTIN</th>
                    <th className="py-2.5 px-4 font-semibold text-right">Opening Bal.</th>
                    {canManage && <th className="py-2.5 px-4 font-semibold text-right">Action</th>}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
                  {filteredLedgers.map((l) => {
                    const g = groupMap.get(l.groupId);
                    return (
                      <tr key={l.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                        <td className="py-2.5 px-4 font-mono text-slate-500">{l.code || '—'}</td>
                        <td className="py-2.5 px-4 font-medium text-slate-900 dark:text-white">{l.name}</td>
                        <td className="py-2.5 px-4 text-slate-600 dark:text-slate-300">
                          {g?.name} · <span className="text-slate-400">{g?.nature}</span>
                        </td>
                        <td className="py-2.5 px-4 font-mono text-slate-600 dark:text-slate-400">
                          {l.state} {l.gstin ? `· ${l.gstin}` : ''}
                        </td>
                        <td className="py-2.5 px-4 text-right font-mono tabular-nums font-medium">
                          {formatINR(l.openingBalance, symbol)} {l.openingType}
                        </td>
                        {canManage && (
                          <td className="py-2.5 px-4 text-right">
                            <button
                              type="button"
                              onClick={() => onDeleteLedger(l.id).catch((err) => setFeedback({ type: 'err', text: err.message }))}
                              aria-label={`Delete ledger ${l.name}`}
                              className="text-slate-400 hover:text-red-600 dark:hover:text-red-400 p-1"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </td>
                        )}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </section>
        </div>
      )}

      {tab === 'groups' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <section className="lg:col-span-4 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-5 space-y-4">
            <h2 className="font-display text-sm font-semibold">Create Account Group</h2>
            <form onSubmit={handleGroupSubmit} className="space-y-3">
              <div>
                <label htmlFor="grp-name" className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                  Group Name *
                </label>
                <input
                  id="grp-name"
                  type="text"
                  required
                  disabled={!canManage}
                  value={gName}
                  onChange={(e) => setGName(e.target.value)}
                  placeholder="Marketing & Branding"
                  className="w-full px-3 py-2 text-sm rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                />
              </div>
              <div>
                <label htmlFor="grp-parent" className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                  Parent Group
                </label>
                <input
                  id="grp-parent"
                  type="text"
                  disabled={!canManage}
                  value={gParent}
                  onChange={(e) => setGParent(e.target.value)}
                  className="w-full px-3 py-2 text-sm rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                />
              </div>
              <div>
                <label htmlFor="grp-nature" className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                  Nature of Group
                </label>
                <select
                  id="grp-nature"
                  disabled={!canManage}
                  value={gNature}
                  onChange={(e) => setGNature(e.target.value as AccountNature)}
                  className="w-full px-3 py-2 text-sm rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                >
                  <option value="Assets">Assets</option>
                  <option value="Liabilities">Liabilities</option>
                  <option value="Income">Income</option>
                  <option value="Expenses">Expenses</option>
                </select>
              </div>
              {canManage && (
                <button
                  type="submit"
                  className="w-full py-2 px-4 rounded-md bg-teal-800 hover:bg-teal-700 text-white text-xs font-semibold"
                >
                  Create Group
                </button>
              )}
            </form>
          </section>

          <section className="lg:col-span-8 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg overflow-hidden">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 dark:bg-slate-950 border-b border-slate-200 dark:border-slate-800 text-slate-500">
                <tr>
                  <th className="py-2.5 px-4 font-semibold">Group Name</th>
                  <th className="py-2.5 px-4 font-semibold">Parent Group</th>
                  <th className="py-2.5 px-4 font-semibold">Nature</th>
                  <th className="py-2.5 px-4 font-semibold">Classification</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
                {workspace.groups.map((g) => (
                  <tr key={g.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                    <td className="py-2.5 px-4 font-medium text-slate-900 dark:text-white">{g.name}</td>
                    <td className="py-2.5 px-4 text-slate-600 dark:text-slate-300">{g.parentGroup}</td>
                    <td className="py-2.5 px-4 font-medium">{g.nature}</td>
                    <td className="py-2.5 px-4 text-slate-500">{g.isPrimary ? 'Standard Tally Group' : 'Custom'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </section>
        </div>
      )}

      {tab === 'import' && (
        <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <h2 className="font-display text-sm font-semibold">Bulk Import Ledgers from Excel / CSV</h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Upload a CSV exported from Microsoft Excel or paste rows directly (columns: name, group, code, opening_balance, type, state, gstin)
              </p>
            </div>
            <label className="px-3.5 py-2 rounded-md border border-slate-300 dark:border-slate-700 text-xs font-medium hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer flex items-center gap-1.5">
              <Upload className="w-3.5 h-3.5" />
              <span>Upload CSV File</span>
              <input type="file" accept=".csv,.txt" onChange={handleCsvFileUpload} className="hidden" />
            </label>
          </div>

          <textarea
            rows={7}
            value={csvText}
            onChange={(e) => setCsvText(e.target.value)}
            className="w-full p-3 font-mono text-xs rounded-md border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
          />

          <button
            type="button"
            disabled={!canManage}
            onClick={handleBulkImport}
            className="px-4 py-2 rounded-md bg-teal-800 hover:bg-teal-700 disabled:opacity-50 text-white text-xs font-semibold"
          >
            Import Rows into PostgreSQL Ledger Table
          </button>
        </section>
      )}
    </div>
  );
};

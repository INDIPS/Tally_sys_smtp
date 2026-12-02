import React, { useState } from 'react';
import { Building2, Check, Edit3, Plus, Trash2 } from 'lucide-react';
import type { Company, UserRole } from '../types/accounting';

const INDIAN_STATES = [
  { name: 'Maharashtra', code: '27' },
  { name: 'Karnataka', code: '29' },
  { name: 'Gujarat', code: '24' },
  { name: 'Delhi', code: '07' },
  { name: 'Tamil Nadu', code: '33' },
  { name: 'Telangana', code: '36' },
  { name: 'West Bengal', code: '19' },
  { name: 'Uttar Pradesh', code: '09' },
  { name: 'Rajasthan', code: '08' },
  { name: 'Haryana', code: '06' },
];

interface CompaniesViewProps {
  companies: Company[];
  activeCompanyId: number;
  userRole: UserRole;
  onSelectCompany: (id: number) => void;
  onCreateCompany: (payload: Partial<Company>) => Promise<void>;
  onUpdateCompany: (id: number, payload: Partial<Company>) => Promise<void>;
  onDeleteCompany: (id: number) => Promise<void>;
}

const EMPTY_FORM: Partial<Company> = {
  name: '',
  mailingName: '',
  address: '',
  state: 'Maharashtra',
  stateCode: '27',
  country: 'India',
  pincode: '400001',
  phone: '',
  email: '',
  financialYearStart: '2026-04-01',
  booksBeginningFrom: '2026-04-01',
  currencySymbol: '₹',
  gstin: '',
  gstRegistrationType: 'Regular',
};

export const CompaniesView: React.FC<CompaniesViewProps> = ({
  companies,
  activeCompanyId,
  userRole,
  onSelectCompany,
  onCreateCompany,
  onUpdateCompany,
  onDeleteCompany,
}) => {
  const [editingId, setEditingId] = useState<number | null>(null);
  const [form, setForm] = useState<Partial<Company>>(EMPTY_FORM);
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const canManage = userRole === 'Admin' || userRole === 'Accountant';
  const isAdmin = userRole === 'Admin';
  const atDemoCap = companies.length >= 2 && editingId === null;

  const startEdit = (company: Company) => {
    setEditingId(company.id);
    setForm({ ...company });
    setFeedback(null);
  };

  const resetForm = () => {
    setEditingId(null);
    setForm(EMPTY_FORM);
    setFeedback(null);
  };

  const handleStateChange = (stateName: string) => {
    const match = INDIAN_STATES.find((s) => s.name === stateName);
    setForm((prev) => ({
      ...prev,
      state: stateName,
      stateCode: match?.code || prev.stateCode || '27',
    }));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setFeedback(null);
    try {
      if (editingId !== null) {
        await onUpdateCompany(editingId, form);
        setFeedback({ type: 'ok', text: `Altered company "${form.name}" successfully.` });
        setEditingId(null);
        setForm(EMPTY_FORM);
      } else {
        await onCreateCompany(form);
        setFeedback({ type: 'ok', text: `Created company "${form.name}" with default Tally masters.` });
        setForm(EMPTY_FORM);
      }
    } catch (err) {
      setFeedback({ type: 'err', text: err instanceof Error ? err.message : 'Operation failed.' });
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (company: Company) => {
    if (companies.length <= 1) {
      setFeedback({ type: 'err', text: 'At least one active company must remain in the workspace.' });
      return;
    }
    setFeedback(null);
    try {
      await onDeleteCompany(company.id);
      setFeedback({ type: 'ok', text: `Deleted company "${company.name}".` });
    } catch (err) {
      setFeedback({ type: 'err', text: err instanceof Error ? err.message : 'Failed to delete company.' });
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-xl font-bold text-slate-900 dark:text-white">
            Company Management (F3)
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Select, create, alter, or configure financial year &amp; GST registration · Demo License: {companies.length} / 2 Companies Used
          </p>
        </div>
        {editingId !== null && (
          <button
            type="button"
            onClick={resetForm}
            className="px-3.5 py-2 rounded-md border border-slate-300 dark:border-slate-700 text-xs font-medium hover:bg-slate-100 dark:hover:bg-slate-800 whitespace-nowrap"
          >
            Cancel Alteration
          </button>
        )}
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

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Existing Companies List */}
        <section className="lg:col-span-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg overflow-hidden">
          <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
            <h2 className="font-display text-sm font-semibold">Registered Companies</h2>
            <span className="font-mono text-xs text-slate-500">{companies.length} / 2</span>
          </div>

          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {companies.map((c) => {
              const isSelected = c.id === activeCompanyId;
              return (
                <div
                  key={c.id}
                  className={`p-4 space-y-2.5 transition-colors ${
                    isSelected ? 'bg-teal-50/60 dark:bg-teal-950/30' : ''
                  }`}
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <Building2 className="w-4 h-4 text-teal-700 dark:text-teal-400 shrink-0" />
                        <h3 className="font-display text-sm font-semibold text-slate-900 dark:text-white truncate">
                          {c.name}
                        </h3>
                      </div>
                      <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                        {c.state} ({c.stateCode}), {c.country} · FY from {c.financialYearStart}
                      </p>
                      <p className="font-mono text-xs text-slate-600 dark:text-slate-300 mt-0.5">
                        GSTIN: {c.gstin || 'Unregistered'} · {c.gstRegistrationType}
                      </p>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => onSelectCompany(c.id)}
                      className={`px-3 py-1.5 rounded-md text-xs font-medium flex items-center gap-1.5 whitespace-nowrap ${
                        isSelected
                          ? 'bg-teal-800 text-white'
                          : 'border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800'
                      }`}
                    >
                      {isSelected && <Check className="w-3.5 h-3.5" />}
                      <span>{isSelected ? 'Active Company' : 'Select Company'}</span>
                    </button>

                    {canManage && (
                      <button
                        type="button"
                        onClick={() => startEdit(c)}
                        className="px-3 py-1.5 rounded-md border border-slate-300 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center gap-1.5 whitespace-nowrap"
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                        <span>Alter</span>
                      </button>
                    )}

                    {isAdmin && companies.length > 1 && (
                      <button
                        type="button"
                        onClick={() => handleDelete(c)}
                        className="px-3 py-1.5 rounded-md border border-red-200 dark:border-red-900 text-xs font-medium text-red-700 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40 flex items-center gap-1.5 whitespace-nowrap"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        <span>Delete</span>
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </section>

        {/* Create / Alter Company Form */}
        <section className="lg:col-span-7 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-6">
          <div className="mb-5">
            <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">
              {editingId !== null ? 'Alter Company Configuration' : 'Create New Company'}
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              {atDemoCap
                ? 'Demo License allows up to 2 companies. Alter an existing company or delete one to create another.'
                : 'Automatically provisions standard Tally accounting groups, GST ledgers, units, and primary godown.'}
            </p>
          </div>

          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label htmlFor="comp-name" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Company Name *
                </label>
                <input
                  id="comp-name"
                  type="text"
                  required
                  disabled={!canManage || atDemoCap}
                  value={form.name || ''}
                  onChange={(e) => setForm({ ...form, name: e.target.value, mailingName: form.mailingName || e.target.value })}
                  placeholder="Bharat Logistics & Trading LLP"
                  className="w-full px-3 py-2 text-sm rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 disabled:opacity-60"
                />
              </div>
              <div>
                <label htmlFor="comp-mailing" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Mailing Name
                </label>
                <input
                  id="comp-mailing"
                  type="text"
                  disabled={!canManage || atDemoCap}
                  value={form.mailingName || ''}
                  onChange={(e) => setForm({ ...form, mailingName: e.target.value })}
                  placeholder="Invoice Print Name"
                  className="w-full px-3 py-2 text-sm rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 disabled:opacity-60"
                />
              </div>
            </div>

            <div>
              <label htmlFor="comp-address" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Registered Address
              </label>
              <input
                id="comp-address"
                type="text"
                disabled={!canManage || atDemoCap}
                value={form.address || ''}
                onChange={(e) => setForm({ ...form, address: e.target.value })}
                placeholder="Street, Industrial Area, City"
                className="w-full px-3 py-2 text-sm rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 disabled:opacity-60"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div>
                <label htmlFor="comp-state" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  State
                </label>
                <select
                  id="comp-state"
                  disabled={!canManage || atDemoCap}
                  value={form.state || 'Maharashtra'}
                  onChange={(e) => handleStateChange(e.target.value)}
                  className="w-full px-3 py-2 text-sm rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 disabled:opacity-60"
                >
                  {INDIAN_STATES.map((s) => (
                    <option key={s.code} value={s.name}>
                      {s.name} ({s.code})
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label htmlFor="comp-country" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Country
                </label>
                <input
                  id="comp-country"
                  type="text"
                  disabled={!canManage || atDemoCap}
                  value={form.country || 'India'}
                  onChange={(e) => setForm({ ...form, country: e.target.value })}
                  className="w-full px-3 py-2 text-sm rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 disabled:opacity-60"
                />
              </div>
              <div>
                <label htmlFor="comp-pin" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  PIN Code
                </label>
                <input
                  id="comp-pin"
                  type="text"
                  disabled={!canManage || atDemoCap}
                  value={form.pincode || ''}
                  onChange={(e) => setForm({ ...form, pincode: e.target.value })}
                  className="w-full px-3 py-2 text-sm font-mono rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 disabled:opacity-60"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div>
                <label htmlFor="comp-gstin" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  GSTIN
                </label>
                <input
                  id="comp-gstin"
                  type="text"
                  disabled={!canManage || atDemoCap}
                  value={form.gstin || ''}
                  onChange={(e) => setForm({ ...form, gstin: e.target.value.toUpperCase() })}
                  placeholder="27AABCB1234F1Z5"
                  className="w-full px-3 py-2 text-sm font-mono rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 disabled:opacity-60"
                />
              </div>
              <div>
                <label htmlFor="comp-gst-type" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  GST Registration
                </label>
                <select
                  id="comp-gst-type"
                  disabled={!canManage || atDemoCap}
                  value={form.gstRegistrationType || 'Regular'}
                  onChange={(e) =>
                    setForm({
                      ...form,
                      gstRegistrationType: e.target.value as Company['gstRegistrationType'],
                    })
                  }
                  className="w-full px-3 py-2 text-sm rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 disabled:opacity-60"
                >
                  <option value="Regular">Regular</option>
                  <option value="Composition">Composition</option>
                  <option value="Unregistered">Unregistered</option>
                </select>
              </div>
              <div>
                <label htmlFor="comp-fy" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Financial Year Begins
                </label>
                <input
                  id="comp-fy"
                  type="date"
                  disabled={!canManage || atDemoCap}
                  value={form.financialYearStart || '2026-04-01'}
                  onChange={(e) => setForm({ ...form, financialYearStart: e.target.value, booksBeginningFrom: e.target.value })}
                  className="w-full px-3 py-2 text-sm font-mono rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 disabled:opacity-60"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label htmlFor="comp-phone" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Phone
                </label>
                <input
                  id="comp-phone"
                  type="text"
                  disabled={!canManage || atDemoCap}
                  value={form.phone || ''}
                  onChange={(e) => setForm({ ...form, phone: e.target.value })}
                  placeholder="+91 22 4000 1200"
                  className="w-full px-3 py-2 text-sm rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 disabled:opacity-60"
                />
              </div>
              <div>
                <label htmlFor="comp-email" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Accounts Email
                </label>
                <input
                  id="comp-email"
                  type="email"
                  disabled={!canManage || atDemoCap}
                  value={form.email || ''}
                  onChange={(e) => setForm({ ...form, email: e.target.value })}
                  placeholder="accounts@company.in"
                  className="w-full px-3 py-2 text-sm rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 disabled:opacity-60"
                />
              </div>
            </div>

            {canManage && (
              <div className="pt-2 flex items-center gap-3">
                <button
                  type="submit"
                  disabled={saving || atDemoCap}
                  className="px-4 py-2 rounded-md bg-teal-800 hover:bg-teal-700 disabled:opacity-50 text-white text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>{saving ? 'Saving...' : editingId !== null ? 'Save Company Alterations' : 'Create Company'}</span>
                </button>
              </div>
            )}
          </form>
        </section>
      </div>
    </div>
  );
};

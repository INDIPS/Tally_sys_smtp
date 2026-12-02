import React, { useEffect, useMemo, useRef, useState } from 'react';
import { CornerDownLeft, Search, X } from 'lucide-react';
import type { ActiveSection, Ledger, StockItem, VoucherType } from '../types/accounting';

interface GoToItem {
  id: string;
  label: string;
  category: string;
  shortcut?: string;
  action: () => void;
}

interface GoToModalProps {
  ledgers: Ledger[];
  stockItems: StockItem[];
  onNavigate: (section: ActiveSection) => void;
  onOpenVoucher: (voucherType: VoucherType) => void;
  onOpenReport: (reportTab: string) => void;
  onClose: () => void;
}

export const GoToModal: React.FC<GoToModalProps> = ({
  ledgers,
  stockItems,
  onNavigate,
  onOpenVoucher,
  onOpenReport,
  onClose,
}) => {
  const [query, setQuery] = useState('');
  const [selectedIndex, setSelectedIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    inputRef.current?.focus();
  }, []);

  const items = useMemo<GoToItem[]>(() => {
    const base: GoToItem[] = [
      { id: 'nav-dash', label: 'Gateway of Tally / Dashboard', category: 'Navigation', shortcut: 'Esc', action: () => onNavigate('dashboard') },
      { id: 'nav-comp', label: 'Company Management (Create / Alter / Select)', category: 'Company', shortcut: 'F3', action: () => onNavigate('companies') },
      { id: 'vch-contra', label: 'Contra Voucher', category: 'Vouchers', shortcut: 'F4', action: () => onOpenVoucher('Contra') },
      { id: 'vch-payment', label: 'Payment Voucher', category: 'Vouchers', shortcut: 'F5', action: () => onOpenVoucher('Payment') },
      { id: 'vch-receipt', label: 'Receipt Voucher', category: 'Vouchers', shortcut: 'F6', action: () => onOpenVoucher('Receipt') },
      { id: 'vch-journal', label: 'Journal Voucher', category: 'Vouchers', shortcut: 'F7', action: () => onOpenVoucher('Journal') },
      { id: 'vch-sales', label: 'Sales Voucher (GST Tax Invoice)', category: 'Vouchers', shortcut: 'F8', action: () => onOpenVoucher('Sales') },
      { id: 'vch-purchase', label: 'Purchase Voucher (ITC Capture)', category: 'Vouchers', shortcut: 'F9', action: () => onOpenVoucher('Purchase') },
      { id: 'vch-dn', label: 'Debit Note', category: 'Vouchers', shortcut: 'Alt+F5', action: () => onOpenVoucher('Debit Note') },
      { id: 'vch-cn', label: 'Credit Note', category: 'Vouchers', shortcut: 'Alt+F6', action: () => onOpenVoucher('Credit Note') },
      { id: 'nav-masters', label: 'Chart of Accounts · Ledgers & Groups', category: 'Masters', action: () => onNavigate('masters') },
      { id: 'nav-inv', label: 'Inventory · Stock Items, Batches & Godowns', category: 'Inventory', action: () => onNavigate('inventory') },
      { id: 'nav-gst', label: 'GST Compliance · GSTR-1, GSTR-2 & ITC', category: 'GST', shortcut: 'F11', action: () => onNavigate('gst') },
      { id: 'rep-tb', label: 'Trial Balance', category: 'Reports', shortcut: 'F12', action: () => onOpenReport('trial-balance') },
      { id: 'rep-bs', label: 'Balance Sheet', category: 'Reports', action: () => onOpenReport('balance-sheet') },
      { id: 'rep-pnl', label: 'Profit & Loss A/c', category: 'Reports', action: () => onOpenReport('profit-loss') },
      { id: 'rep-db', label: 'Day Book', category: 'Reports', action: () => onOpenReport('day-book') },
      { id: 'rep-cash', label: 'Cash Book', category: 'Reports', action: () => onOpenReport('cash-book') },
      { id: 'rep-bank', label: 'Bank Book', category: 'Reports', action: () => onOpenReport('bank-book') },
      { id: 'rep-stock', label: 'Stock Summary', category: 'Reports', action: () => onOpenReport('stock-summary') },
      { id: 'rep-out', label: 'Outstanding Receivables & Payables', category: 'Reports', action: () => onOpenReport('outstanding') },
      { id: 'nav-srv', label: 'LAN Server Control Center · Users & Backup', category: 'Administration', action: () => onNavigate('server') },
      { id: 'nav-docs', label: 'Deliverables · API Docs, SQL Scripts & Setup Guides', category: 'Documentation', action: () => onNavigate('docs') },
    ];

    const ledgerMatches = ledgers.slice(0, 12).map((l) => ({
      id: `ledger-${l.id}`,
      label: `Ledger: ${l.name} (${l.code || 'No Code'})`,
      category: 'Ledger Statement',
      action: () => onOpenReport(`ledger:${l.id}`),
    }));

    const stockMatches = stockItems.slice(0, 8).map((s) => ({
      id: `stock-${s.id}`,
      label: `Stock Item: ${s.name} (Qty: ${s.currentQty})`,
      category: 'Inventory',
      action: () => onNavigate('inventory'),
    }));

    const all = [...base, ...ledgerMatches, ...stockMatches];
    const q = query.trim().toLowerCase();
    if (!q) return all.slice(0, 14);
    return all.filter(
      (item) => item.label.toLowerCase().includes(q) || item.category.toLowerCase().includes(q)
    );
  }, [ledgers, stockItems, query, onNavigate, onOpenVoucher, onOpenReport]);

  useEffect(() => {
    setSelectedIndex(0);
  }, [query]);

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setSelectedIndex((prev) => (items.length ? (prev + 1) % items.length : 0));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setSelectedIndex((prev) => (items.length ? (prev - 1 + items.length) % items.length : 0));
    } else if (e.key === 'Enter' && items[selectedIndex]) {
      e.preventDefault();
      items[selectedIndex].action();
      onClose();
    } else if (e.key === 'Escape') {
      e.preventDefault();
      onClose();
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Go To Command Palette"
      className="fixed inset-0 z-50 bg-slate-950/50 flex items-start justify-center pt-20 px-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center gap-3 px-4 py-3 border-b border-slate-200 dark:border-slate-800">
          <Search className="w-4 h-4 text-slate-400 shrink-0" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={handleKeyDown}
            placeholder="Go To report, voucher, ledger, stock item, or setting..."
            className="flex-1 bg-transparent text-sm text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none"
          />
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Go To search"
            className="p-1 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <ul className="max-h-96 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800/70">
          {items.length === 0 ? (
            <li className="px-4 py-8 text-center text-xs text-slate-500">
              No matching command, report, or ledger found.
            </li>
          ) : (
            items.map((item, idx) => (
              <li key={item.id}>
                <button
                  type="button"
                  onClick={() => {
                    item.action();
                    onClose();
                  }}
                  onMouseEnter={() => setSelectedIndex(idx)}
                  className={`w-full px-4 py-2.5 text-left flex items-center justify-between gap-4 text-sm transition-colors ${
                    idx === selectedIndex
                      ? 'bg-teal-50 dark:bg-teal-950/60 text-teal-900 dark:text-teal-200'
                      : 'text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800/50'
                  }`}
                >
                  <div className="min-w-0">
                    <div className="font-medium truncate">{item.label}</div>
                    <div className="text-xs text-slate-500 dark:text-slate-400">{item.category}</div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    {item.shortcut && (
                      <span className="font-mono text-xs text-slate-500 dark:text-slate-400">
                        {item.shortcut}
                      </span>
                    )}
                    {idx === selectedIndex && <CornerDownLeft className="w-3.5 h-3.5 text-teal-700 dark:text-teal-400" />}
                  </div>
                </button>
              </li>
            ))
          )}
        </ul>

        <div className="px-4 py-2 bg-slate-50 dark:bg-slate-950 border-t border-slate-200 dark:border-slate-800 text-xs text-slate-500 flex items-center justify-between">
          <span>Use ↑ ↓ arrows and Enter to navigate</span>
          <span className="font-mono">Alt+G · Ctrl+K</span>
        </div>
      </div>
    </div>
  );
};

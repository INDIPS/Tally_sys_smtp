import React, { useState } from 'react';
import { Check, Copy, Download, FileCode2 } from 'lucide-react';
import { DELIVERABLE_DOCS } from '../lib/deliverablesContent';

export const DocsDeliverablesView: React.FC = () => {
  const [selectedId, setSelectedId] = useState(DELIVERABLE_DOCS[0].id);
  const [copied, setCopied] = useState(false);

  const activeDoc = DELIVERABLE_DOCS.find((d) => d.id === selectedId) || DELIVERABLE_DOCS[0];

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(activeDoc.content);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Clipboard blocked in some sandbox frames
    }
  };

  const handleDownload = () => {
    const blob = new Blob([activeDoc.content], { type: 'text/plain;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = activeDoc.filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-xl font-bold text-slate-900 dark:text-white">
          Engineering Deliverables &amp; Setup Documentation
        </h1>
        <p className="text-xs text-slate-500 dark:text-slate-400">
          PostgreSQL DDL scripts, REST API documentation, Electron desktop packaging, Windows 10/11 LAN Server/Client guides, and Keyboard User Manual
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <nav aria-label="Deliverable Guides" className="lg:col-span-4 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg divide-y divide-slate-100 dark:divide-slate-800 overflow-hidden">
          {DELIVERABLE_DOCS.map((doc) => {
            const active = doc.id === activeDoc.id;
            return (
              <button
                key={doc.id}
                type="button"
                onClick={() => setSelectedId(doc.id)}
                className={`w-full text-left p-4 transition-colors ${
                  active
                    ? 'bg-teal-50 dark:bg-teal-950/50 text-teal-900 dark:text-teal-200'
                    : 'hover:bg-slate-50 dark:hover:bg-slate-800/40'
                }`}
              >
                <div className="text-xs text-slate-500 dark:text-slate-400">{doc.category}</div>
                <div className="font-display text-sm font-semibold mt-0.5">{doc.title}</div>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 line-clamp-2">{doc.summary}</p>
              </button>
            );
          })}
        </nav>

        <section className="lg:col-span-8 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg overflow-hidden">
          <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <FileCode2 className="w-4 h-4 text-teal-700 dark:text-teal-400" />
              <h2 className="font-display text-sm font-semibold">{activeDoc.title}</h2>
              <span className="font-mono text-xs text-slate-500">({activeDoc.filename})</span>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleCopy}
                className="px-3 py-1.5 rounded-md border border-slate-300 dark:border-slate-700 text-xs font-medium hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center gap-1.5"
              >
                {copied ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                <span>{copied ? 'Copied' : 'Copy'}</span>
              </button>
              <button
                type="button"
                onClick={handleDownload}
                className="px-3 py-1.5 rounded-md bg-teal-800 hover:bg-teal-700 text-white text-xs font-semibold flex items-center gap-1.5"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Download File</span>
              </button>
            </div>
          </div>

          <pre className="p-5 text-xs font-mono leading-relaxed overflow-x-auto whitespace-pre-wrap text-slate-800 dark:text-slate-200 bg-slate-50/60 dark:bg-slate-950/60">
            {activeDoc.content}
          </pre>
        </section>
      </div>
    </div>
  );
};

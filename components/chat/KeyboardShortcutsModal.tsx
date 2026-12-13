"use client";

import React from 'react';
import { X } from 'lucide-react';
import { motion } from 'framer-motion';
import { useT } from '@/lib/i18n/client';

interface KeyboardShortcutsModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export const KeyboardShortcutsModal: React.FC<KeyboardShortcutsModalProps> = ({
  isOpen,
  onClose,
}) => {
  const t = useT();
  if (!isOpen) return null;

  const SHORTCUTS = [
    { section: 'Navigation and search', items: [
      { keys: ['⌘ / Ctrl', 'K'], label: t("Open conversation search") },
      { keys: ['Esc'], label: t("Close modals, menus, and search") },
      { keys: ['⌘ / Ctrl', '/'], label: t("Open keyboard shortcuts guide") },
    ]},
    { section: 'Write', items: [
      { keys: ['Enter'], label: t("Send message") },
      { keys: ['Shift', 'Enter'], label: t("Insert new line") },
      { keys: ['/'], label: t("Open the commands menu") },
    ]},
    { section: 'Slash commands', items: [
      { keys: ['/pay 10'], label: t("Send a payment") },
      { keys: ['/request 10'], label: t("Request a payment") },
      { keys: ['/poll'], label: t("Create a poll") },
      { keys: ['/schedule'], label: t("Schedule a message") },
      { keys: ['/meet'], label: t("Schedule a call") },
      { keys: ['/gif'], label: t("Search GIFs") },
      { keys: ['/location'], label: t("Share your location") },
      { keys: ['/studio'], label: t("Ask Ledger Studio (AI)") },
    ]},
  ];

  // Design 093 (docs/design/INTEGRATION_MAP.md): a plain sheet on the design standard, one card per
  // group, each shortcut a row with its keys as chips. Every shortcut the app had is still listed.
  return (
    <div className="ld-scrim flex items-center justify-center p-4" style={{ zIndex: 200 }} onClick={onClose}>
      <motion.div
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        exit={{ opacity: 0, y: 10 }}
        transition={{ duration: 0.16 }}
        role="dialog"
        aria-modal="true"
        aria-labelledby="ld-shortcuts-title"
        className="w-full max-w-[560px] flex flex-col overflow-hidden max-h-[85vh]"
        style={{ background: 'var(--ld-canvas)', borderRadius: 16, border: '1px solid var(--ld-line)', boxShadow: '0 24px 70px -16px rgba(16,24,40,0.22)' }}
        onClick={e => e.stopPropagation()}
      >
        <div className="ld-header" style={{ padding: '0 8px 0 20px' }}>
          <h2 id="ld-shortcuts-title" className="ld-title" style={{ flex: 1 }}>{t("Keyboard Shortcuts")}</h2>
          <button type="button" onClick={onClose} className="ld-icon-btn" aria-label={t("Close")}>
            <X size={20} strokeWidth={2} aria-hidden="true" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-4 space-y-4">
          {SHORTCUTS.map(group => (
            <section key={group.section} aria-label={t(group.section)}>
              <p className="ld-label px-1 mb-2">{t(group.section)}</p>
              <div className="ld-card">
                {group.items.map((item, idx) => (
                  <div key={idx} className="ld-row" style={{ minHeight: 48 }}>
                    <span className="ld-row__text ld-body" style={{ fontSize: 14 }}>{t(item.label)}</span>
                    <span className="flex items-center gap-1 shrink-0">
                      {item.keys.map(k => (
                        <kbd key={k} className="ld-small" style={{ fontFamily: 'var(--hl-font-mono)', fontWeight: 600, color: 'var(--ld-ink)', background: 'var(--ld-surface)', border: '1px solid var(--ld-control-line)', borderRadius: 6, padding: '2px 7px', fontSize: 12 }}>
                          {k}
                        </kbd>
                      ))}
                    </span>
                  </div>
                ))}
              </div>
            </section>
          ))}
          <p className="ld-small px-1">{t("On a Mac, Ctrl is ⌘.")}</p>
        </div>
      </motion.div>
    </div>
  );
};

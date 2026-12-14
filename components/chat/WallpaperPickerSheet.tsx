"use client";

import React from "react";
import { motion, AnimatePresence } from "framer-motion";
import { X, Check } from "lucide-react";
import { WALLPAPERS } from "@/lib/chat/wallpapers";
import { useT } from '@/lib/i18n/client';
import { BodyPortal } from '@/components/chat/ui/BodyPortal';

// ─────────────────────────────────────────────────────────────────────────────
// Wallpaper options
// ─────────────────────────────────────────────────────────────────────────────

export interface WallpaperOption {
  id: string;
  label: string;
  /**
   * The value stored for this wallpaper: its id (lib/chat/wallpapers.ts). Older builds stored CSS
   * here; resolveWallpaper() still reads those.
   */
  background: string;
  /** Style for a thumbnail. */
  preview: React.CSSProperties;
}

/** Every wallpaper, for pickers that list them flat. "Default" is the colour theme's own canvas. */
export const WALLPAPER_OPTIONS: WallpaperOption[] = WALLPAPERS.map((w) => ({
  id: w.id,
  label: w.id === "default" ? "Default" : w.label,
  background: w.id,
  preview: w.id === "default" ? { backgroundColor: "#f7f8fa" } : w.style,
}));

// ─────────────────────────────────────────────────────────────────────────────
// Component
// ─────────────────────────────────────────────────────────────────────────────

interface WallpaperPickerSheetProps {
  open: boolean;
  currentWallpaperId: string;
  peerDisplayName: string;
  onSelect: (option: WallpaperOption) => void;
  onClose: () => void;
}

export function WallpaperPickerSheet({
  open,
  currentWallpaperId,
  peerDisplayName,
  onSelect,
  onClose,
}: WallpaperPickerSheetProps) {
  const t = useT();
  return (
    <BodyPortal><AnimatePresence>
      {open && (
        <>
          <motion.div
            className="lg-scrim fixed inset-0 z-[260000]"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={onClose}
          />
          <motion.div
            className="lg-sheet fixed bottom-0 left-0 right-0 z-[260001] mx-auto w-full max-w-[100%] sm:max-w-md rounded-t-[28px] max-h-[85dvh] overflow-y-auto overscroll-contain pb-[env(safe-area-inset-bottom)]"
            initial={{ y: "100%" }}
            animate={{ y: 0 }}
            exit={{ y: "100%" }}
            transition={{ type: "spring", stiffness: 380, damping: 32 }}
          >
            {/* Handle */}
            <div className="flex justify-center pt-3 pb-1">
              <div className="w-10 h-1 rounded-full bg-[#e4e7ec]" />
            </div>

            {/* Header */}
            <div className="flex items-center justify-between px-6 py-4 border-b border-[#f2f4f7]">
              <div>
                <h2 className="text-[20px] font-bold text-[#15171c] leading-none">
                  {t("Chat Wallpaper")}
                </h2>
                <p className="text-[13px] text-[#5b606b] mt-1">{t("For your chat with {peerDisplayName}", { peerDisplayName })}
                </p>
              </div>
              <button
                type="button"
                onClick={onClose}
                className="icon-btn w-9 h-9 rounded-full lg-tile flex items-center justify-center text-[#475061] hover:bg-[#e4e7ec] transition-colors"
                aria-label={t("Close")}
              >
                <X size={18} strokeWidth={2} />
              </button>
            </div>

            {/* Grid */}
            <div className="grid grid-cols-3 sm:grid-cols-4 gap-3 p-5 pb-12">
              {WALLPAPER_OPTIONS.map((opt) => {
                const isActive = opt.id === currentWallpaperId;
                return (
                  <motion.button
                    key={opt.id}
                    type="button"
                    whileTap={{ scale: 0.94 }}
                    onClick={() => { onSelect(opt); onClose(); }}
                    className={`relative rounded-2xl overflow-hidden border-2 transition-all ${
                      isActive ? "border-[#15171c] shadow-lg" : "border-transparent"
                    }`}
                  >
                    {/* Swatch */}
                    <div
                      className="w-full aspect-[3/4]"
                      style={opt.preview}
                    />
                    {/* Label */}
                    <div className="bg-white px-2 py-1.5 text-center">
                      <span className="text-[12px] font-medium text-[#15171c] leading-none">
                        {t(opt.label)}
                      </span>
                    </div>
                    {/* Active check */}
                    {isActive && (
                      <div className="icon-btn absolute top-2 right-2 w-5 h-5 rounded-full bg-[#15171c] flex items-center justify-center">
                        <Check size={11} strokeWidth={3} className="text-white" />
                      </div>
                    )}
                  </motion.button>
                );
              })}
            </div>
          </motion.div>
        </>
      )}
    </AnimatePresence></BodyPortal>
  );
}

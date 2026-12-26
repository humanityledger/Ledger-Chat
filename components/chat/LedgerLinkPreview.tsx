"use client";
import React, { useState, useEffect, useRef } from 'react';
import { isMessageLink } from '@/lib/chat/message-link';
import { motion, AnimatePresence } from 'framer-motion';
import { X, Link2, FileText, Image as ImageIcon, ExternalLink, ChevronRight } from 'lucide-react';
import { useT } from '@/lib/i18n/client';
import { LINK_PREVIEWS_EVENT, linkPreviewsEnabled } from '@/lib/chat/link-previews';

// ─── Link Preview Types ──────────────────────────────────────────────────────
export interface LinkPreviewData {
  url: string;
  title?: string;
  description?: string;
  image?: string;
  siteName?: string;
  favicon?: string;
}

// ─── Link Preview Card ───────────────────────────────────────────────────────
interface LinkPreviewCardProps {
  preview: LinkPreviewData;
  compact?: boolean;
  onDismiss?: () => void;
}

export function LinkPreviewCard({ preview, compact = false, onDismiss }: LinkPreviewCardProps) {
  const t = useT();
  const [imageError, setImageError] = useState(false);
  // The setting says that the picture and the icon load from the linked site, or where its page says. For a site without an
  // icon our server gives an address of Google's, which would be told of the link and of who sees it: no icon then.
  const icon = preview.favicon?.startsWith('https://www.google.com/') ? undefined : preview.favicon;

  const domain = (() => {
    try {
      return new URL(preview.url).hostname.replace('www.', '');
    } catch {
      return preview.url;
    }
  })();

  if (compact) {
    // Used inside message bubbles
    return (
      <a
        href={preview.url}
        target="_blank"
        rel="noopener noreferrer"
        className="block mt-2 rounded-xl overflow-hidden hover:border-[#d3d4ce] transition-colors lg-card"
        onClick={(e) => e.stopPropagation()}
      >
        {preview.image && !imageError && (
          <div className="relative w-full h-32 lg-recessed">
            <img decoding="async" loading="lazy"
              src={preview.image}
              alt={preview.title || t("Link preview")}
              className="w-full h-full object-cover"
              onError={() => setImageError(true)}
            />
          </div>
        )}
        <div className="p-2.5">
          <div className="flex items-center gap-1.5 mb-1">
            {icon && (
              <img decoding="async" loading="lazy" src={icon} alt="" className="w-3 h-3 rounded-full" />
            )}
            <span className="text-[12px] text-[#626554]">{domain}</span>
          </div>
          {preview.title && (
            <p className="text-[14px] font-medium text-[#141900] leading-snug line-clamp-2">{preview.title}</p>
          )}
          {preview.description && (
            <p className="text-[13px] text-[#626554] mt-0.5 leading-snug line-clamp-2">{preview.description}</p>
          )}
        </div>
      </a>
    );
  }

  // Full card in compose input area
  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: 8 }}
      className="mx-3 mb-2 rounded-2xl overflow-hidden lg-card flex"
    >
      {preview.image && !imageError && (
        <div className="w-20 h-20 shrink-0 bg-black/5">
          <img decoding="async" loading="lazy"
            src={preview.image}
            alt={preview.title || ''}
            className="w-full h-full object-cover"
            onError={() => setImageError(true)}
          />
        </div>
      )}
      <div className="flex-1 p-3 min-w-0">
        <div className="flex items-center gap-1 mb-1">
          {icon && (
            <img decoding="async" loading="lazy" src={icon} alt="" className="w-3 h-3 rounded-sm" />
          )}
          <span className="text-[12px] text-[#626554] truncate">{domain}</span>
        </div>
        {preview.title && (
          <p className="text-[14px] font-medium text-[#141900] leading-snug line-clamp-1">{preview.title}</p>
        )}
        {preview.description && (
          <p className="text-[13px] text-[#626554] leading-snug line-clamp-2 mt-0.5">{preview.description}</p>
        )}
      </div>
      {onDismiss && (
        <button
          onClick={onDismiss}
          className="shrink-0 w-10 flex items-center justify-center hover:bg-black/5 transition-colors"
        >
          <X size={14} className="text-[#626554]" />
        </button>
      )}
    </motion.div>
  );
}

// ─── Link Detector (finds first URL in text) ─────────────────────────────────
export function extractFirstUrl(text: string): string | null {
  // A GIF or an attachment that brings an address: not a link that somebody has written for the other to open.
  if (/^\s*\[(?:GIF\]|ATTACHMENT:)/i.test(text)) return null;
  const match = text.match(/https?:\/\/[^\s]+/);
  // Design 097: a link to a message of this app gets no preview, so its id never reaches our server.
  return match && !isMessageLink(match[0]) ? match[0] : null;
}

// ─── Local Preview Cache (avoid refetching same URL) ─────────────────────────
const previewCache = new Map<string, LinkPreviewData | null>();
const MAX_CACHE_SIZE = 50;

/**
 * The setting link_previews (Privacy › Link previews, design 096), as this device mirrors it
 * (lib/chat/link-previews.ts). Follows a change made in Settings or on another device at once.
 */
export function useLinkPreviewsEnabled(): boolean {
  const [on, setOn] = useState(() => linkPreviewsEnabled());
  useEffect(() => {
    const read = () => setOn(linkPreviewsEnabled());
    window.addEventListener(LINK_PREVIEWS_EVENT, read);
    window.addEventListener('storage', read);
    return () => {
      window.removeEventListener(LINK_PREVIEWS_EVENT, read);
      window.removeEventListener('storage', read);
    };
  }, []);
  return on;
}

export function useLinkPreview(rawUrl: string | null): {
  preview: LinkPreviewData | null;
  loading: boolean;
} {
  const [preview, setPreview] = useState<LinkPreviewData | null>(null);
  const [loading, setLoading] = useState(false);
  const abortRef = useRef<AbortController | null>(null);
  // With link_previews off nothing is asked of /api/link-preview, so no picture or icon is loaded
  // from the linked site either: the link stays text.
  const enabled = useLinkPreviewsEnabled();
  const url = enabled ? rawUrl : null;

  useEffect(() => {
    if (!url) {
      setPreview(null);
      setLoading(false);
      return;
    }

    if (previewCache.has(url)) {
      setPreview(previewCache.get(url) ?? null);
      setLoading(false);
      return;
    }

    abortRef.current?.abort();
    const ctrl = new AbortController();
    abortRef.current = ctrl;
    setLoading(true);

    (async () => {
      try {
        const res = await fetch(`/api/link-preview?url=${encodeURIComponent(url)}`, {
          signal: ctrl.signal,
          cache: 'force-cache',
        });
        if (!res.ok) throw new Error('bad response');
        const data: LinkPreviewData = await res.json();

        // LRU Eviction Policy
        if (previewCache.size >= MAX_CACHE_SIZE) {
          const firstKey = previewCache.keys().next().value;
          if (firstKey) previewCache.delete(firstKey);
        }
        
        previewCache.set(url, data);
        setPreview(data);
      } catch (e: any) {
        if (e?.name !== 'AbortError') {
          if (previewCache.size >= MAX_CACHE_SIZE) {
            const firstKey = previewCache.keys().next().value;
            if (firstKey) previewCache.delete(firstKey);
          }
          previewCache.set(url, null); // cache negative to avoid re-fetching
          setPreview(null);
        }
      } finally {
        setLoading(false);
      }
    })();

    return () => ctrl.abort();
  }, [url]);

  return { preview, loading };
}

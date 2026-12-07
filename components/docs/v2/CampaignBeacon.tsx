'use client';

/**
 * Documentation pages do not count visits for the live map. When one is opened from one of our
 * outreach links (lib/stats/campaign.ts), this reports that arrival once per page load: campaign,
 * source and `page: "docs"`, nothing else. Without such a link it sends nothing. Stores nothing.
 */
import { useEffect } from 'react';
import { campaignFields } from '@/lib/stats/campaign';

let sent = false;

export function CampaignBeacon() {
  useEffect(() => {
    if (sent) return;
    let fields: ReturnType<typeof campaignFields> = {};
    try { fields = campaignFields(window.location.search, window.location.pathname); } catch { return; }
    if (!fields.campaign) return;
    sent = true;
    fetch('/api/stats/visit', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ...fields, page: 'docs' }),
      keepalive: true,
    }).catch(() => {});
  }, []);
  return null;
}

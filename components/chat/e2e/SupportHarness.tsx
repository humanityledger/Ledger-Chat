'use client';
/**
 * Test-only (16 Dec 2026, docs/plan/PROMPT_MODERACION_Y_SOPORTE.md §6): Support and the operator panel
 * mounted alone, so Playwright can photograph them at every screen size with the API answered by the
 * test (page.route), without a session or a database. Reachable only in builds with
 * NEXT_PUBLIC_E2E_HARNESS=1:
 *   /chat?e2e=support (&category=appeal&community=<id>)   SupportCenter
 *   /chat?e2e=support&category=bug                       Report a problem (designs 282 and 289)
 *   /chat?e2e=operator                                   OperatorPanel
 */
import React, { Suspense } from 'react';
import { SupportCenter } from '@/components/support/SupportCenter';
import { OperatorPanel } from '@/components/operator/OperatorPanel';

export default function SupportHarness({ view }: { view: 'support' | 'operator' }) {
  return view === 'operator' ? <OperatorPanel /> : <Suspense fallback={null}><SupportCenter /></Suspense>;
}

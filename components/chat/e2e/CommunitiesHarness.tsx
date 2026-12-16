'use client';
/**
 * Test-only: creating a community and asking to join one, from fixtures (designs 119, 130, 131 and
 * 134). Mounts the real pieces: CreateCommunitySheet on each of its two steps, Manage › Channels
 * (CommunityManage with a fixture fetch) and the "Request sent" sheet. No network, wallet or XMTP
 * client: nothing can be created from here (the sheet's Create waits for a client that never comes).
 *
 * Reachable only in builds with NEXT_PUBLIC_E2E_HARNESS=1:
 *   /chat?e2e=communities                        step 1 of 2: name, description, who can join (119)
 *   /chat?e2e=communities&view=create-channels   step 2 of 2: the first channel and the welcome (131)
 *   /chat?e2e=communities&view=channels          Manage › Channels with "New channel" (130)
 *   /chat?e2e=communities&view=request-sent      after an invite link that needs approval (134)
 * scripts/ui/screenshots.mjs captures each at 390×844, 412×915 and 1440×900, light and dark.
 */
import React, { useMemo } from 'react';
import { CreateCommunitySheet } from '@/components/communities/CreateCommunitySheet';
import { CommunityManage } from '@/components/communities/CommunityManage';
import { JoinRequestSentSheet } from '@/components/communities/JoinRequestSentSheet';
import { HARNESS_ME } from './chatFixtures';
import { FIXTURE_COMMUNITY, FIXTURE_COMMUNITY_NAME, fixtureFetch, harnessCommunityView } from './communityFixtures';

const noop = () => undefined;

export default function CommunitiesHarness() {
  const view = useMemo(() => harnessCommunityView(typeof window !== 'undefined' ? new URLSearchParams(window.location.search).get('view') : null), []);
  return (
    <div className="min-h-[100dvh] w-full" style={{ background: 'var(--ld-canvas)' }} data-harness-ready="true" data-harness-view={view}>
      {view === 'channels' && (
        <div className="mx-auto w-full max-w-[720px] min-h-[100dvh] flex flex-col">
          <CommunityManage communityId={FIXTURE_COMMUNITY.id} myAddress={HARNESS_ME} onBack={noop} onGone={noop} fetchImpl={fixtureFetch} initialView="channels" onOpenChannel={noop} />
        </div>
      )}
      {(view === 'create' || view === 'create-channels') && (
        <CreateCommunitySheet
          getClient={() => null}
          onClose={noop}
          onOpen={noop}
          initialStep={view === 'create' ? 'basics' : 'channels'}
          initialName={FIXTURE_COMMUNITY_NAME}
        />
      )}
      {view === 'request-sent' && <JoinRequestSentSheet name={FIXTURE_COMMUNITY_NAME} onClose={noop} />}
    </div>
  );
}

'use client';
/**
 * Test-only: creating a community, asking to join one and managing one, from fixtures (designs 119,
 * 130, 131 and 134; 120, 121, 128 and 143). Mounts the real pieces: CreateCommunitySheet on each of its two steps, Manage › Channels
 * (CommunityManage with a fixture fetch) and the "Request sent" sheet. No network, wallet or XMTP
 * client: nothing can be created from here (the sheet's Create waits for a client that never comes).
 *
 * Reachable only in builds with NEXT_PUBLIC_E2E_HARNESS=1:
 *   /chat?e2e=communities                        step 1 of 2: name, description, who can join (119)
 *   /chat?e2e=communities&view=create-channels   step 2 of 2: the first channel and the welcome (131)
 *   /chat?e2e=communities&view=channels          Manage › Channels with "New channel" (130)
 *   /chat?e2e=communities&view=request-sent      after an invite link that needs approval (134)
 *   /chat?e2e=communities&view=manage            Manage: the rows in groups, your role, a request waiting (120)
 *   /chat?e2e=communities&view=reader            a channel: its name as the title, the pinned bar, posts (124, 127, 145)
 *   /chat?e2e=communities&view=open              an open (public, not encrypted) community; view=open-privacy its privacy row
 *   /chat?e2e=communities&view=members           Manage › Members: sections, search and what each role can do (121, 143)
 *   /chat?e2e=communities&view=member            a member's profile, seen by the owner (128)
 *   /chat?e2e=communities&view=invites           Invitations: community links received in chats (142)
 * scripts/ui/screenshots.mjs captures each at 390×844, 412×915 and 1440×900, light and dark.
 */
import React, { useMemo } from 'react';
import { CreateCommunitySheet } from '@/components/communities/CreateCommunitySheet';
import { CommunityManage } from '@/components/communities/CommunityManage';
import { CommunityReader } from '@/components/communities/CommunityReader';
import { JoinRequestSentSheet } from '@/components/communities/JoinRequestSentSheet';
import { MemberSheet } from '@/components/communities/MemberSheet';
import { ReceivedInvitesSheet } from '@/components/communities/ReceivedInvitesSheet';
import { setPeerProfile } from '@/lib/chat/peerProfiles';
import { HARNESS_ME } from './chatFixtures';
import { FIXTURE_COMMUNITY, FIXTURE_COMMUNITY_NAME, FIXTURE_MEMBER_ADDRESS, FIXTURE_MEMBERS, FIXTURE_RECEIVED_INVITES, fixtureFetch, harnessCommunityView, openFixtureFetch, OPEN_FIXTURE_ID, rulesFixtureFetch } from './communityFixtures';

const noop = () => undefined;

export default function CommunitiesHarness() {
  const view = useMemo(() => harnessCommunityView(typeof window !== 'undefined' ? new URLSearchParams(window.location.search).get('view') : null), []);
  return (
    // A fixed height, so Manage's own scroller works as it does inside the app's pane.
    <div className="h-[100dvh] w-full flex flex-col overflow-hidden" style={{ background: 'var(--ld-canvas)' }} data-harness-ready="true" data-harness-view={view}>
      {(view === 'channels' || view === 'manage' || view === 'members') && (
        <div className="mx-auto w-full max-w-[720px] flex-1 min-h-0 flex flex-col">
          <CommunityManage communityId={FIXTURE_COMMUNITY.id} myAddress={HARNESS_ME} onBack={noop} onGone={noop} fetchImpl={fixtureFetch} initialView={view === 'manage' ? 'rows' : view} onOpenChannel={noop} />
        </div>
      )}
      {view === 'reader' && (
        <div className="h-[100dvh] flex flex-col">
          <CommunityReader communityId={FIXTURE_COMMUNITY.id} myAddress={HARNESS_ME} onBack={noop} onManage={noop} fetchImpl={fixtureFetch} />
        </div>
      )}
      {view === 'open' && (
        <div className="h-[100dvh] flex flex-col">
          <CommunityReader communityId={OPEN_FIXTURE_ID} myAddress={HARNESS_ME} onBack={noop} onManage={noop} fetchImpl={openFixtureFetch} />
        </div>
      )}
      {view === 'open-privacy' && (
        <div className="mx-auto w-full max-w-[720px] flex-1 min-h-0 flex flex-col">
          <CommunityManage communityId={OPEN_FIXTURE_ID} myAddress={HARNESS_ME} onBack={noop} onGone={noop} fetchImpl={openFixtureFetch} initialView="privacy" onOpenChannel={noop} />
        </div>
      )}
      {view === 'rules' && (
        // Design 135: Manage › Rules of the open community, read by its owner (the editor shows too).
        <div className="mx-auto w-full max-w-[720px] flex-1 min-h-0 flex flex-col">
          <CommunityManage communityId={OPEN_FIXTURE_ID} myAddress={HARNESS_ME} onBack={noop} onGone={noop} fetchImpl={rulesFixtureFetch} initialView="rules" onOpenChannel={noop} />
        </div>
      )}
      {view === 'member' && (
        <MemberSheet
          people={{ communityId: FIXTURE_COMMUNITY.id, ownerAddress: HARNESS_ME, members: FIXTURE_MEMBERS }}
          address={FIXTURE_MEMBER_ADDRESS}
          me={HARNESS_ME}
          communityName={FIXTURE_COMMUNITY_NAME}
          onClose={noop}
          onMessage={noop}
          onPay={noop}
        />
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
      {view === 'invites' && <InvitesView />}
    </div>
  );
}

function InvitesView() {
  const invites = useMemo(() => FIXTURE_RECEIVED_INVITES.map(({ code, from, at, name }) => {
    setPeerProfile(from, { displayName: name });
    return { code, from, at };
  }), []);
  return <ReceivedInvitesSheet open myAddress={HARNESS_ME} invites={invites} onRemove={noop} onClose={noop} />;
}

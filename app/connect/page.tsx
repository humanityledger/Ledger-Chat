import { cookies } from 'next/headers';
import { ConnectEntry } from '@/components/connect/ConnectEntry';

/** Somebody who may be signed in already is on the way to the chat: the buttons to sign in are not shown to them. */
export default async function Page() {
  return <ConnectEntry signedIn={(await cookies()).has('hl_session')} />;
}

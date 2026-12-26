import { cookies, headers } from 'next/headers';
import { ConnectEntry } from '@/components/connect/ConnectEntry';
import { FIRST_PRESS_SCRIPT } from '@/lib/connect/first-press-script';

/** Somebody who may be signed in already is on the way to the chat: the buttons to sign in are not shown to them. */
export default async function Page() {
  const signedIn = (await cookies()).has('hl_session'), nonce = (await headers()).get('x-nonce') || '';
  return (
    <>
      {/* Before the buttons, so that no press comes before it. */}
      {signedIn ? null : <script nonce={nonce} suppressHydrationWarning dangerouslySetInnerHTML={{ __html: FIRST_PRESS_SCRIPT }} />}
      <ConnectEntry signedIn={signedIn} />
    </>
  );
}

/** The app's call to DELETE /api/user/account (design 020), with the outcome the screens show. */
import { DELETE_CONFIRMATION } from '@/lib/account/deletion';

export type DeleteAccountOutcome = 'deleted' | 'failed' | 'rate_limited' | 'signed_out';

export async function requestAccountDeletion(fetchImpl: typeof fetch = fetch): Promise<DeleteAccountOutcome> {
  try {
    const res = await fetchImpl('/api/user/account', {
      method: 'DELETE',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'same-origin',
      body: JSON.stringify({ confirm: DELETE_CONFIRMATION }),
    });
    if (res.ok) return 'deleted';
    if (res.status === 401 || res.status === 403) return 'signed_out';
    if (res.status === 429) return 'rate_limited';
    return 'failed';
  } catch {
    return 'failed';
  }
}

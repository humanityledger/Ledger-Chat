/**
 * npm run blind:server                 one of the two servers of the blind mailboxes (docs/research/BLIND_MAILBOXES.md)
 *
 *   BLIND_ROLE=lead|second  BLIND_SYNC_KEY=<32 or more characters, the same in both>  BLIND_SECOND_URL=<lead only>
 *   BLIND_BITS=10 (1,024 boxes, 256 people)  BLIND_ORIGINS=https://ledgerchat.org  PORT=8790
 *
 * Both servers in the same hands is a laboratory, never a promise of privacy.
 */
import { PLACES, serve } from '../../lib/blind/serve';

const role = process.env.BLIND_ROLE;
if (role !== 'lead' && role !== 'second') { console.error('BLIND_ROLE is lead or second'); process.exit(1); }
if (role === 'lead' && !process.env.BLIND_SECOND_URL) { console.error('the lead needs BLIND_SECOND_URL'); process.exit(1); }
const bits = Number(process.env.BLIND_BITS ?? 10);
const port = Number(process.env.PORT ?? 8790);
const { server } = serve({
  role, bits, syncKey: process.env.BLIND_SYNC_KEY ?? '', secondUrl: role === 'lead' ? process.env.BLIND_SECOND_URL : undefined,
  origins: (process.env.BLIND_ORIGINS ?? '').split(',').map((s) => s.trim()).filter(Boolean),
});
server.listen(port, () => console.log(`blind mailboxes, ${role}: port ${port}, room for ${PLACES(bits)} people`));

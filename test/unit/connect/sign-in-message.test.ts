/** The sentence that signs a person in: the one `siwe` wrote, letter by letter, now without `ethers` in the page (26 Dec 2026). */
import { execFileSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { generateNonce, SiweMessage } from 'siwe';
import { getAddress } from 'viem';
import { generatePrivateKey, privateKeyToAccount } from 'viem/accounts';
import { describe, expect, it } from 'vitest';
import { signInTime } from '@/lib/auth/signInTime';
import { keyResource } from '@/lib/g8/signInKey';
import { signInMessage, type SignInFields } from '@/lib/connect/sign-in-message';

const before = (f: SignInFields) => new SiweMessage({ ...f, chainId: f.chainId ?? 1, statement: 'Sign in to Ledger Chat.', version: '1' }).prepareMessage();
const fields = (over: Partial<SignInFields> = {}): SignInFields => ({ domain: 'ledgerchat.org', uri: 'https://ledgerchat.org', address: getAddress(`0x${randomBytes(20).toString('hex')}`), nonce: generateNonce(), issuedAt: signInTime(null), ...over });

describe('the sign-in message', () => {
  it('is the same as before, for any account, nonce, time, network and place', () => {
    for (let i = 0; i < 300; i++) { const f = fields({ issuedAt: new Date(1.7e12 + i * 7_654_321_987).toISOString() }); expect(signInMessage(f)).toBe(before(f)); }
    for (const chainId of [1, 10, 56, 137, 8453, 42161, 11155111]) { const f = fields({ chainId }); expect(signInMessage(f)).toBe(before(f)); }
    for (const [domain, uri] of [['localhost', 'http://localhost:3100'], ['www.ledgerchat.org', 'https://www.ledgerchat.org'], ['127.0.0.1', 'http://127.0.0.1:3000'], ['ledger-chat-pr-12.up.railway.app', 'https://ledger-chat-pr-12.up.railway.app']]) { const f = fields({ domain, uri }); expect(signInMessage(f)).toBe(before(f)); }
  });
  it('with the server\'s time, as the page has it', () => {
    const f = fields({ issuedAt: signInTime({ get: () => 'Sat, 26 Dec 2026 14:25:29 GMT' }) }); expect(signInMessage(f)).toBe(before(f));
  });
  it('and with the post-quantum key it names', async () => {
    const f = fields({ resources: [await keyResource(randomBytes(1952))] }); expect(signInMessage(f)).toBe(before(f)); expect(signInMessage(f)).toContain(`\nResources:\n- ${f.resources![0]}`);
    expect(signInMessage(fields({ resources: [] }))).not.toContain('Resources');
  });
  it('the server reads it and accepts the signature', async () => {
    const who = privateKeyToAccount(generatePrivateKey()), f = fields({ address: who.address }), message = signInMessage(f);
    const read = new SiweMessage(message);
    expect({ domain: read.domain, address: read.address, uri: read.uri, nonce: read.nonce, issuedAt: read.issuedAt, chainId: read.chainId, statement: read.statement, version: read.version }).toEqual({ ...f, chainId: 1, statement: 'Sign in to Ledger Chat.', version: '1' });
    expect((await read.verify({ signature: await who.signMessage({ message }), nonce: f.nonce, domain: f.domain })).success).toBe(true);
  });
  it('refuses to write one with a broken nonce or a line of its own', () => {
    for (const bad of [{ nonce: 'short' }, { nonce: 'with a space' }, { uri: 'no uri' }, { domain: 'a\nb' }, { address: '0x12' }]) expect(() => signInMessage(fields(bad))).toThrow();
  });
  it('no page brings `siwe`, nor `ethers` before it is needed', () => {
    const files = (what: string) => execFileSync('git', ['grep', '-l', '-E', what, '--', 'app', 'components', 'hooks', 'lib', 'config', ':!app/api'], { encoding: 'utf8' }).trim().split('\n');
    expect(() => files(`from ['"]siwe['"]`)).toThrow(); // git grep finds none
    // Servers' files, and one that the store of old wallets downloads when somebody uses theirs.
    expect(files(`^import \\{[^}]*\\} from ['"]ethers['"]`)).toEqual(['lib/blockchain/AnalyticsService.ts', 'lib/blockchain/BlockchainService.ts', 'lib/blockchain/EtherscanPortfolioService.ts', 'lib/blockchain/PortfolioService.ts', 'lib/blockchain/ResilientProvider.ts', 'lib/etherscan-api.ts', 'lib/services/SearchAnalyticsService.ts', 'lib/tx-manager.ts']);
  });
});

/**
 * 13 Dec 2026: the USDC logo across the whole private wallet, sharp on iPhone, Android and desktop.
 * USDC and cUSDC show it (cUSDC with the lock); the activity history, the receiver deposits, the
 * withdraw asset picker and its amount field used to show the symbol as text only.
 */
import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { activitySymbol } from '@/components/zk/wallet/walletLogic';

const read = (p: string) => fs.readFileSync(p, 'utf8');

describe('USDC logo files', () => {
  it('every size is served as lossless WebP, with PNG for browsers without WebP', () => {
    for (const s of [64, 128, 256, 512]) {
      const buf = fs.readFileSync(path.join('public/tokens', `usdc-${s}.webp`));
      expect(buf.subarray(0, 4).toString()).toBe('RIFF');
      expect(buf.subarray(12, 16).toString()).toBe('VP8L'); // lossless: flat colours and sharp edges stay exact
    }
    for (const s of [256, 512]) {
      const buf = fs.readFileSync(path.join('public/tokens', `usdc-${s}.png`));
      expect(buf.subarray(1, 4).toString()).toBe('PNG');
      expect(buf.readUInt32BE(16)).toBe(s);
      expect(buf.readUInt32BE(20)).toBe(s);
    }
  });

  it('TokenLogo picks the size for the pixel density and falls back to PNG', () => {
    const logo = read('components/tokens/TokenLogo.tsx');
    expect(logo).toContain('<source\n          type="image/webp"');
    expect(logo).toContain('/tokens/usdc-64.webp 64w, /tokens/usdc-128.webp 128w, /tokens/usdc-256.webp 256w, /tokens/usdc-512.webp 512w');
    expect(logo).toContain('src="/tokens/usdc-256.png"');
    expect(logo).toMatch(/sizes=\{`\$\{size\}px`\}/);
  });
});

describe('the logo everywhere in the private wallet', () => {
  it('activity rows carry the token they moved', () => {
    const act = read('components/zk/wallet/WalletActivity.tsx');
    expect(act).toMatch(/const sym = activitySymbol\(a\);/);
    expect(act).toMatch(/\{hasUsdcMark\(sym\) && \([\s\S]*?<TokenLogo symbol=\{sym!\} size=\{17\} bare \/>/);
    expect(activitySymbol({ id: '1', kind: 'send', status: 'settled', createdAt: 0 } as never)).toBeNull();
  });

  it('receiver deposits, the withdraw asset picker and its amount field show it', () => {
    const rc = read('components/zk/wallet/ReceiversCard.tsx');
    expect((rc.match(/\{a && hasUsdcMark\(a\.symbol\) && <TokenLogo symbol=\{a\.symbol\} size=\{32\} \/>\}/g) ?? []).length).toBe(2);
    expect(rc).toMatch(/\{hasUsdcMark\(a\.symbol\) && <TokenLogo symbol=\{a\.symbol\} size=\{28\} \/>\}/);
    expect(rc).toMatch(/\{hasUsdcMark\(asset\.symbol\) && <TokenLogo symbol=\{asset\.symbol\} size=\{22\} \/>\}/);
  });

  it('the places that already had it keep it: balance card, balances, token chips, send, shield, progress', () => {
    expect(read('components/zk/wallet/WalletUI.tsx')).toMatch(/if \(hasUsdcMark\(symbol\)\) return <TokenLogo/);
    expect(read('components/zk/wallet/WalletCard.tsx')).toMatch(/<TokenLogo symbol=\{p\.symbol\} size=\{34\}/);
    expect(read('components/zk/ZkWalletPanel.tsx')).toMatch(/<TokenMark symbol=\{b\.symbol\} size=\{32\} \/>/);
    expect(read('components/zk/PaymentProgress.tsx')).toMatch(/<TokenLogo symbol=\{p\.symbol\} size=\{30\}/);
  });
});

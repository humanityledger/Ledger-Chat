/** Design 136: removing a member from a community asks first, in the app's dialog. */
import fs from 'node:fs';

const read = (p: string) => fs.readFileSync(p, 'utf8');

describe('remove a member asks first', () => {
  it('community management: Remove opens the dialog; the DELETE runs on confirm', () => {
    const src = read('components/communities/CommunityManage.tsx');
    expect(src).toContain('onClick={() => setRemoving({ address: a, name: nameFor?.(a) || short(a) })}>');
    const dlg = src.slice(src.indexOf('<ConfirmDialog'), src.indexOf('<ConfirmDialog') + 1200);
    expect(dlg).toContain("call('DELETE', { walletAddress: r.address }");
  });
  it('member sheet: no native window.confirm', () => {
    const src = read('components/communities/MemberSheet.tsx');
    expect(src).not.toContain('window.confirm');
    expect(src).toContain("onConfirm={() => { setAskRemove(false); void call('DELETE', { walletAddress: a }, t('Member removed')); }}");
  });
});

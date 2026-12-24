/**
 * Designs 162 (video call), 165 (call settings) and 176 (low quality), wave 42.
 * Only what the code does: the video call's top bar says how long, that the call is encrypted
 * (DTLS-SRTP) and the connection in words; the self view says whose picture it is; a weak voice
 * call says so in words above the person, with no delay or loss figures (159 and 181 are blocked);
 * Settings › Calls names the relay switch as the board does and says where the in-call choices are.
 */
import fs from 'node:fs';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { AudioCallStage } from '@/components/chat/call/CallScreens';
import { SelfView } from '@/components/chat/call/CallChrome';
import { I18nProvider } from '@/lib/i18n/client';

const read = (p: string) => fs.readFileSync(p, 'utf8');
const code = (p: string) => read(p).replace(/\/\*[\s\S]*?\*\/|\{\/\*[\s\S]*?\*\/\}|\/\/.*$/gm, '');
const dicts = ['es', 'de', 'ru', 'zh'].map((l) => [l, JSON.parse(read(`lib/i18n/messages/${l}.json`)) as Record<string, string>] as const);
const es = dicts[0][1];

const WEAK = 'Weak connection: the sound may cut out.';
const IN_CALL = 'During a call, More › Call settings has noise suppression, data saver for video and, where the browser allows it, where you hear the call.';
const NEW_KEYS = [WEAK, 'Low quality', 'Good quality', 'Always through the relay', 'Hides your IP address from the other person; a little more delay', IN_CALL];

const stage = (props: Partial<React.ComponentProps<typeof AudioCallStage>>, messages?: Record<string, string>) => {
  const el = React.createElement(AudioCallStage, { peerName: 'Sara Ruiz', peerAddress: null, connected: true, startedAt: Date.now() - 768_000, ...props });
  return renderToStaticMarkup(messages ? React.createElement(I18nProvider, { locale: 'es', messages, children: el }) : el);
};

const chat = code('components/terminal/LedgerChatV2.tsx');
const topBar = chat.slice(chat.indexOf('data-testid="call-video-meta"') - 400, chat.indexOf('data-testid="call-video-quality"') + 900);
const settings = code('components/chat/LedgerSettingsFull.tsx');
const calls = settings.slice(settings.indexOf("{activeTab === 'calls' && ("), settings.indexOf("{activeTab === 'storage' && ("));

describe('low quality in a voice call (176)', () => {
  it('a weak connection shows a note in words above the person and the status "Low quality" with its icon', () => {
    const html = stage({ poorConnection: true });
    expect(html).toContain('data-testid="call-weak-note"');
    expect(html).toContain(WEAK);
    expect(html).toContain('Low quality');
    expect(html).not.toContain('>Weak connection<');
    // Icon and word: the warning triangle sits in the status, never a coloured dot alone.
    expect(html).toMatch(/lucide-triangle-alert|lucide-alert-triangle/);
  });

  it('no figures: no delay, no loss, no "ms" or "%"', () => {
    const text = stage({ poorConnection: true }).replace(/<[^>]*>/g, ' ');
    expect(text).not.toMatch(/\d+\s?ms\b|\d+\s?%/);
    expect(code('components/chat/call/CallScreens.tsx')).not.toMatch(/rttMs|packetLoss|jitter/);
  });

  it('no note while connecting, while reconnecting, or on a good connection', () => {
    expect(stage({ poorConnection: true, connected: false })).not.toContain('call-weak-note');
    expect(stage({ poorConnection: true, reconnecting: true })).not.toContain('call-weak-note');
    expect(stage({ poorConnection: true, reconnecting: true })).toContain('Reconnecting');
    expect(stage({})).not.toContain('call-weak-note');
    expect(stage({})).toContain('Connected');
  });

  it('reads in Spanish from the dictionary', () => {
    const html = stage({ poorConnection: true }, es);
    expect(html).toContain('Conexión débil: el sonido puede cortarse.');
    expect(html).toContain('Calidad baja');
  });

  it('the note is an ld-note placed under the top bar; nothing in it loops', () => {
    const css = read('components/chat/call/CallScreens.module.css');
    const rule = css.slice(css.indexOf('.weakNote {'), css.indexOf('.weakNoteIcon'));
    expect(rule).toContain('position: absolute');
    expect(rule).not.toMatch(/animation|infinite/);
    expect(code('components/chat/call/CallScreens.tsx')).toContain('className={`ld-note ${s.weakNote} ${noteLow ? s.weakNoteLow : \'\'}`}');
  });
});

describe('video call (162)', () => {
  it('the top bar says how long, that the call is encrypted, and the connection in words', () => {
    expect(topBar).toMatch(/<span className="tabular-nums"><CallClock startedAt=\{callStartedAt\} \/><\/span>/);
    expect(topBar).toMatch(/<Lock size=\{13\}[^>]*aria-hidden="true" \/>\s*<span>\{tr\("Encrypted call"\)\}<\/span>/);
    expect(topBar).toMatch(/role="status"[^>]*data-testid="call-video-quality"/);
    expect(topBar).toMatch(/<Wifi [^>]*\/>\{tr\("Reconnecting…"\)\}/);
    expect(topBar).toMatch(/<AlertTriangle [^>]*\/>\{tr\("Low quality"\)\}/);
    expect(topBar).toMatch(/<Check [^>]*\/>\{tr\("Good quality"\)\}/);
  });

  it('the floating notices over the video show only while the top bar is hidden, so the state shows once', () => {
    const gated = chat.match(/callType === 'video' && remoteVideoOn && !\(!!remoteStream && callChrome\.shown\) && \(/g) || [];
    expect(gated.length).toBe(2);
  });

  it('the self view says whose picture it is, and keeps its spoken label', () => {
    expect(chat).toMatch(/caption=\{callViewsSwapped \? \(callPeer \? getDisplayName\(callPeer\) : tr\("Your contact"\)\) : pictureHeld && !isCamOff \? tr\("Paused"\) : tr\("You"\)\}/);
    const html = renderToStaticMarkup(
      React.createElement(SelfView, { corner: 'tr', onCorner: () => {}, label: 'Your camera. Tap to swap, drag to move', caption: 'You', children: React.createElement('div') }),
    );
    expect(html).toContain('aria-label="Your camera. Tap to swap, drag to move"');
    expect(html).toMatch(/<span class="[^"]*pipTag[^"]*" aria-hidden="true">You<\/span>/);
    expect(renderToStaticMarkup(React.createElement(SelfView, { corner: 'tr', onCorner: () => {}, label: 'x', children: React.createElement('div') }))).not.toContain('pipTag');
  });

  it('switch camera and share screen stay where they were (self view and More): nothing only on hover', () => {
    expect(chat).toContain("key: 'share'");
    expect(chat).toContain("key: 'flip'");
    expect(read('components/chat/call/CallChrome.module.css')).not.toMatch(/\.pip:hover[^{]*\{[^}]*opacity/);
  });
});

describe('call settings (165)', () => {
  it('"Network" holds the relay switch, the same webrtc_ip_masking setting as before', () => {
    expect(calls).toContain('<Group title={tr("Network")}');
    expect(calls).toContain('label={tr("Always through the relay")}');
    expect(calls).toContain('sublabel={tr("Hides your IP address from the other person; a little more delay")}');
    expect(calls).toContain("onToggle={v => updateSetting('webrtc_ip_masking', v)}");
    // The footer still says the truth about the TURN relay.
    expect(calls).toContain('IP masking uses a TURN relay when one is configured on the server.');
    // L04 (covers B23): the policy is taken from the setting when PeerJS is built.
    expect(chat).toMatch(/iceTransportPolicy: icePolicy as RTCIceTransportPolicy,/);
    expect(chat).toMatch(/const ipMaskingOn = !!\(ledgerSettings as any\)\?\.webrtc_ip_masking;/);
  });

  it('says where the in-call choices are, and each one exists in the call\'s settings', () => {
    expect(calls).toContain('data-testid="calls-in-call-note"');
    expect(calls).toContain(`{tr("${IN_CALL}")}`);
    expect(chat).toContain("title: tr(\"Call settings\")");
    expect(chat).toContain('title: tr("Noise suppression")');
    expect(chat).toContain('title: tr("Data saver")');
    expect(chat).toContain('title: tr("Audio output")');
  });

  it('nothing the code does not have: no "who can call you" choice and no relay name', () => {
    expect(calls).not.toMatch(/Who can call you|Ledger Relay Europa/);
  });
});

describe('texts (wave 42)', () => {
  it('every new text is in es, de, ru and zh', () => {
    for (const [lang, d] of dicts) for (const k of NEW_KEYS) expect(d[k], `${lang}: ${k}`).toBeTruthy();
  });
});

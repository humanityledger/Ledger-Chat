'use client';

/**
 * Moment 4: the architecture, from the device to Ethereum, in two states the reader toggles.
 *
 *  - Today: the device in the centre; messages to XMTP; calls peer to peer, through TURN when a
 *    direct path is blocked; payments to Aztec, which settles on Ethereum; our server as a dashed
 *    box holding sessions, contacts, communities, Status and push.
 *  - With Ledger Relay (in design): the dashed box splits into data moved onto the device and
 *    relays that anyone can run; the goal sentence shows only here, marked as the goal.
 *
 *  - Both states (29 Nov 2026): ZKPassport on the phone makes the one proof of sign-up; the device
 *    sends it on and our server checks it, keeping two keyed fingerprints.
 *
 * Hover or tap a box, or use the buttons under the diagram (the keyboard path), to read one
 * sentence about it and what it can see. Hand-built SVG; motion is opacity and transform only.
 */
import React from 'react';
import s from './site.module.css';
import { useT } from '@/lib/i18n/client';
import { chatWithoutDocument } from '@/lib/access/chat-without-document';

type NodeId = 'device' | 'xmtp' | 'peer' | 'turn' | 'aztec' | 'ethereum' | 'server' | 'onDevice' | 'relays' | 'zkpassport';
type Node = { name: string; text: string; sees: string };
type State = 'today' | 'relay';

const TODAY: NodeId[] = ['zkpassport', 'device', 'xmtp', 'peer', 'turn', 'aztec', 'ethereum', 'server'];
const RELAY: NodeId[] = ['zkpassport', 'device', 'xmtp', 'peer', 'relays', 'aztec', 'ethereum', 'onDevice'];

type Rect = { x: number; y: number; w: number; h: number };
type Edge = { d: string; kind: 'plain' | 'strong' | 'dash' | 'gold'; only?: State };
type Label = { x: number; y: number; text: string; anchor?: 'start' | 'middle' | 'end'; only?: State };
type Layout = { viewBox: string; nodes: Record<NodeId, Rect>; edges: Edge[]; labels: Label[] };

/** The second line(s) of each box, translated at render. */
const SUB: Record<NodeId, string[]> = {
  zkpassport: ['On your phone', 'Chip, face, one proof'],
  device: ['App, keys, prover', 'Decrypts and proves here'],
  xmtp: ['Relays ciphertext'],
  peer: ['Participant'],
  aztec: ['Proofs and notes'],
  ethereum: ['Settlement'],
  server: ['Sessions', 'Contacts', 'Communities, Status', 'Push'],
  turn: ['Encrypted stream'],
  onDevice: ['Contacts, communities,', 'Status, as MLS messages'],
  relays: ['Calls, files,', 'notifications'],
};

/**
 * Two drawings of one diagram. Wide: the device in the middle, the network to its right. Narrow
 * (phones): one column read top to bottom, the device's links running down the left edge; every
 * box is wide enough for its longest line in any language (German and Russian included).
 */
export const LAYOUTS: Record<'wide' | 'narrow', Layout> = {
  wide: {
    viewBox: '0 0 1000 460',
    nodes: {
      zkpassport: { x: 20, y: 30, w: 184, h: 92 }, device: { x: 290, y: 160, w: 210, h: 150 },
      xmtp: { x: 600, y: 36, w: 180, h: 62 }, peer: { x: 816, y: 204, w: 170, h: 64 },
      aztec: { x: 600, y: 372, w: 180, h: 62 }, ethereum: { x: 846, y: 372, w: 140, h: 62 },
      server: { x: 20, y: 170, w: 184, h: 132 }, turn: { x: 600, y: 204, w: 180, h: 64 },
      onDevice: { x: 290, y: 330, w: 210, h: 92 }, relays: { x: 600, y: 190, w: 180, h: 92 },
    },
    edges: [
      { d: 'M500 192 C552 192 548 67 600 67', kind: 'strong' },
      { d: 'M780 67 C860 67 901 118 901 204', kind: 'plain' },
      { d: 'M500 236 L600 236', kind: 'dash' },
      { d: 'M780 236 L816 236', kind: 'dash' },
      { d: 'M500 282 C612 338 812 338 901 268', kind: 'strong' },
      { d: 'M500 300 C556 300 548 403 600 403', kind: 'strong' },
      { d: 'M780 403 L846 403', kind: 'plain' },
      { d: 'M204 76 C256 76 250 168 290 176', kind: 'gold' },
      { d: 'M204 236 L290 236', kind: 'dash', only: 'today' },
    ],
    labels: [
      { x: 546, y: 104, text: 'MLS ciphertext', anchor: 'end' },
      { x: 550, y: 227, text: 'when blocked', anchor: 'middle' },
      { x: 689, y: 350, text: 'direct, DTLS-SRTP', anchor: 'middle' },
      { x: 534, y: 362, text: 'proof' },
      { x: 813, y: 394, text: 'settles', anchor: 'middle' },
      { x: 214, y: 138, text: 'one proof' },
    ],
  },
  narrow: {
    viewBox: '0 0 368 904',
    nodes: {
      zkpassport: { x: 44, y: 16, w: 300, h: 84 }, device: { x: 44, y: 132, w: 300, h: 100 },
      server: { x: 44, y: 264, w: 300, h: 128 }, onDevice: { x: 44, y: 264, w: 300, h: 92 },
      xmtp: { x: 44, y: 424, w: 300, h: 62 }, turn: { x: 44, y: 518, w: 300, h: 64 },
      relays: { x: 44, y: 510, w: 300, h: 92 }, peer: { x: 44, y: 634, w: 300, h: 64 },
      aztec: { x: 44, y: 730, w: 300, h: 62 }, ethereum: { x: 44, y: 824, w: 300, h: 62 },
    },
    edges: [
      { d: 'M194 100 L194 132', kind: 'gold' },
      { d: 'M44 190 C20 190 20 200 20 220 L20 445 C20 455 30 455 44 455', kind: 'strong' },
      { d: 'M20 220 L20 656 C20 666 30 666 44 666', kind: 'strong' },
      { d: 'M20 220 L20 751 C20 761 30 761 44 761', kind: 'strong' },
      { d: 'M44 214 C32 214 32 222 32 236 L32 540 C32 550 38 550 44 550', kind: 'dash' },
      { d: 'M194 582 L194 634', kind: 'dash' },
      { d: 'M344 455 C364 455 364 666 344 666', kind: 'plain' },
      { d: 'M194 792 L194 824', kind: 'plain' },
      { d: 'M194 232 L194 264', kind: 'dash', only: 'today' },
    ],
    labels: [
      { x: 206, y: 121, text: 'one proof' },
      { x: 56, y: 413, text: 'MLS ciphertext' },
      { x: 56, y: 506, text: 'when blocked' },
      { x: 56, y: 624, text: 'direct, DTLS-SRTP' },
      { x: 56, y: 719, text: 'proof' },
      { x: 206, y: 813, text: 'settles' },
    ],
  },
};

function Box({
  id, x, y, w, h, sub, kind, active, onPick, name,
}: {
  id: NodeId; x: number; y: number; w: number; h: number; sub: string[]; name: string;
  kind?: 'device' | 'server' | 'relay' | 'gold'; active: NodeId; onPick: (id: NodeId) => void;
}) {
  // A line longer than its box (a long word in some language) is drawn narrower to fit, measured
  // in the browser after layout; nothing ever spills over the box edge.
  const ref = React.useRef<SVGGElement>(null);
  const lines = sub.join('\n');
  React.useLayoutEffect(() => {
    const max = w - 28;
    const fit = () => ref.current?.querySelectorAll('text').forEach((el) => {
      el.removeAttribute('textLength'); el.removeAttribute('lengthAdjust');
      try { if (el.getComputedTextLength() > max) { el.setAttribute('textLength', String(max)); el.setAttribute('lengthAdjust', 'spacingAndGlyphs'); } } catch { /* not laid out */ }
    });
    fit();
    // The drawing that was hidden (display: none, length 0) is fitted when the width changes.
    window.addEventListener('resize', fit);
    return () => window.removeEventListener('resize', fit);
  }, [w, name, lines]);
  const cls = [s.node, kind === 'device' ? s.nodeDevice : '', kind === 'server' ? s.nodeServer : '', kind === 'relay' ? s.nodeRelay : '', kind === 'gold' ? s.nodeGold : ''].join(' ');
  return (
    <g ref={ref} className={cls} data-active={active === id} onMouseEnter={() => onPick(id)} onClick={() => onPick(id)}>
      <rect className={s.nodeBox} x={x} y={y} width={w} height={h} rx="10" />
      <text className={s.nodeName} x={x + 16} y={y + 28}>{name}</text>
      {sub.map((line, i) => (
        <text key={i} className={s.nodeSub} x={x + 16} y={y + 48 + i * 17}>{line}</text>
      ))}
    </g>
  );
}

const edgeClass = (k: Edge['kind']) =>
  [s.edge, k === 'strong' ? s.edgeStrong : '', k === 'dash' ? s.edgeDash : '', k === 'gold' ? s.edgeGold : ''].join(' ');

const goalText = (g: string) => {
  const t = g.replace(/^The goal: /, '');
  return t.charAt(0).toUpperCase() + t.slice(1);
};

export function Architecture({
  nodes, states, goal,
}: {
  nodes: Record<NodeId, Node>;
  states: { today: string; relay: string };
  goal: string;
}) {
  const tr = useT();
  const [state, setState] = React.useState<State>('today');
  const [active, setActive] = React.useState<NodeId>('device');
  const visible = state === 'today' ? TODAY : RELAY;
  const current = visible.includes(active) ? active : 'device';
  const node = nodes[current];

  const switchTo = (next: State) => {
    setState(next);
    if (next === 'relay' && (active === 'server' || active === 'turn')) setActive(active === 'server' ? 'onDevice' : 'relays');
    if (next === 'today' && (active === 'onDevice' || active === 'relays')) setActive(active === 'onDevice' ? 'server' : 'turn');
  };

  const summary =
    state === 'today'
      ? `Diagram, today: a passkey on your device opens your account${chatWithoutDocument() ? '; ZKPassport on your phone can make one proof, which our server checks, for the verified seal' : ', and ZKPassport on your phone makes one proof at sign-up, which our server checks'}. Your device sends MLS ciphertext to the XMTP network, calls the other device directly or through a TURN relay, and sends proofs to Aztec Network, which settles on Ethereum. Our server holds sign-in sessions, contacts, communities, Status and push.`
      : 'Diagram, with Ledger Relay, in design: contacts, communities and Status move to your devices as MLS messages, and calls, encrypted files and notifications go through relays anyone can run. Messages and payments are unchanged.';

  return (
    <div className={s.arch} data-state={state}>
      <div className={s.archBar}>
        <div className={s.toggle} role="group" aria-label={tr("Architecture state")}>
          <button type="button" className={s.toggleBtn} aria-pressed={state === 'today'} onClick={() => switchTo('today')}>{states.today}</button>
          <button type="button" className={s.toggleBtn} aria-pressed={state === 'relay'} onClick={() => switchTo('relay')}>{states.relay}</button>
        </div>
        <p className={s.goal} aria-hidden={state !== 'relay'}><b>{tr("Goal.")}</b> {tr(goalText(goal))}</p>
      </div>

      {/* 4 Dec 2026: on a phone the wide diagram was cut at the right edge. Each width now gets its
          own drawing of the same diagram (CSS picks one; no JavaScript, nothing scrolls or is cut). */}
      <div className={s.archCanvas}>
        {(['wide', 'narrow'] as const).map((k) => {
          const L = LAYOUTS[k];
          const box = (id: NodeId, kind?: 'device' | 'server' | 'relay' | 'gold') => (
            <Box id={id} kind={kind} {...L.nodes[id]} name={nodes[id].name} sub={SUB[id].map((x) => tr(x))} active={current} onPick={setActive} />
          );
          return (
            <svg key={k} className={`${s.archSvg} ${k === 'wide' ? s.archWide : s.archNarrow}`} viewBox={L.viewBox} role="img" aria-label={summary}>
              {L.edges.filter((e) => !e.only).map((e, i) => <path key={i} className={edgeClass(e.kind)} d={e.d} />)}
              {L.labels.filter((l) => !l.only).map((l, i) => <text key={i} className={s.edgeLabel} x={l.x} y={l.y} textAnchor={l.anchor}>{tr(l.text)}</text>)}
              {box('zkpassport', 'gold')}
              {box('device', 'device')}
              {box('xmtp')}
              {box('peer')}
              {box('aztec')}
              {box('ethereum')}
              <g className={s.gToday}>
                {L.edges.filter((e) => e.only === 'today').map((e, i) => <path key={i} className={edgeClass(e.kind)} d={e.d} />)}
                {box('server', 'server')}
                {box('turn')}
              </g>
              <g className={s.gRelay}>
                {box('onDevice', 'device')}
                {box('relays', 'relay')}
              </g>
            </svg>
          );
        })}
      </div>

      <div className={s.archFoot}>
        <div className={s.legend} role="group" aria-label={tr("Parts of the diagram")}>
          {(['zkpassport', 'device', 'xmtp', 'peer', 'turn', 'relays', 'aztec', 'ethereum', 'server', 'onDevice'] as NodeId[]).map((id) => (
            <button
              key={id}
              type="button"
              className={s.legendBtn}
              hidden={!visible.includes(id)}
              aria-pressed={current === id}
              onClick={() => setActive(id)}
            >
              {nodes[id].name}
            </button>
          ))}
        </div>
        <div className={s.detail} aria-live="polite">
          <h3>{node.name}</h3>
          <p>{tr(node.text)}</p>
          <dl>
            <dt>{tr("Can see")}</dt>
            <dd>{node.sees}</dd>
          </dl>
        </div>
      </div>
    </div>
  );
}

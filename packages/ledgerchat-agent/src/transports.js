// Picks the transport for LEDGERCHAT_NETWORK. Each is loaded only when chosen, so its native library is
// never loaded for the other network.
export async function makeTransport({ cfg, keyBytes, credentials, log }) {
  if (cfg.network === 'labs') {
    const { LabsTransport } = await import('./labs-transport.js');
    return new LabsTransport({ cfg, keyBytes, credentials, log });
  }
  const { XmtpTransport } = await import('./xmtp-transport.js');
  return new XmtpTransport({ cfg, keyBytes, credentials, log });
}

export function networkLabel(cfg) {
  return cfg.network === 'labs' ? `XMTP Labs network (${cfg.labsEnv})` : `XMTP backend ${cfg.backendUrl}`;
}

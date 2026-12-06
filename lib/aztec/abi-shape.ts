/**
 * lib/aztec/abi-shape.ts: what a committed contract artifact actually takes.
 *
 * Security review, 6 December 2026: PrivateEscrow.claim / escrow_view, PaymentStream.withdraw /
 * stream_view (M-3) and PortalToken.withdraw_private (L-5) gained an argument. Their sources are ahead
 * of the committed artifacts until the "Aztec contracts" workflow recompiles them and their class ids
 * are recorded (deployments/aztec-pending-recompile.json), and the app always runs the committed
 * artifact. So a call is built for the artifact in hand: with the new argument when the artifact
 * declares it, the old way otherwise. Nothing here guesses from versions or dates.
 */
export function takesParam(artifact: unknown, fn: string, param: string): boolean {
  type Fn = { name?: string; parameters?: Array<{ name?: string }>; abi?: { parameters?: Array<{ name?: string }> } };
  const fns = (artifact as { functions?: Fn[] })?.functions;
  const f = Array.isArray(fns) ? fns.find((x) => x?.name === fn) : undefined;
  // A loaded artifact (loadContractArtifact) lists `parameters`; the raw JSON that `aztec compile`
  // writes keeps them in `abi.parameters`. Either is read; anything else is false (fail closed).
  const params = Array.isArray(f?.parameters) ? f.parameters : Array.isArray(f?.abi?.parameters) ? f.abi.parameters : [];
  return params.some((p) => p?.name === param);
}

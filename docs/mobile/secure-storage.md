# Native key storage (planned, not built)

Status on 3 Nov 2026: **not implemented.** There is no iOS or Android project in
this repository yet (no `capacitor.config.*`, no `ios/` or `android/`), and no
code imports `@capacitor/*`. The plugin named below is not a dependency.

The plan for the native apps:

- Keep XMTP database keys and session tokens in the iOS Keychain and the
  Android Keystore, through a maintained secure-storage plugin for Capacitor,
  never in WebView `localStorage`.
- Prefer hardware-backed keys (Secure Enclave / StrongBox) where the device has
  them, and say in the interface when it does not.

The web app has no key for the XMTP database: the browser SDK does not encrypt it
([`docs/security/XMTP_DB_KEY.md`](../security/XMTP_DB_KEY.md)). The native SDKs do.

Until the native apps exist, the web app keeps session values in the browser
(IndexedDB and the encrypted vault in `lib/core/SecureVault.ts`), which a
compromised device or browser extension can read.

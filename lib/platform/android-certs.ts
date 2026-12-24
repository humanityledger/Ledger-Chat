/** The certificates of the Android app (ANDROID_APP_CERTS), or null when there is none or one is written wrong: then nothing is published. */
export function androidCerts(v: string | undefined = process.env.ANDROID_APP_CERTS): string[] | null {
  const list = String(v ?? '').split(',').map((s) => s.trim().toUpperCase()).filter(Boolean);
  return list.length && list.length <= 5 && list.every((s) => /^([0-9A-F]{2}:){31}[0-9A-F]{2}$/.test(s)) ? list : null;
}

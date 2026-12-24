/**
 * lib/assistant/speech.ts: reads an answer aloud with a voice that is on the device. Voices that work through a server
 * (Chrome has some) are never used: the text would go to a company the person has not agreed to.
 */
export function deviceVoice(voices: readonly SpeechSynthesisVoice[], locale: string): SpeechSynthesisVoice | null {
  const lang = locale.toLowerCase().split('-')[0];
  const mine = voices.filter((v) => v.localService && v.lang.toLowerCase().replace('_', '-').split('-')[0] === lang);
  return mine.find((v) => v.default) ?? mine.find((v) => v.lang.toLowerCase().replace('_', '-') === locale.toLowerCase()) ?? mine[0] ?? null;
}

/** Browsers stop, or stay silent, with a very long text: it is read by sentences. */
export function sentences(text: string, max = 220): string[] {
  const out: string[] = [];
  for (const line of text.split(/\n+/)) {
    let now = '';
    for (const part of line.match(/[^.!?。！？]+[.!?。！？]*\s*|[.!?。！？]+/g) ?? []) {
      if (now && now.length + part.length > max) { out.push(now.trim()); now = ''; }
      now += part;
      while (now.length > max) { const cut = now.lastIndexOf(' ', max); const at = cut > max / 2 ? cut : max; out.push(now.slice(0, at).trim()); now = now.slice(at); }
    }
    if (now.trim()) out.push(now.trim());
  }
  return out.filter(Boolean);
}

'use client';
/** Reads aloud with a voice of the device, or not at all (lib/assistant/speech.ts). */
import { useCallback, useEffect, useRef, useState } from 'react';
import { deviceVoice, sentences } from '@/lib/assistant/speech';

/** The language of a text by its letters; for Latin ones, the language of the app. */
const languageOf = (text: string, locale: string): string => (/[\u0400-\u04ff]/.test(text) ? 'ru' : /[\u4e00-\u9fff]/.test(text) ? 'zh' : /^(ru|zh)/.test(locale) ? 'en' : locale);

export function useSpeech(locale: string) {
  const [voices, setVoices] = useState<SpeechSynthesisVoice[]>([]);
  const [reading, setReading] = useState<string | null>(null);
  const turn = useRef(0);
  useEffect(() => {
    const s = window.speechSynthesis;
    if (!s) return;
    const load = () => setVoices(s.getVoices());
    load(); // some browsers give them later, with an event
    s.addEventListener?.('voiceschanged', load);
    const mine = turn;
    return () => { s.removeEventListener?.('voiceschanged', load); mine.current += 1; s.cancel(); };
  }, []);
  const voiceFor = useCallback((text: string) => deviceVoice(voices, languageOf(text, locale)), [voices, locale]);
  const stop = useCallback(() => { turn.current += 1; window.speechSynthesis?.cancel(); setReading(null); }, []);
  const read = useCallback((id: string, text: string) => {
    const s = window.speechSynthesis; const voice = voiceFor(text);
    if (!s || !voice) return;
    stop();
    const now = turn.current; const parts = sentences(text);
    if (!parts.length) return;
    setReading(id);
    parts.forEach((p, i) => {
      const u = new SpeechSynthesisUtterance(p);
      u.voice = voice; u.lang = voice.lang;
      const end = () => { if (now === turn.current && i === parts.length - 1) setReading(null); };
      u.onend = end; u.onerror = () => { if (now === turn.current) stop(); };
      s.speak(u);
    });
  }, [stop, voiceFor]);
  return { can: (text: string) => voiceFor(text) !== null, reading, read, stop };
}
export type Speech = ReturnType<typeof useSpeech>;

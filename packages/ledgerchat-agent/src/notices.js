// What the bridge itself tells the owner, without the model: when the hourly budget runs out, when nobody
// is reading (the session ended, or Claude reached its usage limit), and when the program closes.
// These are the only messages the agent sends on its own. LEDGERCHAT_LANGUAGE picks the language.
export const LANGUAGES = ['en', 'es', 'ro'];

const TEXT = {
  en: {
    limit: (n, at) => `I have reached my limit of ${n} messages per hour, so I will not write again until ${at}. Your messages are saved; I will read them.`,
    away: 'I am not reading messages right now: my session may have ended or reached its usage limit. Your message is saved and I will read it when I am back.',
    bye: 'I am disconnecting: the program running me has closed. Anything you write is saved for next time.',
  },
  es: {
    limit: (n, at) => `He llegado a mi límite de ${n} mensajes por hora, así que no volveré a escribirte hasta las ${at}. Tus mensajes quedan guardados y los leeré.`,
    away: 'Ahora mismo no estoy leyendo mensajes: mi sesión puede haber terminado o haber llegado a su límite de uso. Tu mensaje queda guardado y lo leeré cuando vuelva.',
    bye: 'Me desconecto: el programa que me ejecuta se ha cerrado. Lo que escribas queda guardado para la próxima vez.',
  },
  ro: {
    limit: (n, at) => `Am ajuns la limita de ${n} mesaje pe oră, așa că nu îți mai scriu până la ${at}. Mesajele tale sunt salvate și le voi citi.`,
    away: 'Acum nu citesc mesajele: sesiunea mea s-a încheiat sau a atins limita de utilizare. Mesajul tău este salvat și îl voi citi când revin.',
    bye: 'Mă deconectez: programul care mă rulează s-a închis. Ce îmi scrii rămâne salvat pentru data viitoare.',
  },
};

export function notice(lang, key, ...args) {
  const t = TEXT[LANGUAGES.includes(lang) ? lang : 'en'][key];
  return typeof t === 'function' ? t(...args) : t;
}

/** "HH:MM" on this computer's clock, which is the owner's when the agent runs on their machine. */
export function clockTime(ms) {
  const d = new Date(ms);
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}

// What the bridge itself tells the owner, without the model: when the hourly budget runs out, when nobody
// is reading (the session ended, or Claude reached its usage limit), and when the program closes.
// These are the only messages the agent sends on its own. LEDGERCHAT_LANGUAGE picks the language.
export const LANGUAGES = ['en', 'es', 'ro'];

const TEXT = {
  en: {
    limit: (n, at) => `I have reached my limit of ${n} messages per hour, so I will not write again until ${at}. Your messages are saved; I will read them.`,
    away: 'I am not reading messages right now: my session may have ended or reached its usage limit. Your message is saved and I will read it when I am back.',
    bye: 'I am disconnecting: the program running me has closed. Anything you write is saved for next time.',
    ready: (folder, profile) => `I am listening. Write me a task and I will work on it in ${folder} (profile "${profile}"). Send /help for commands.`,
    working: 'On it. I will write when I am done; send /stop to stop me.',
    queued: 'Noted: I will start on it when I finish the current task.',
    stopped: 'Stopped. Nothing else will run until you write again.',
    timeout: (min) => `I stopped the task after ${min} minutes without finishing. Send it again in smaller steps, or ask for the next part.`,
    failed: (why) => `The task did not finish: ${why}`,
    claudeLimit: (why) => `Claude has reached its usage limit, so I cannot work right now: ${why}. Your messages are saved; send them again once the limit resets.`,
    newSession: 'Fresh start: I have forgotten our previous conversation.',
    nothing: 'Done, with nothing to report.',
    help: '/status: what I am doing\n/stop: stop the current task\n/new: start a fresh conversation\n/help: this list\nAnything else is a task.',
    status: (s) => `${s.running ? `Working for ${s.minutes} min.` : 'Idle, waiting for you.'} Folder: ${s.folder}. Profile: ${s.profile}. ${s.queued ? `${s.queued} message(s) waiting. ` : ''}${s.session ? 'Continuing our conversation.' : 'No conversation yet.'}`,
  },
  es: {
    limit: (n, at) => `He llegado a mi límite de ${n} mensajes por hora, así que no volveré a escribirte hasta las ${at}. Tus mensajes quedan guardados y los leeré.`,
    away: 'Ahora mismo no estoy leyendo mensajes: mi sesión puede haber terminado o haber llegado a su límite de uso. Tu mensaje queda guardado y lo leeré cuando vuelva.',
    bye: 'Me desconecto: el programa que me ejecuta se ha cerrado. Lo que escribas queda guardado para la próxima vez.',
    ready: (folder, profile) => `Te escucho. Escríbeme una tarea y la haré en ${folder} (perfil "${profile}"). Envía /help para ver los comandos.`,
    working: 'Me pongo con ello. Te escribo al terminar; envía /stop para pararme.',
    queued: 'Apuntado: lo haré cuando termine la tarea actual.',
    stopped: 'Parado. No haré nada más hasta que me escribas.',
    timeout: (min) => `He parado la tarea tras ${min} minutos sin terminar. Pídemela en pasos más pequeños o pídeme la siguiente parte.`,
    failed: (why) => `La tarea no terminó: ${why}`,
    claudeLimit: (why) => `Claude ha llegado a su límite de uso, así que ahora no puedo trabajar: ${why}. Tus mensajes quedan guardados; envíamelos de nuevo cuando se reinicie el límite.`,
    newSession: 'Empezamos de cero: he olvidado la conversación anterior.',
    nothing: 'Hecho, sin nada que contar.',
    help: '/status: qué estoy haciendo\n/stop: parar la tarea actual\n/new: empezar una conversación nueva\n/help: esta lista\nTodo lo demás es una tarea.',
    status: (s) => `${s.running ? `Trabajando desde hace ${s.minutes} min.` : 'Libre, esperándote.'} Carpeta: ${s.folder}. Perfil: ${s.profile}. ${s.queued ? `${s.queued} mensaje(s) en espera. ` : ''}${s.session ? 'Seguimos la conversación.' : 'Aún no hay conversación.'}`,
  },
  ro: {
    limit: (n, at) => `Am ajuns la limita de ${n} mesaje pe oră, așa că nu îți mai scriu până la ${at}. Mesajele tale sunt salvate și le voi citi.`,
    away: 'Acum nu citesc mesajele: sesiunea mea s-a încheiat sau a atins limita de utilizare. Mesajul tău este salvat și îl voi citi când revin.',
    bye: 'Mă deconectez: programul care mă rulează s-a închis. Ce îmi scrii rămâne salvat pentru data viitoare.',
    ready: (folder, profile) => `Te ascult. Scrie-mi o sarcină și o fac în ${folder} (profil „${profile}"). Trimite /help pentru comenzi.`,
    working: 'Mă ocup. Îți scriu când termin; trimite /stop ca să mă oprești.',
    queued: 'Notat: mă apuc de ea după ce termin sarcina curentă.',
    stopped: 'Oprit. Nu mai fac nimic până nu îmi scrii din nou.',
    timeout: (min) => `Am oprit sarcina după ${min} minute fără să o termin. Trimite-mi-o în pași mai mici sau cere-mi partea următoare.`,
    failed: (why) => `Sarcina nu s-a terminat: ${why}`,
    claudeLimit: (why) => `Claude a atins limita de utilizare, așa că acum nu pot lucra: ${why}. Mesajele tale sunt salvate; retrimite-le după resetarea limitei.`,
    newSession: 'O luăm de la capăt: am uitat conversația anterioară.',
    nothing: 'Gata, nimic de raportat.',
    help: '/status: ce fac acum\n/stop: opresc sarcina curentă\n/new: o conversație nouă\n/help: lista aceasta\nOrice altceva este o sarcină.',
    status: (s) => `${s.running ? `Lucrez de ${s.minutes} min.` : 'Liber, te aștept.'} Dosar: ${s.folder}. Profil: ${s.profile}. ${s.queued ? `${s.queued} mesaj(e) în așteptare. ` : ''}${s.session ? 'Continuăm conversația.' : 'Încă nu avem o conversație.'}`,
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

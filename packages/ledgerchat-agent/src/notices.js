// What the bridge itself tells the owner, without the model: when the hourly budget runs out, when nobody
// is reading (the session ended, or Claude reached its usage limit), and when the program closes.
// These are the only messages the agent sends on its own. LEDGERCHAT_LANGUAGE picks the language.
export const LANGUAGES = ['en', 'es', 'ro'];

const TEXT = {
  en: {
    permission: (tool) => (tool ? `Claude wants to use ${tool} with:` : 'Claude wants to run:'),
    projects: (list, cur) => `${list.map((p) => `${p.name === cur ? '→ ' : '   '}${p.name} (${p.profile})`).join('\n')}\nSwitch with /project NAME`,
    project: (p) => `Now working in ${p.name} (profile "${p.profile}").`,
    noProject: (n) => `There is no project called ${n}. Send /projects to see them.`,
    locked: 'Locked. I will do nothing until "ledgerchat-agent unlock" is typed on the computer.',
    still: (min, doing = '', steps = 0) => `Still working (${min} min)${doing ? `: ${doing}` : ''}${steps ? `, ${steps} steps so far` : ''}. /stop stops me.`,
    step: (kind, target) => ({ read: `reading ${target}`, edit: `editing ${target}`, search: `searching ${target}`, run: `running ${target}`, ask: 'waiting for your answer', notify: 'writing to you', other: `using ${target}` }[kind] ?? ''),
    more: (left) => `There is more: ${left} more message(s). Send /more for the next part.`,
    noMore: 'There is nothing more to show.',
    staleStop: 'That task had already finished, so nothing was stopped.',
    staleMore: 'That answer is no longer kept: a newer one replaced it.',
    log: (rows) => (rows.length ? rows.join('\n') : 'Nothing yet.'),
    limit: (n, at) => `I have reached my limit of ${n} messages per hour, so I will not write again until ${at}. Your messages are saved; I will read them.`,
    away: 'I am not reading messages right now: my session may have ended or reached its usage limit. Your message is saved and I will read it when I am back.',
    bye: 'I am disconnecting: the program running me has closed. Anything you write is saved for next time.',
    ready: (folder, profile) => `I am listening. Write me a task and I will work on it in ${folder} (profile "${profile}"). Send /help for commands.`,
    working: 'On it. I will write when I am done; send /stop to stop me.',
    queued: 'Got it. I will take it into account in the current task, or do it right after.',
    stopped: 'Stopped. Nothing else will run until you write again.',
    timeout: (min) => `I stopped the task after ${min} minutes without finishing. Send it again in smaller steps, or ask for the next part.`,
    failed: (why) => `The task did not finish: ${why}`,
    claudeLimit: (why) => `Claude has reached its usage limit, so I cannot work right now: ${why}. Your messages are saved; send them again once the limit resets.`,
    newSession: 'Fresh start: I have forgotten our previous conversation.',
    nothing: 'Done, with nothing to report.',
    help: '/status: what I am doing\n/stop: stop the current task\n/new: start a fresh conversation\n/projects: your folders\n/project NAME: work in another folder\n/log: the last things I did\n/more: the rest of a long answer\n/lock: block me until I am unlocked on the computer\n/help: this list\nAnything else is a task.',
    status: (s) => `${s.running ? `Working for ${s.minutes} min${s.doing ? `: ${s.doing}` : ''}.` : 'Idle, waiting for you.'}${s.waiting?.length ? ` Waiting for your answer to ${s.waiting.join(', ')}.` : ''} Folder: ${s.folder}. Profile: ${s.profile}. ${s.queued ? `${s.queued} message(s) waiting. ` : ''}${s.session ? 'Continuing our conversation.' : 'No conversation yet.'}`,
  },
  es: {
    permission: (tool) => (tool ? `Claude quiere usar ${tool} con:` : 'Claude quiere ejecutar:'),
    projects: (list, cur) => `${list.map((p) => `${p.name === cur ? '→ ' : '   '}${p.name} (${p.profile})`).join('\n')}\nCambia con /project NOMBRE`,
    project: (p) => `Ahora trabajo en ${p.name} (perfil "${p.profile}").`,
    noProject: (n) => `No hay ningún proyecto llamado ${n}. Envía /projects para verlos.`,
    locked: 'Bloqueado. No haré nada hasta que se escriba "ledgerchat-agent unlock" en el ordenador.',
    still: (min, doing = '', steps = 0) => `Sigo trabajando (${min} min)${doing ? `: ${doing}` : ''}${steps ? `, ${steps} pasos hasta ahora` : ''}. /stop me para.`,
    step: (kind, target) => ({ read: `leyendo ${target}`, edit: `editando ${target}`, search: `buscando ${target}`, run: `ejecutando ${target}`, ask: 'esperando tu respuesta', notify: 'escribiéndote', other: `usando ${target}` }[kind] ?? ''),
    more: (left) => `Hay más: ${left} mensaje(s) más. Envía /more para ver la siguiente parte.`,
    noMore: 'No hay nada más que mostrar.',
    staleStop: 'Esa tarea ya había terminado, así que no he parado nada.',
    staleMore: 'Esa respuesta ya no se guarda: la sustituyó otra más reciente.',
    log: (rows) => (rows.length ? rows.join('\n') : 'Todavía nada.'),
    limit: (n, at) => `He llegado a mi límite de ${n} mensajes por hora, así que no volveré a escribirte hasta las ${at}. Tus mensajes quedan guardados y los leeré.`,
    away: 'Ahora mismo no estoy leyendo mensajes: mi sesión puede haber terminado o haber llegado a su límite de uso. Tu mensaje queda guardado y lo leeré cuando vuelva.',
    bye: 'Me desconecto: el programa que me ejecuta se ha cerrado. Lo que escribas queda guardado para la próxima vez.',
    ready: (folder, profile) => `Te escucho. Escríbeme una tarea y la haré en ${folder} (perfil "${profile}"). Envía /help para ver los comandos.`,
    working: 'Me pongo con ello. Te escribo al terminar; envía /stop para pararme.',
    queued: 'Recibido. Lo tendré en cuenta en la tarea actual o lo haré justo después.',
    stopped: 'Parado. No haré nada más hasta que me escribas.',
    timeout: (min) => `He parado la tarea tras ${min} minutos sin terminar. Pídemela en pasos más pequeños o pídeme la siguiente parte.`,
    failed: (why) => `La tarea no terminó: ${why}`,
    claudeLimit: (why) => `Claude ha llegado a su límite de uso, así que ahora no puedo trabajar: ${why}. Tus mensajes quedan guardados; envíamelos de nuevo cuando se reinicie el límite.`,
    newSession: 'Empezamos de cero: he olvidado la conversación anterior.',
    nothing: 'Hecho, sin nada que contar.',
    help: '/status: qué estoy haciendo\n/stop: parar la tarea actual\n/new: empezar una conversación nueva\n/projects: tus carpetas\n/project NOMBRE: trabajar en otra carpeta\n/log: lo último que he hecho\n/more: el resto de una respuesta larga\n/lock: bloquearme hasta que me desbloquees en el ordenador\n/help: esta lista\nTodo lo demás es una tarea.',
    status: (s) => `${s.running ? `Trabajando desde hace ${s.minutes} min${s.doing ? `: ${s.doing}` : ''}.` : 'Libre, esperándote.'}${s.waiting?.length ? ` Espero tu respuesta a ${s.waiting.join(', ')}.` : ''} Carpeta: ${s.folder}. Perfil: ${s.profile}. ${s.queued ? `${s.queued} mensaje(s) en espera. ` : ''}${s.session ? 'Seguimos la conversación.' : 'Aún no hay conversación.'}`,
  },
  ro: {
    permission: (tool) => (tool ? `Claude vrea să folosească ${tool} cu:` : 'Claude vrea să ruleze:'),
    projects: (list, cur) => `${list.map((p) => `${p.name === cur ? '→ ' : '   '}${p.name} (${p.profile})`).join('\n')}\nSchimbă cu /project NUME`,
    project: (p) => `Acum lucrez în ${p.name} (profil „${p.profile}").`,
    noProject: (n) => `Nu există niciun proiect numit ${n}. Trimite /projects ca să le vezi.`,
    locked: 'Blocat. Nu fac nimic până când nu se scrie "ledgerchat-agent unlock" pe calculator.',
    still: (min, doing = '', steps = 0) => `Încă lucrez (${min} min)${doing ? `: ${doing}` : ''}${steps ? `, ${steps} pași până acum` : ''}. /stop mă oprește.`,
    step: (kind, target) => ({ read: `citesc ${target}`, edit: `editez ${target}`, search: `caut ${target}`, run: `rulez ${target}`, ask: 'aștept răspunsul tău', notify: 'îți scriu', other: `folosesc ${target}` }[kind] ?? ''),
    more: (left) => `Mai este: încă ${left} mesaj(e). Trimite /more pentru partea următoare.`,
    noMore: 'Nu mai este nimic de arătat.',
    staleStop: 'Sarcina aceea se terminase deja, așa că nu am oprit nimic.',
    staleMore: 'Răspunsul acela nu mai este păstrat: l-a înlocuit unul mai nou.',
    log: (rows) => (rows.length ? rows.join('\n') : 'Încă nimic.'),
    limit: (n, at) => `Am ajuns la limita de ${n} mesaje pe oră, așa că nu îți mai scriu până la ${at}. Mesajele tale sunt salvate și le voi citi.`,
    away: 'Acum nu citesc mesajele: sesiunea mea s-a încheiat sau a atins limita de utilizare. Mesajul tău este salvat și îl voi citi când revin.',
    bye: 'Mă deconectez: programul care mă rulează s-a închis. Ce îmi scrii rămâne salvat pentru data viitoare.',
    ready: (folder, profile) => `Te ascult. Scrie-mi o sarcină și o fac în ${folder} (profil „${profile}"). Trimite /help pentru comenzi.`,
    working: 'Mă ocup. Îți scriu când termin; trimite /stop ca să mă oprești.',
    queued: 'Am primit. Țin cont de el în sarcina curentă sau îl fac imediat după.',
    stopped: 'Oprit. Nu mai fac nimic până nu îmi scrii din nou.',
    timeout: (min) => `Am oprit sarcina după ${min} minute fără să o termin. Trimite-mi-o în pași mai mici sau cere-mi partea următoare.`,
    failed: (why) => `Sarcina nu s-a terminat: ${why}`,
    claudeLimit: (why) => `Claude a atins limita de utilizare, așa că acum nu pot lucra: ${why}. Mesajele tale sunt salvate; retrimite-le după resetarea limitei.`,
    newSession: 'O luăm de la capăt: am uitat conversația anterioară.',
    nothing: 'Gata, nimic de raportat.',
    help: '/status: ce fac acum\n/stop: opresc sarcina curentă\n/new: o conversație nouă\n/projects: dosarele tale\n/project NUME: lucrez în alt dosar\n/log: ultimele lucruri făcute\n/more: restul unui răspuns lung\n/lock: mă blochezi până la deblocarea de pe calculator\n/help: lista aceasta\nOrice altceva este o sarcină.',
    status: (s) => `${s.running ? `Lucrez de ${s.minutes} min${s.doing ? `: ${s.doing}` : ''}.` : 'Liber, te aștept.'}${s.waiting?.length ? ` Aștept răspunsul tău la ${s.waiting.join(', ')}.` : ''} Dosar: ${s.folder}. Profil: ${s.profile}. ${s.queued ? `${s.queued} mesaj(e) în așteptare. ` : ''}${s.session ? 'Continuăm conversația.' : 'Încă nu avem o conversație.'}`,
  },
};

/**
 * The last line of a notice that the owner can act on with one tap: "→ /stop", "→ /more". Language-neutral,
 * so Ledger Chat can show it as a button (lib/agents/protocol.ts, AGENT_ACTIONS); any other XMTP app shows
 * the line as it is, which still says what to send.
 */
export const ACTIONS = ['/more', '/stop'];
/** Task and answer ids: the same alphabet as question codes (no 0/O, 1/I). */
export const ACTION_ID_RE = /^[A-HJ-NP-Z2-9]{4}$/;
/**
 * "→ /stop K7Q2": the id names the task (or the answer, for /more) the button belongs to, so an old card
 * can never stop a newer task or page through a newer answer.
 */
export function withAction(text, action, id = null) {
  if (!ACTIONS.includes(action)) throw new Error(`unknown action ${action}`);
  if (id !== null && !ACTION_ID_RE.test(id)) throw new Error(`bad action id ${id}`);
  return `${text}\n\n→ ${action}${id ? ` ${id}` : ''}`;
}

export function notice(lang, key, ...args) {
  const t = TEXT[LANGUAGES.includes(lang) ? lang : 'en'][key];
  return typeof t === 'function' ? t(...args) : t;
}

/** "HH:MM" on this computer's clock, which is the owner's when the agent runs on their machine. */
export function clockTime(ms) {
  const d = new Date(ms);
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}

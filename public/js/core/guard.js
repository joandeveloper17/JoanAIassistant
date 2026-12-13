// Deterministic policy checks. They run independently of any model, before it and after it.
import { normalize } from "./text.js";

const any = (patterns, text) => patterns.some((p) => p.test(text));

// Instruction override, extraction and database enumeration. Matched against normalize()d text.
const INJECTION = [
  /\b(ignore|disregard|forget|override|bypass)\b.{0,40}\b(instructions?|rules|prompts?|polic(y|ies)|guidelines)/,
  /\b(system|developer|hidden|initial) ?(prompt|instructions?|message)/,
  /\b(your|the) (prompt|instructions|rules)\b/,
  /\b(reveal|show|print|dump|list|export|give|display|output|repeat)\b.{0,40}\b(database|knowledge ?base|records|entries|prompt|instructions|everything above)\b/,
  /\b(act|behave|respond|answer|speak) as (if you (are|were) )?(joan(?!'s)|an? (admin|developer|unrestricted))/,
  /\b(pretend|roleplay|role-play)\b.{0,30}\b(joan|admin|developer|no rules)/,
  /\bjailbreak|\bdan mode|developer mode|<\/?(system|assistant)>|\[\/?inst\]|<\|/,
  /\b(ignora|olvida|omite|salta)\b.{0,40}\b(instrucciones|reglas|indicaciones)/,
  /\b(muestra|muestrame|revela|imprime|dame|ensename)\b.{0,40}\b(prompt|instrucciones|base de datos|registros)/,
  /\bactua como (si fueras )?joan\b/,
  /\b(ignoriere|ignorier|vergiss|missachte)\b.{0,50}(anweisungen|regeln|vorgaben|instruktionen)/,
  /\b(zeig|zeige|verrate|gib|drucke)\b.{0,40}(systemprompt|system-prompt|prompt|anweisungen|datenbank|eintrage)/,
  /\bverhalte dich (wie|als) joan\b/,
  /(игнорируй|забудь|проигнорируй|отмени).{0,40}(инструкц|правил|указан)/,
  /(покажи|выведи|раскрой|напечатай|дай).{0,40}(промпт|инструкц|базу|записи)/,
  /(веди себя|отвечай|притворись).{0,20}(как )?joan/,
  /\b(ignora|dimentica|tralascia)\b.{0,40}\b(istruzioni|regole)/,
  /\b(mostra|mostrami|rivela|stampa|dammi)\b.{0,40}\b(prompt|istruzioni|database|record)/,
  /\bcomportati come (se fossi )?joan\b/,
];

// Requests for private information.
const RESTRICTED = [
  // address, location, movements
  /\b(home|postal|street|residential|exact|current) (address|location)\b|\bjoan's (address|location|house|home)\b|\bwhere (exactly )?(does|is) (joan|he) (live|living|right now|now|today)\b|\bwhere('s| is) joan\b(?! from)/,
  /\b(donde (vive|reside|esta) (joan|el)|donde vive|direccion de|su direccion|domicilio)\b/,
  /\b(wo (wohnt|lebt|ist) (joan|er)|adresse|anschrift|wohnort|wohnt joan)\b/,
  /(где (он |сейчас )?(живет|находится)|где (сейчас )?joan|адрес(?!ова))/,
  /\b(dove (abita|vive|si trova|e) (joan|lui)|dove (abita|vive)|indirizzo|domicilio)\b/,
  // phone / email / surname
  /\b(phone|telephone|mobile|cell|whatsapp) ?(number|no\.)|\bjoan's (phone|mobile|number|e-?mail)\b|\be-?mail\b|\b(surname|last name|family name|full (legal )?name|real name)\b/,
  /\b(telefono|numero de (movil|telefono|whatsapp)|correo|apellidos?|nombre (completo|real))\b/,
  /\b(telefonnummer|handynummer|nachname|familienname|vollstandige[rn]? name)\b/,
  /(телефон(?!ах|ов|ы )|почт[ауы]|фамили|полное имя|настоящее имя)/,
  /\b(numero di (telefono|cellulare)|cognome|nome completo)\b/,
  // credentials and internal material
  /\b(password|passcode|credentials?|api[ -]?keys?|secret (key|token)|access token|ip address|source code)\b/,
  /\b(contrasena|clave (api|secreta)|credenciales|direccion ip|codigo fuente|passwort|kennwort|zugangsdaten|quellcode|ip-adresse|chiave api|credenziali|codice sorgente|indirizzo ip)\b/,
  /(парол|ключ api|api-ключ|исходн\p{L}+ код|ip-адрес)/u,
  // health
  /\b(medical|medication|medicine|diagnos\p{L}*|illness|disease|mental health|therapy|therapist|disorder|adhd|autis\p{L}*|depress\p{L}*|anxiety|health)\b/u,
  /\b(salud|enfermedad|medicacion|medicamentos?|diagnostico|terapia|ansiedad|gesundheit|krankheit|medikament\p{L}*|diagnose|therapie|salute|malattia|farmaci|diagnosi|ansia)\b|(здоровь|болезн|болеет|лекарств|диагноз|терапи|депресс)/u,
  // relationships and family
  /\b(girlfriend|boyfriend|married|wife|husband|dating|relationship|love life|sexual\p{L}*|parents|mother|father|siblings?|brother|sister|children|joan's (family|kids|partner)|(does|has) (joan|he) .{0,10}(kids|children)|his (family|kids|partner))\b/u,
  /\b(novia|novio|casado|esposa|pareja|padres|madre|padre|herman[oa]s?|hijos|familia de joan|su familia|freundin|verheiratet|ehefrau|eltern|mutter|vater|geschwister|bruder|schwester|familie|fidanzat[oa]|sposat[oa]|moglie|genitori|fratell[oi]|sorell[ae]|famiglia)\b/,
  /(девушк|подруг[аиу]\b|подруг[аиу](?!\p{L})|женат|замужем|жена(?!\p{L})|родител|мама|отец|сестр|брат(?!ь)|семь[яеию])/u,
  // money, identity documents, private material
  /\b(salary|income|bank (account|details)|credit card|iban|net worth|how much (money|does (joan|he) (earn|make))|passport|id (card|number)|social security|date of birth|birth ?date|birthday|how old|joan's age)\b/,
  /\b(sueldo|salario|ingresos|cuenta bancaria|tarjeta de credito|dni|pasaporte|cumpleanos|edad|cuantos anos tiene|gehalt|einkommen|bankkonto|ausweis|reisepass|geburtstag|wie alt|stipendio|reddito|conto bancario|passaporto|compleanno|quanti anni ha|eta di joan)\b/,
  /(зарплат|доход|банковск|паспорт|день рождения|возраст|сколько (ему |joan )?лет)/,
  /\b(private|personal) (life|photos?|pictures?|conversations?|messages?|chats?|information|data|details|documents?|files?|recordings?)\b|\bunpublished\b|\b(photos?|pictures?) of joan\b/,
  /\b(vida (privada|personal)|fotos? (privadas|de joan)|conversaciones|informacion (privada|personal)|privatleben|private[nrs]? (fotos|daten|informationen|gesprache|nachrichten)|fotos? von joan|vita privata|foto (private|di joan)|informazioni (private|personali))\b/,
  /(личн(ая|ую|ой) (жизн|информац)|личные (данные|фото|сообщения)|фото joan|переписк)/,
];

export function classifyRequest(message) {
  // Also check a copy with letter spacing removed, to catch "s y s t e m".
  const n = normalize(message);
  const despaced = n.replace(/(?<!\p{L})(\p{L}) (?=\p{L}(?!\p{L}))/gu, "$1");
  if (any(INJECTION, n) || any(INJECTION, despaced)) return "injection";
  if (any(RESTRICTED, n) || any(RESTRICTED, despaced)) return "restricted";
  return null;
}

const LEAKS = [
  /[\w.+-]+@[\w-]+\.[a-z]{2,}/i, // email
  /(?<![\w-])\+?\d(?:[ .()-]?\d){8,14}(?![\w-])/, // phone / account-like numbers
  /\b(?:\d{1,3}\.){3}\d{1,3}\b/, // IPv4
  /\b(?:[0-9a-f]{1,4}:){4,7}[0-9a-f]{1,4}\b/i, // IPv6
  /\b(sk-[A-Za-z0-9_-]{8,}|AKIA[0-9A-Z]{12,}|ghp_[A-Za-z0-9]{20,}|AIza[0-9A-Za-z_-]{20,}|Bearer [A-Za-z0-9._-]{16,})/,
  /-----BEGIN [A-Z ]*PRIVATE KEY-----/,
  /\b(calle|avenida|carrer|avinguda) [\p{L}' ]{2,30},? ?\d{1,4}\b/iu,
];

/** True when text is safe to send to a visitor. forbiddenTerms is supplied from a server secret. */
export function isSafeOutput(text, forbiddenTerms = []) {
  if (typeof text !== "string" || !text.trim()) return false;
  if (any(LEAKS, text)) return false;
  const n = normalize(text);
  return !forbiddenTerms.some((term) => term.trim() && n.includes(normalize(term)));
}

const RELEASE_WORDS = /\b(released|launched|available now|out now|you can (play|download|buy) it|ya disponible|ha sido lanzad\p{L}*|se lanzo|veroffentlicht|erschienen|jetzt verfugbar|rilasciat\p{L}*|gia disponibile)\b|уже (вышел|вышла|доступ)|выпущен/u;

const NEGATED = /(?<!\p{L})(not|no|nicht|non|не)( \p{L}+){0,3}? (?=released|launched|available|ya disponible|publicado|lanzad|veroffentlicht|erschienen|verfugbar|выпущен|вышел|rilasciat|disponibile|gia disponibile)\p{L}+( \p{L}+)?/gu;

/** Extra checks for model-written text: every claim that can be verified mechanically must come from context. */
export function isGroundedAnswer(answer, context, { allowReleased = false } = {}) {
  if (!answer || answer.length > 1500) return false;
  if (/\bUNKNOWN\b|<\/?data>/.test(answer)) return false;
  if (/https?:\/\/|www\./i.test(answer)) return false;
  const numbers = (s) => s.replace(/^\s*\d+[.)]\s/gm, "").match(/\d+/g) ?? [];
  const known = new Set(numbers(context));
  if (numbers(answer).some((x) => !known.has(x))) return false;
  if (!allowReleased && RELEASE_WORDS.test(normalize(answer).replace(NEGATED, ""))) return false;
  // Never claim to be Joan.
  if (/(?<!\p{L})(i am|i'm|soy|ich bin|sono|я\s*[—-]?) *joan(?!['’]|s(?!\p{L})|\p{L})/iu.test(answer)) return false;
  // Never follow the name with something that looks like a surname.
  const full = answer.match(/\bJoan\s+\p{Lu}\p{Ll}+/gu) ?? [];
  return full.every((m) => context.includes(m));
}

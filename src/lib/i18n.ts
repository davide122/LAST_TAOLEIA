import type { Availability } from "./availability";

export const LANGUAGES = ["it", "en", "fr", "es", "de"] as const;
export type Lang = (typeof LANGUAGES)[number];

export const DEFAULT_LANG: Lang = "it";

export function isLang(value: unknown): value is Lang {
  return typeof value === "string" && (LANGUAGES as readonly string[]).includes(value);
}

export function toLang(value: unknown): Lang {
  const v = typeof value === "string" ? value.toLowerCase().trim().slice(0, 2) : "";
  return isLang(v) ? v : DEFAULT_LANG;
}

export const LANGUAGE_NAMES: Record<Lang, string> = {
  it: "Italiano",
  en: "English",
  fr: "Français",
  es: "Español",
  de: "Deutsch",
};

export const SPEECH_LOCALES: Record<Lang, string> = {
  it: "it-IT",
  en: "en-GB",
  fr: "fr-FR",
  es: "es-ES",
  de: "de-DE",
};

type Dict = {
  welcome: string;
  placeholder: string;
  send: string;
  listen: string;
  stopListening: string;
  chat: string;
  map: string;
  voiceOn: string;
  voiceOff: string;
  stopVoice: string;
  captions: string;
  thinking: string;
  error: string;
  rateLimited: string;
  playGuide: string;
  stopGuide: string;
  openInMaps: string;
  website: string;
  call: string;
  menu: string;
  prices: string;
  hours: string;
  tickets: string;
  offers: string;
  specialties: string;
  close: string;
  chooseLanguage: string;
  suggestions: string[];
  mapLoading: string;
  askAbout: string;
  offline: string;
  discover: string;
  book: string;
  readMore: string;
  readLess: string;
  photo: string;
  directions: string;
  partner: string;
  bookingSent: (place: string) => string;
  exclusiveOffer: string;
  showCode: string;
  validUntil: (date: string) => string;
};

export const STRINGS: Record<Lang, Dict> = {
  it: {
    welcome:
      "Ciao, sono Taoleia e ti guiderò alla scoperta della meravigliosa Taormina. Da dove vuoi partire? _Siti storici_, _musei_, _spiagge_, _gustare_, _Taormina by night_, _Etna_ o _miti e leggende_?",
    placeholder: "Chiedi a Taoleia…",
    send: "Invia",
    listen: "Parla",
    stopListening: "Ferma ascolto",
    chat: "Chat",
    map: "Mappa",
    voiceOn: "Voce attiva",
    voiceOff: "Voce disattivata",
    stopVoice: "Ferma la voce di Taoleia",
    captions: "Sottotitoli",
    thinking: "Taoleia sta pensando",
    error: "Mi dispiace, c'è stato un problema. Riprova tra qualche secondo.",
    rateLimited: "Stai andando un po' veloce. Riprova tra qualche secondo.",
    playGuide: "Ascolta l'audioguida",
    stopGuide: "Ferma l'audioguida",
    openInMaps: "Apri in Maps",
    website: "Sito web",
    call: "Chiama",
    menu: "Menu",
    prices: "Prezzi",
    hours: "Orari",
    tickets: "Biglietti",
    offers: "Offerte",
    specialties: "Specialità",
    close: "Chiudi",
    chooseLanguage: "Scegli la lingua",
    suggestions: ["Teatro Antico", "Isola Bella", "Dove mangiare stasera?", "Cosa vedere in un giorno?"],
    mapLoading: "Carico la mappa…",
    askAbout: "Chiedi a Taoleia",
    offline: "Sei offline: Taoleia risponderà quando torna la connessione.",
    discover: "Scopri",
    book: "Richiedi prenotazione",
    readMore: "Leggi tutto",
    readLess: "Mostra meno",
    photo: "Foto",
    directions: "Indicazioni",
    partner: "Partner",
    bookingSent: (p) => `Richiesta inviata a ${p}. La risposta arriverà via email.`,
    exclusiveOffer: "Offerta esclusiva Taoleia",
    showCode: "Mostra questo codice al locale",
    validUntil: (d) => `Valida fino al ${d}`,
  },
  en: {
    welcome:
      "Hi, I'm Taoleia, and I'll be your guide through the wonderful town of Taormina. Where would you like to start? _Historic sites_, _museums_, _beaches_, _food_, _Taormina by night_, _Mount Etna_ or _myths and legends_?",
    placeholder: "Ask Taoleia…",
    send: "Send",
    listen: "Speak",
    stopListening: "Stop listening",
    chat: "Chat",
    map: "Map",
    voiceOn: "Voice on",
    voiceOff: "Voice off",
    stopVoice: "Stop Taoleia’s voice",
    captions: "Subtitles",
    thinking: "Taoleia is thinking",
    error: "Sorry, something went wrong. Please try again in a moment.",
    rateLimited: "You're going a little fast. Please try again in a few seconds.",
    playGuide: "Play audio guide",
    stopGuide: "Stop audio guide",
    openInMaps: "Open in Maps",
    website: "Website",
    call: "Call",
    menu: "Menu",
    prices: "Prices",
    hours: "Opening hours",
    tickets: "Tickets",
    offers: "Offers",
    specialties: "Specialties",
    close: "Close",
    chooseLanguage: "Choose your language",
    suggestions: ["Ancient Theatre", "Isola Bella", "Where to eat tonight?", "What to see in one day?"],
    mapLoading: "Loading the map…",
    askAbout: "Ask Taoleia",
    offline: "You're offline: Taoleia will answer once you're back online.",
    discover: "Discover",
    book: "Request booking",
    readMore: "Read more",
    readLess: "Show less",
    photo: "Photo",
    directions: "Directions",
    partner: "Partner",
    bookingSent: (p) => `Request sent to ${p}. Look out for a reply by email.`,
    exclusiveOffer: "Exclusive Taoleia offer",
    showCode: "Show this code at the venue",
    validUntil: (d) => `Valid until ${d}`,
  },
  fr: {
    welcome:
      "Bonjour, je suis Taoleia et je serai ta guide à la découverte de la merveilleuse Taormina. Par où veux-tu commencer ? _Sites historiques_, _musées_, _plages_, _gastronomie_, _Taormina de nuit_, _l'Etna_ ou _mythes et légendes_ ?",
    placeholder: "Demande à Taoleia…",
    send: "Envoyer",
    listen: "Parler",
    stopListening: "Arrêter l'écoute",
    chat: "Chat",
    map: "Carte",
    voiceOn: "Voix activée",
    voiceOff: "Voix désactivée",
    stopVoice: "Arrêter la voix de Taoleia",
    captions: "Sous-titres",
    thinking: "Taoleia réfléchit",
    error: "Désolé, un problème est survenu. Réessaie dans quelques secondes.",
    rateLimited: "Tu vas un peu vite. Réessaie dans quelques secondes.",
    playGuide: "Écouter l'audioguide",
    stopGuide: "Arrêter l'audioguide",
    openInMaps: "Ouvrir dans Maps",
    website: "Site web",
    call: "Appeler",
    menu: "Menu",
    prices: "Prix",
    hours: "Horaires",
    tickets: "Billets",
    offers: "Offres",
    specialties: "Spécialités",
    close: "Fermer",
    chooseLanguage: "Choisis ta langue",
    suggestions: ["Théâtre antique", "Isola Bella", "Où dîner ce soir ?", "Que voir en un jour ?"],
    mapLoading: "Chargement de la carte…",
    askAbout: "Demander à Taoleia",
    offline: "Tu es hors ligne : Taoleia répondra dès le retour de la connexion.",
    discover: "Découvrir",
    book: "Demander une réservation",
    readMore: "Lire la suite",
    readLess: "Réduire",
    photo: "Photo",
    directions: "Itinéraire",
    partner: "Partenaire",
    bookingSent: (p) => `Demande envoyée à ${p}. Tu recevras la réponse par e-mail.`,
    exclusiveOffer: "Offre exclusive Taoleia",
    showCode: "Montre ce code sur place",
    validUntil: (d) => `Valable jusqu'au ${d}`,
  },
  es: {
    welcome:
      "Hola, soy Taoleia y te guiaré en el descubrimiento de la maravillosa Taormina. ¿Por dónde quieres empezar? ¿_Sitios históricos_, _museos_, _playas_, _gastronomía_, _Taormina de noche_, _el Etna_ o _mitos y leyendas_?",
    placeholder: "Pregunta a Taoleia…",
    send: "Enviar",
    listen: "Hablar",
    stopListening: "Dejar de escuchar",
    chat: "Chat",
    map: "Mapa",
    voiceOn: "Voz activada",
    voiceOff: "Voz desactivada",
    stopVoice: "Detener la voz de Taoleia",
    captions: "Subtítulos",
    thinking: "Taoleia está pensando",
    error: "Lo siento, ocurrió un problema. Vuelve a intentarlo en unos segundos.",
    rateLimited: "Vas un poco rápido. Inténtalo de nuevo en unos segundos.",
    playGuide: "Escuchar la audioguía",
    stopGuide: "Detener la audioguía",
    openInMaps: "Abrir en Maps",
    website: "Sitio web",
    call: "Llamar",
    menu: "Menú",
    prices: "Precios",
    hours: "Horario",
    tickets: "Entradas",
    offers: "Ofertas",
    specialties: "Especialidades",
    close: "Cerrar",
    chooseLanguage: "Elige tu idioma",
    suggestions: ["Teatro Antiguo", "Isola Bella", "¿Dónde cenar esta noche?", "¿Qué ver en un día?"],
    mapLoading: "Cargando el mapa…",
    askAbout: "Preguntar a Taoleia",
    offline: "Estás sin conexión: Taoleia responderá cuando vuelva la conexión.",
    discover: "Descubrir",
    book: "Solicitar reserva",
    readMore: "Leer más",
    readLess: "Mostrar menos",
    photo: "Foto",
    directions: "Cómo llegar",
    partner: "Socio",
    bookingSent: (p) => `Solicitud enviada a ${p}. Recibirás la respuesta por correo electrónico.`,
    exclusiveOffer: "Oferta exclusiva Taoleia",
    showCode: "Muestra este código en el local",
    validUntil: (d) => `Válida hasta el ${d}`,
  },
  de: {
    welcome:
      "Hallo, ich bin Taoleia und begleite dich auf deiner Entdeckungsreise durch das wunderbare Taormina. Wo möchtest du anfangen? _Historische Stätten_, _Museen_, _Strände_, _Kulinarik_, _Taormina bei Nacht_, _Ätna_ oder _Mythen und Legenden_?",
    placeholder: "Frag Taoleia…",
    send: "Senden",
    listen: "Sprechen",
    stopListening: "Zuhören beenden",
    chat: "Chat",
    map: "Karte",
    voiceOn: "Stimme an",
    voiceOff: "Stimme aus",
    stopVoice: "Taoleias Stimme stoppen",
    captions: "Untertitel",
    thinking: "Taoleia denkt nach",
    error: "Entschuldigung, es ist ein Problem aufgetreten. Bitte versuche es gleich noch einmal.",
    rateLimited: "Du bist etwas schnell. Bitte versuche es in ein paar Sekunden erneut.",
    playGuide: "Audioguide abspielen",
    stopGuide: "Audioguide stoppen",
    openInMaps: "In Maps öffnen",
    website: "Webseite",
    call: "Anrufen",
    menu: "Speisekarte",
    prices: "Preise",
    hours: "Öffnungszeiten",
    tickets: "Tickets",
    offers: "Angebote",
    specialties: "Spezialitäten",
    close: "Schließen",
    chooseLanguage: "Wähle deine Sprache",
    suggestions: ["Antikes Theater", "Isola Bella", "Wo heute Abend essen?", "Was an einem Tag sehen?"],
    mapLoading: "Karte wird geladen…",
    askAbout: "Taoleia fragen",
    offline: "Du bist offline: Taoleia antwortet, sobald die Verbindung zurück ist.",
    discover: "Entdecken",
    book: "Reservierung anfragen",
    readMore: "Weiterlesen",
    readLess: "Weniger",
    photo: "Foto",
    directions: "Route",
    partner: "Partner",
    bookingSent: (p) => `Anfrage an ${p} gesendet. Du erhältst die Antwort per E-Mail.`,
    exclusiveOffer: "Exklusives Taoleia-Angebot",
    showCode: "Zeige diesen Code vor Ort",
    validUntil: (d) => `Gültig bis ${d}`,
  },
};

type NewsletterDict = {
  cta: string;
  title: string;
  intro: string;
  email: string;
  subscribe: string;
  sending: string;
  sent: string;
  already: string;
  failed: string;
  confirmTitle: string;
  confirm: string;
  confirmed: string;
  invalid: string;
  back: string;
  privacy: string;
};

export const NEWSLETTER: Record<Lang, NewsletterDict> = {
  it: {
    cta: "Eventi e novità via email",
    title: "Taormina, nella tua casella",
    intro: "Eventi, festival e consigli di stagione scelti da Taoleia. Poche email, solo quando vale la pena.",
    email: "La tua email",
    subscribe: "Iscriviti",
    sending: "Invio…",
    sent: "Fatto! Ti ho mandato un'email: apri il link per confermare.",
    already: "Sei già iscritto. A presto!",
    failed: "Non sono riuscita a iscriverti. Riprova più tardi.",
    confirmTitle: "Conferma la tua iscrizione",
    confirm: "Confermo",
    confirmed: "Iscrizione confermata. Benvenuto!",
    invalid: "Questo link non è più valido. Iscriviti di nuovo per riceverne uno nuovo.",
    back: "Torna da Taoleia",
    privacy: "Puoi cancellarti in qualsiasi momento. Non condividiamo la tua email con nessuno.",
  },
  en: {
    cta: "Events and news by email",
    title: "Taormina, in your inbox",
    intro: "Events, festivals and seasonal tips picked by Taoleia. Few emails, only when it's worth it.",
    email: "Your email",
    subscribe: "Subscribe",
    sending: "Sending…",
    sent: "Done! I sent you an email: open the link to confirm.",
    already: "You're already subscribed. See you soon!",
    failed: "I couldn't subscribe you. Please try again later.",
    confirmTitle: "Confirm your subscription",
    confirm: "Confirm",
    confirmed: "Subscription confirmed. Welcome!",
    invalid: "This link is no longer valid. Subscribe again to get a new one.",
    back: "Back to Taoleia",
    privacy: "Unsubscribe at any time. We never share your email.",
  },
  fr: {
    cta: "Événements et nouveautés par email",
    title: "Taormina, dans ta boîte mail",
    intro: "Événements, festivals et conseils de saison choisis par Taoleia. Peu d'emails, seulement quand ça vaut la peine.",
    email: "Ton email",
    subscribe: "S'inscrire",
    sending: "Envoi…",
    sent: "C'est fait ! Je t'ai envoyé un email : ouvre le lien pour confirmer.",
    already: "Tu es déjà inscrit. À bientôt !",
    failed: "Je n'ai pas pu t'inscrire. Réessaie plus tard.",
    confirmTitle: "Confirme ton inscription",
    confirm: "Je confirme",
    confirmed: "Inscription confirmée. Bienvenue !",
    invalid: "Ce lien n'est plus valide. Inscris-toi à nouveau pour en recevoir un nouveau.",
    back: "Retour à Taoleia",
    privacy: "Désinscription possible à tout moment. Nous ne partageons jamais ton email.",
  },
  es: {
    cta: "Eventos y novedades por email",
    title: "Taormina, en tu bandeja de entrada",
    intro: "Eventos, festivales y consejos de temporada elegidos por Taoleia. Pocos emails, solo cuando merece la pena.",
    email: "Tu email",
    subscribe: "Suscribirme",
    sending: "Enviando…",
    sent: "¡Listo! Te he enviado un email: abre el enlace para confirmar.",
    already: "Ya estás suscrito. ¡Hasta pronto!",
    failed: "No he podido suscribirte. Inténtalo más tarde.",
    confirmTitle: "Confirma tu suscripción",
    confirm: "Confirmo",
    confirmed: "Suscripción confirmada. ¡Bienvenido!",
    invalid: "Este enlace ya no es válido. Suscríbete de nuevo para recibir uno nuevo.",
    back: "Volver a Taoleia",
    privacy: "Puedes darte de baja cuando quieras. Nunca compartimos tu email.",
  },
  de: {
    cta: "Events und News per E-Mail",
    title: "Taormina, in deinem Postfach",
    intro: "Events, Festivals und saisonale Tipps, ausgewählt von Taoleia. Wenige E-Mails, nur wenn es sich lohnt.",
    email: "Deine E-Mail",
    subscribe: "Abonnieren",
    sending: "Senden…",
    sent: "Erledigt! Ich habe dir eine E-Mail geschickt: Öffne den Link zur Bestätigung.",
    already: "Du bist bereits angemeldet. Bis bald!",
    failed: "Die Anmeldung hat nicht geklappt. Bitte versuche es später erneut.",
    confirmTitle: "Bestätige dein Abo",
    confirm: "Bestätigen",
    confirmed: "Abo bestätigt. Willkommen!",
    invalid: "Dieser Link ist nicht mehr gültig. Melde dich erneut an, um einen neuen zu erhalten.",
    back: "Zurück zu Taoleia",
    privacy: "Jederzeit abbestellbar. Wir geben deine E-Mail niemals weiter.",
  },
};

export const HOW_IT_WORKS: Record<Lang, { title: string; paragraphs: string[] }> = {
  it: {
    title: "Come Taoleia sceglie i luoghi",
    paragraphs: [
      "Taoleia parte da quello che cerchi. Se chiedi di un luogo preciso, cerca quel luogo. Per una richiesta più ampia, dà priorità alle attività più pertinenti.",
      "Tra proposte ugualmente pertinenti, Taoleia può dare precedenza alle attività con una sponsorizzazione attiva. L’etichetta «Partner», quando visibile, segnala queste attività.",
      "Le sponsorizzazioni non cambiano i fatti riportati nelle schede né le recensioni.",
    ],
  },
  en: {
    title: "How Taoleia chooses places",
    paragraphs: [
      "Taoleia starts with what you’re looking for. If you ask for a specific place, she looks for it. For broader requests, she prioritises the most relevant places.",
      "When options are equally relevant, Taoleia may give priority to places with an active sponsorship. The Partner label identifies these places when it is displayed.",
      "Sponsorship never changes the facts shown on cards or the reviews.",
    ],
  },
  fr: {
    title: "Comment Taoleia choisit les lieux",
    paragraphs: [
      "Taoleia part de votre demande. Si vous cherchez un lieu précis, elle le recherche. Pour une demande plus large, elle privilégie les lieux les plus pertinents.",
      "À pertinence égale, Taoleia peut donner la priorité aux lieux bénéficiant d’un partenariat actif. La mention « Partenaire », lorsqu’elle est affichée, signale ces lieux.",
      "Le partenariat ne modifie ni les faits présentés dans les fiches ni les avis.",
    ],
  },
  es: {
    title: "Cómo elige Taoleia los lugares",
    paragraphs: [
      "Taoleia parte de lo que buscas. Si preguntas por un lugar concreto, lo busca. Para peticiones más amplias, da prioridad a los lugares más pertinentes.",
      "Entre opciones igualmente pertinentes, Taoleia puede dar prioridad a los lugares con un patrocinio activo. La etiqueta «Colaborador», cuando aparece, señala estos lugares.",
      "El patrocinio no cambia los datos de las fichas ni las reseñas.",
    ],
  },
  de: {
    title: "Wie Taoleia Orte auswählt",
    paragraphs: [
      "Taoleia richtet sich nach deiner Anfrage. Wenn du nach einem bestimmten Ort fragst, sucht sie genau diesen Ort. Bei allgemeineren Anfragen haben die relevantesten Orte Vorrang.",
      "Bei gleich relevanten Vorschlägen kann Taoleia Orte mit einem aktiven Sponsoring bevorzugen. Das Label „Partner“ kennzeichnet solche Orte, wenn es angezeigt wird.",
      "Sponsoring ändert weder die Fakten in den Einträgen noch die Bewertungen.",
    ],
  },
};

type ItineraryCopy = {
  day: string; days: (count: number) => string; open: string; directions: string; map: string; link: string;
  free: string; price: (value: string) => string; incomplete: string; minutes: (count: number) => string;
  until: (time: string) => string; hours: string; tip: string; booking: string; notes: string;
  bestTime: string;
  difficulty: Record<import("./itinerary").Difficulty, string>;
  travel: Record<import("./itinerary").TravelMode, [string, (count: number) => string]>;
};

export const ITINERARY: Record<Lang, ItineraryCopy> = {
  it: {
    day: "Giorno", days: (n) => `${n} ${n === 1 ? "giorno" : "giorni"}`, open: "Apri scheda",
    directions: "Indicazioni", map: "Vedi sulla mappa", link: "Visita il sito", free: "Gratis", price: (v) => `Circa ${v} a persona`,
    incomplete: "+ voci non indicate", minutes: (n) => `${n} min`, until: (t) => `Fino alle ${t}`,
    hours: "Orari di apertura", tip: "Il consiglio di Taoleia", booking: "Serve prenotare", notes: "Prima di partire", bestTime: "Momento ideale",
    difficulty: { easy: "Facile", moderate: "Moderato", demanding: "Impegnativo" },
    travel: { walk: ["A piedi", (n) => `${n} min a piedi`], car: ["In auto", (n) => `${n} min in auto`],
      bus: ["In autobus", (n) => `${n} min in autobus`], boat: ["In barca", (n) => `${n} min in barca`],
      cable_car: ["In funivia", (n) => `${n} min in funivia`], train: ["In treno", (n) => `${n} min in treno`] },
  },
  en: {
    day: "Day", days: (n) => `${n} ${n === 1 ? "day" : "days"}`, open: "Open place",
    directions: "Directions", map: "View on map", link: "Visit website", free: "Free", price: (v) => `About ${v} per person`,
    incomplete: "+ unlisted costs", minutes: (n) => `${n} min`, until: (t) => `Until ${t}`,
    hours: "Opening hours", tip: "Taoleia’s tip", booking: "Booking required", notes: "Before you go", bestTime: "Best time",
    difficulty: { easy: "Easy", moderate: "Moderate", demanding: "Demanding" },
    travel: { walk: ["On foot", (n) => `${n} min on foot`], car: ["By car", (n) => `${n} min by car`],
      bus: ["By bus", (n) => `${n} min by bus`], boat: ["By boat", (n) => `${n} min by boat`],
      cable_car: ["By cable car", (n) => `${n} min by cable car`], train: ["By train", (n) => `${n} min by train`] },
  },
  fr: {
    day: "Jour", days: (n) => `${n} ${n === 1 ? "jour" : "jours"}`, open: "Ouvrir la fiche",
    directions: "Itinéraire", map: "Voir sur la carte", link: "Voir le site", free: "Gratuit", price: (v) => `Environ ${v} par personne`,
    incomplete: "+ frais non indiqués", minutes: (n) => `${n} min`, until: (t) => `Jusqu’à ${t}`,
    hours: "Horaires d’ouverture", tip: "Le conseil de Taoleia", booking: "Réservation obligatoire", notes: "Avant de partir", bestTime: "Moment idéal",
    difficulty: { easy: "Facile", moderate: "Modéré", demanding: "Exigeant" },
    travel: { walk: ["À pied", (n) => `${n} min à pied`], car: ["En voiture", (n) => `${n} min en voiture`],
      bus: ["En bus", (n) => `${n} min en bus`], boat: ["En bateau", (n) => `${n} min en bateau`],
      cable_car: ["En téléphérique", (n) => `${n} min en téléphérique`], train: ["En train", (n) => `${n} min en train`] },
  },
  es: {
    day: "Día", days: (n) => `${n} ${n === 1 ? "día" : "días"}`, open: "Ver el lugar",
    directions: "Cómo llegar", map: "Ver en el mapa", link: "Visitar el sitio", free: "Gratis", price: (v) => `Unos ${v} por persona`,
    incomplete: "+ costes sin indicar", minutes: (n) => `${n} min`, until: (t) => `Hasta las ${t}`,
    hours: "Horario de apertura", tip: "El consejo de Taoleia", booking: "Reserva obligatoria", notes: "Antes de salir", bestTime: "Mejor momento",
    difficulty: { easy: "Fácil", moderate: "Moderado", demanding: "Exigente" },
    travel: { walk: ["A pie", (n) => `${n} min a pie`], car: ["En coche", (n) => `${n} min en coche`],
      bus: ["En autobús", (n) => `${n} min en autobús`], boat: ["En barco", (n) => `${n} min en barco`],
      cable_car: ["En teleférico", (n) => `${n} min en teleférico`], train: ["En tren", (n) => `${n} min en tren`] },
  },
  de: {
    day: "Tag", days: (n) => `${n} ${n === 1 ? "Tag" : "Tage"}`, open: "Ort öffnen",
    directions: "Wegbeschreibung", map: "Auf der Karte ansehen", link: "Website besuchen", free: "Kostenlos", price: (v) => `Ca. ${v} pro Person`,
    incomplete: "+ nicht angegebene Kosten", minutes: (n) => `${n} Min.`, until: (t) => `Bis ${t} Uhr`,
    hours: "Öffnungszeiten", tip: "Taoleias Tipp", booking: "Reservierung erforderlich", notes: "Vor dem Start", bestTime: "Beste Zeit",
    difficulty: { easy: "Leicht", moderate: "Mittelschwer", demanding: "Anspruchsvoll" },
    travel: { walk: ["Zu Fuß", (n) => `${n} Min. zu Fuß`], car: ["Mit dem Auto", (n) => `${n} Min. mit dem Auto`],
      bus: ["Mit dem Bus", (n) => `${n} Min. mit dem Bus`], boat: ["Mit dem Boot", (n) => `${n} Min. mit dem Boot`],
      cable_car: ["Mit der Seilbahn", (n) => `${n} Min. mit der Seilbahn`], train: ["Mit dem Zug", (n) => `${n} Min. mit dem Zug`] },
  },
};

type BookingCopy = {
  title: string; name: string; email: string; phone: string; date: string; time: string; party: string;
  notes: string; privacy: string; send: string; sending: string; pending: string; confirmed: string; declined: string;
  emailUnavailable: string; invalid: string; unavailable: string; limited: string; error: string;
  /** Always shown: this is a request, not a booking. */
  notice: string; call: string; nextSteps: string;
  rules: { party: (n: number) => string; hours: (from: string | null, to: string | null) => string; notice: (h: number) => string };
};

export const BOOKING: Record<Lang, BookingCopy> = {
  it: {
    title: "Richiedi una prenotazione", name: "Nome e cognome", email: "Email", phone: "Telefono (facoltativo)",
    date: "Data", time: "Ora locale", party: "Persone", notes: "Note (facoltative)",
    privacy: "Acconsento a inviare questi dati alla struttura per gestire la mia richiesta.",
    send: "Invia richiesta", sending: "Invio…",
    pending: "Richiesta inviata. Attenzione: non è ancora una prenotazione. Il tavolo o il posto è confermato solo quando la struttura risponde: riceverai l’esito via email.",
    confirmed: "La struttura ha confermato la tua prenotazione.", declined: "La struttura non può accettare la tua richiesta.",
    emailUnavailable: "Richiesta registrata. Non è stato possibile inviare tutte le email.",
    invalid: "Controlla i dati inseriti e il consenso.", unavailable: "Questo luogo non accetta richieste di prenotazione.",
    limited: "Hai inviato troppe richieste. Riprova tra qualche minuto.", error: "Non è stato possibile inviare la richiesta. Riprova.",
    notice: "Questa è una richiesta di prenotazione, non una prenotazione confermata. La struttura ti risponderà via email.",
    call: "Per una risposta immediata puoi chiamare", nextSteps: "Se non ricevi risposta, chiama la struttura prima di presentarti.",
    rules: { party: (n) => `Massimo ${n} persone`, hours: (a, b) => a && b ? `Orari richiedibili: ${a}–${b}` : a ? `Dalle ${a}` : `Entro le ${b}`, notice: (h) => `Preavviso minimo: ${h} ore` },
  },
  en: {
    title: "Request a booking", name: "Full name", email: "Email", phone: "Phone (optional)",
    date: "Date", time: "Local time", party: "Guests", notes: "Notes (optional)",
    privacy: "I consent to sharing these details with the venue to handle my request.",
    send: "Send request", sending: "Sending…", pending: "Request sent. Please note: this is not a booking yet. Your table or spot is only confirmed when the venue replies; you will get the answer by email.",
    confirmed: "The venue has confirmed your booking.", declined: "The venue couldn’t accept your request.",
    emailUnavailable: "Your request was saved. Some emails could not be sent.",
    invalid: "Check your details and consent.", unavailable: "This venue isn't accepting booking requests.",
    limited: "You've sent too many requests. Try again in a few minutes.", error: "Your request could not be sent. Please try again.",
    notice: "This is a booking request, not a confirmed booking. The venue will reply by email.",
    call: "For an immediate answer you can call", nextSteps: "If you get no reply, call the venue before you go.",
    rules: { party: (n) => `Up to ${n} guests`, hours: (a, b) => a && b ? `Requests from ${a} to ${b}` : a ? `From ${a}` : `Until ${b}`, notice: (h) => `At least ${h} hours in advance` },
  },
  fr: {
    title: "Demander une réservation", name: "Nom complet", email: "E-mail", phone: "Téléphone (facultatif)",
    date: "Date", time: "Heure locale", party: "Personnes", notes: "Notes (facultatives)",
    privacy: "J’accepte de partager ces données avec l’établissement pour traiter ma demande.",
    send: "Envoyer la demande", sending: "Envoi…", pending: "Demande envoyée. Attention : ce n’est pas encore une réservation. Elle n’est confirmée que lorsque l’établissement répond ; vous recevrez la réponse par e-mail.",
    confirmed: "L’établissement a confirmé votre réservation.", declined: "L’établissement n’a pas pu accepter votre demande.",
    emailUnavailable: "Votre demande a été enregistrée. Certains e-mails n’ont pas pu être envoyés.",
    invalid: "Vérifiez les données saisies et votre consentement.", unavailable: "Cet établissement n’accepte pas les demandes de réservation.",
    limited: "Trop de demandes. Réessayez dans quelques minutes.", error: "La demande n’a pas pu être envoyée. Réessayez.",
    notice: "Ceci est une demande de réservation, pas une réservation confirmée. L’établissement vous répondra par e-mail.",
    call: "Pour une réponse immédiate, vous pouvez appeler", nextSteps: "Sans réponse, appelez l’établissement avant de vous y rendre.",
    rules: { party: (n) => `${n} personnes maximum`, hours: (a, b) => a && b ? `Demandes de ${a} à ${b}` : a ? `À partir de ${a}` : `Jusqu’à ${b}`, notice: (h) => `Au moins ${h} heures à l’avance` },
  },
  es: {
    title: "Solicitar una reserva", name: "Nombre completo", email: "Correo electrónico", phone: "Teléfono (opcional)",
    date: "Fecha", time: "Hora local", party: "Personas", notes: "Notas (opcionales)",
    privacy: "Acepto compartir estos datos con el establecimiento para gestionar mi solicitud.",
    send: "Enviar solicitud", sending: "Enviando…", pending: "Solicitud enviada. Atención: todavía no es una reserva. Solo queda confirmada cuando el establecimiento responda; recibirás la respuesta por correo.",
    confirmed: "El establecimiento ha confirmado tu reserva.", declined: "El establecimiento no ha podido aceptar tu solicitud.",
    emailUnavailable: "Tu solicitud se ha guardado. No se pudieron enviar todos los correos.",
    invalid: "Revisa los datos y el consentimiento.", unavailable: "Este establecimiento no acepta solicitudes de reserva.",
    limited: "Demasiadas solicitudes. Vuelve a intentarlo en unos minutos.", error: "No se pudo enviar la solicitud. Inténtalo de nuevo.",
    notice: "Esto es una solicitud de reserva, no una reserva confirmada. El establecimiento te responderá por correo.",
    call: "Para una respuesta inmediata puedes llamar", nextSteps: "Si no recibes respuesta, llama al establecimiento antes de ir.",
    rules: { party: (n) => `Máximo ${n} personas`, hours: (a, b) => a && b ? `Solicitudes de ${a} a ${b}` : a ? `Desde las ${a}` : `Hasta las ${b}`, notice: (h) => `Con al menos ${h} horas de antelación` },
  },
  de: {
    title: "Reservierung anfragen", name: "Vollständiger Name", email: "E-Mail", phone: "Telefon (optional)",
    date: "Datum", time: "Ortszeit", party: "Personen", notes: "Anmerkungen (optional)",
    privacy: "Ich willige ein, dass diese Daten zur Bearbeitung meiner Anfrage an den Betrieb übermittelt werden.",
    send: "Anfrage senden", sending: "Wird gesendet…", pending: "Anfrage gesendet. Achtung: Das ist noch keine Reservierung. Sie gilt erst, wenn der Betrieb antwortet; die Antwort kommt per E-Mail.",
    confirmed: "Der Betrieb hat deine Reservierung bestätigt.", declined: "Der Betrieb konnte deine Anfrage nicht annehmen.",
    emailUnavailable: "Deine Anfrage wurde gespeichert. Einige E-Mails konnten nicht gesendet werden.",
    invalid: "Bitte prüfe deine Angaben und die Einwilligung.", unavailable: "Dieser Betrieb nimmt keine Reservierungsanfragen an.",
    limited: "Zu viele Anfragen. Versuche es in ein paar Minuten erneut.", error: "Die Anfrage konnte nicht gesendet werden. Bitte versuche es erneut.",
    notice: "Dies ist eine Reservierungsanfrage, keine bestätigte Reservierung. Der Betrieb antwortet per E-Mail.",
    call: "Für eine sofortige Antwort kannst du anrufen", nextSteps: "Ohne Antwort ruf bitte vor dem Besuch beim Betrieb an.",
    rules: { party: (n) => `Höchstens ${n} Personen`, hours: (a, b) => a && b ? `Anfragen von ${a} bis ${b} Uhr` : a ? `Ab ${a} Uhr` : `Bis ${b} Uhr`, notice: (h) => `Mindestens ${h} Stunden im Voraus` },
  },
};

type BookingRestriction = "closed" | "full" | "partySize" | "bookingTime" | "notice";
export const BOOKING_RESTRICTIONS: Record<Lang, Record<BookingRestriction, string>> = {
  it: {
    closed: "L’attività è chiusa nella data scelta. Seleziona un altro giorno.",
    full: "L’attività è al completo nella data scelta. Seleziona un altro giorno.",
    partySize: "Il numero di persone supera il massimo accettato dall’attività.",
    bookingTime: "L’orario scelto è fuori dalla fascia prenotabile.",
    notice: "La richiesta non rispetta il preavviso minimo dell’attività.",
  },
  en: {
    closed: "This place is closed on the selected date. Choose another day.",
    full: "This place is fully booked on the selected date. Choose another day.",
    partySize: "Your group is larger than this place can accept.",
    bookingTime: "The selected time is outside this place’s booking hours.",
    notice: "This request falls short of the minimum advance notice.",
  },
  fr: {
    closed: "Cet établissement est fermé à la date choisie. Sélectionnez un autre jour.",
    full: "Cet établissement est complet à la date choisie. Sélectionnez un autre jour.",
    partySize: "Votre groupe dépasse la taille maximale acceptée par cet établissement.",
    bookingTime: "L’heure choisie est en dehors des créneaux réservables.",
    notice: "Cette demande ne respecte pas le délai minimum de réservation.",
  },
  es: {
    closed: "El establecimiento está cerrado en la fecha elegida. Selecciona otro día.",
    full: "El establecimiento está completo en la fecha elegida. Selecciona otro día.",
    partySize: "El grupo supera el tamaño máximo admitido por el establecimiento.",
    bookingTime: "La hora elegida queda fuera del horario de reservas.",
    notice: "La solicitud no cumple la antelación mínima exigida.",
  },
  de: {
    closed: "Dieser Ort ist am gewählten Datum geschlossen. Wähle einen anderen Tag.",
    full: "Dieser Ort ist am gewählten Datum ausgebucht. Wähle einen anderen Tag.",
    partySize: "Deine Gruppe überschreitet die zulässige Gruppengröße.",
    bookingTime: "Die gewählte Uhrzeit liegt außerhalb der Buchungszeiten.",
    notice: "Die Anfrage unterschreitet die erforderliche Vorlaufzeit.",
  },
};

const AVAILABILITY_BADGES: Record<Lang, { closed: string; full: string }> = {
  it: { closed: "Chiuso oggi", full: "Completo stasera" },
  en: { closed: "Closed today", full: "Fully booked tonight" },
  fr: { closed: "Fermé aujourd’hui", full: "Complet ce soir" },
  es: { closed: "Cerrado hoy", full: "Completo esta noche" },
  de: { closed: "Heute geschlossen", full: "Heute Abend ausgebucht" },
};

export function availabilityLabel(availability: Availability | undefined, lang: Lang) {
  if (!availability || availability.status === "open") return null;
  const label = AVAILABILITY_BADGES[lang][availability.status];
  return availability.status === "closed" && availability.reason ? `${label} · ${availability.reason}` : label;
}

export const OFFER_REMAINING: Record<Lang, (count: number) => string> = {
  it: (n) => n === 1 ? "1 utilizzo rimanente" : `${n} utilizzi rimanenti`,
  en: (n) => n === 1 ? "1 use left" : `${n} uses left`,
  fr: (n) => n === 1 ? "1 utilisation restante" : `${n} utilisations restantes`,
  es: (n) => n === 1 ? "1 uso restante" : `${n} usos restantes`,
  de: (n) => n === 1 ? "1 Einlösung verfügbar" : `${n} Einlösungen verfügbar`,
};

type PublicPageCopy = {
  place: string; itinerary: string; event: string; location: string; availability: string; availableToday: string;
  ask: string; askPlace: string; planItinerary: string; askEvent: string; openApp: string; venue: string; source: string;
  skip: string; notFound: string;
  planQuestion: (title: string) => string; eventQuestion: (title: string) => string;
  meta: Record<"place" | "itinerary" | "event", string>;
};

export const PUBLIC_PAGE: Record<Lang, PublicPageCopy> = {
  en: {
    place: "Place", itinerary: "Itinerary", event: "Event", location: "Taormina, Sicily",
    availability: "Today", availableToday: "No closure reported today", ask: "Ask Taoleia",
    askPlace: "Ask Taoleia about this place", planItinerary: "Plan it with Taoleia", askEvent: "Ask Taoleia about this event",
    openApp: "Open in the app", venue: "Venue", source: "Source", skip: "Skip to content", notFound: "This page is unavailable.",
    planQuestion: (title) => `Help me plan the itinerary “${title}”.`,
    eventQuestion: (title) => `Tell me about the event “${title}”.`,
    meta: { place: "Discover this place in Taormina with Taoleia.", itinerary: "Explore this Taormina itinerary with Taoleia.", event: "Discover this upcoming event in Taormina with Taoleia." },
  },
  it: {
    place: "Luogo", itinerary: "Itinerario", event: "Evento", location: "Taormina, Sicilia",
    availability: "Oggi", availableToday: "Nessuna chiusura segnalata oggi", ask: "Chiedi a Taoleia",
    askPlace: "Chiedi a Taoleia di questo luogo", planItinerary: "Pianifica con Taoleia", askEvent: "Chiedi a Taoleia di questo evento",
    openApp: "Apri nell’app", venue: "Luogo dell’evento", source: "Fonte", skip: "Vai al contenuto", notFound: "Questa pagina non è disponibile.",
    planQuestion: (title) => `Aiutami a pianificare l’itinerario «${title}».`,
    eventQuestion: (title) => `Parlami dell’evento «${title}».`,
    meta: { place: "Scopri questo luogo a Taormina con Taoleia.", itinerary: "Esplora questo itinerario a Taormina con Taoleia.", event: "Scopri questo evento in programma a Taormina con Taoleia." },
  },
  fr: {
    place: "Lieu", itinerary: "Itinéraire", event: "Événement", location: "Taormine, Sicile",
    availability: "Aujourd’hui", availableToday: "Aucune fermeture signalée aujourd’hui", ask: "Demandez à Taoleia",
    askPlace: "Interrogez Taoleia sur ce lieu", planItinerary: "Planifiez avec Taoleia", askEvent: "Interrogez Taoleia sur cet événement",
    openApp: "Ouvrir dans l’application", venue: "Lieu de l’événement", source: "Source", skip: "Aller au contenu", notFound: "Cette page est indisponible.",
    planQuestion: (title) => `Aide-moi à planifier l’itinéraire « ${title} ».`,
    eventQuestion: (title) => `Parle-moi de l’événement « ${title} ».`,
    meta: { place: "Découvrez ce lieu à Taormine avec Taoleia.", itinerary: "Explorez cet itinéraire à Taormine avec Taoleia.", event: "Découvrez cet événement à venir à Taormine avec Taoleia." },
  },
  es: {
    place: "Lugar", itinerary: "Itinerario", event: "Evento", location: "Taormina, Sicilia",
    availability: "Hoy", availableToday: "No se han indicado cierres para hoy", ask: "Pregunta a Taoleia",
    askPlace: "Pregunta a Taoleia por este lugar", planItinerary: "Planifica con Taoleia", askEvent: "Pregunta a Taoleia por este evento",
    openApp: "Abrir en la aplicación", venue: "Lugar del evento", source: "Fuente", skip: "Ir al contenido", notFound: "Esta página no está disponible.",
    planQuestion: (title) => `Ayúdame a planificar el itinerario «${title}».`,
    eventQuestion: (title) => `Háblame del evento «${title}».`,
    meta: { place: "Descubre este lugar de Taormina con Taoleia.", itinerary: "Explora este itinerario en Taormina con Taoleia.", event: "Descubre este próximo evento en Taormina con Taoleia." },
  },
  de: {
    place: "Ort", itinerary: "Route", event: "Veranstaltung", location: "Taormina, Sizilien",
    availability: "Heute", availableToday: "Heute ist keine Schließung gemeldet", ask: "Frag Taoleia",
    askPlace: "Frag Taoleia nach diesem Ort", planItinerary: "Mit Taoleia planen", askEvent: "Frag Taoleia nach dieser Veranstaltung",
    openApp: "In der App öffnen", venue: "Veranstaltungsort", source: "Quelle", skip: "Zum Inhalt", notFound: "Diese Seite ist nicht verfügbar.",
    planQuestion: (title) => `Hilf mir, die Route „${title}“ zu planen.`,
    eventQuestion: (title) => `Erzähl mir von der Veranstaltung „${title}“.`,
    meta: { place: "Entdecke diesen Ort in Taormina mit Taoleia.", itinerary: "Entdecke diese Route durch Taormina mit Taoleia.", event: "Entdecke diese kommende Veranstaltung in Taormina mit Taoleia." },
  },
};

type ShareCopy = { share: string; copy: string; copied: string; manual: string; email: string; text: (title: string) => string };

export const SHARE: Record<Lang, ShareCopy> = {
  en: { share: "Share", copy: "Copy link", copied: "Link copied", manual: "Select and copy the link.", email: "Email", text: (t) => `${t} — found with Taoleia, the voice guide of Taormina` },
  it: { share: "Condividi", copy: "Copia il link", copied: "Link copiato", manual: "Seleziona e copia il link.", email: "Email", text: (t) => `${t} — scoperto con Taoleia, la guida vocale di Taormina` },
  fr: { share: "Partager", copy: "Copier le lien", copied: "Lien copié", manual: "Sélectionnez et copiez le lien.", email: "E-mail", text: (t) => `${t} — à découvrir avec Taoleia, le guide vocal de Taormine` },
  es: { share: "Compartir", copy: "Copiar enlace", copied: "Enlace copiado", manual: "Selecciona y copia el enlace.", email: "Correo", text: (t) => `${t} — descubierto con Taoleia, la guía de voz de Taormina` },
  de: { share: "Teilen", copy: "Link kopieren", copied: "Link kopiert", manual: "Wähle den Link aus und kopiere ihn.", email: "E-Mail", text: (t) => `${t} — entdeckt mit Taoleia, dem Sprachguide für Taormina` },
};

/** Totem: booking requests continue on the visitor's own phone. */
export const KIOSK_HANDOFF: Record<Lang, { title: string; body: string; privacy: string }> = {
  it: { title: "Continua sul tuo telefono", body: "Inquadra il codice con la fotocamera per inviare la richiesta di prenotazione dal tuo telefono.", privacy: "Per la tua privacy, i dati personali non si inseriscono su questo schermo." },
  en: { title: "Continue on your phone", body: "Scan the code with your camera to send the booking request from your own phone.", privacy: "For your privacy, personal details are never entered on this screen." },
  fr: { title: "Continuez sur votre téléphone", body: "Scannez le code avec l’appareil photo pour envoyer la demande de réservation depuis votre téléphone.", privacy: "Pour votre vie privée, aucune donnée personnelle n’est saisie sur cet écran." },
  es: { title: "Continúa en tu teléfono", body: "Escanea el código con la cámara para enviar la solicitud de reserva desde tu teléfono.", privacy: "Por tu privacidad, los datos personales no se introducen en esta pantalla." },
  de: { title: "Weiter auf deinem Handy", body: "Scanne den Code mit der Kamera, um die Reservierungsanfrage von deinem Handy zu senden.", privacy: "Zum Schutz deiner Daten werden auf diesem Bildschirm keine persönlichen Angaben eingegeben." },
};

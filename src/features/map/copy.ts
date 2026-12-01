import type { Lang } from "@/lib/i18n";

type MapCopy = {
  search: string; filters: string; all: string; nearby: string; locating: string; denied: string; locationFailed: string;
  here: string; radius: string; routes: string; noRoute: string; noPlaces: string; places: string; expand: string; shrink: string;
  directions: string; card: string; list: string; partner: string; about: string; retry: string; routeHint: string;
};

export const mapCopy: Record<Lang, MapCopy> = {
  it: {
    search: "Cerca un luogo", filters: "Categorie", all: "Tutte", nearby: "Vicino a me", locating: "Ricerca della posizione…",
    denied: "Permesso di geolocalizzazione negato. Puoi continuare a esplorare la mappa.",
    locationFailed: "Posizione non disponibile. Riprova o esplora la mappa.", here: "La tua posizione",
    radius: "Raggio", routes: "Itinerari a piedi", noRoute: "Nessun itinerario", noPlaces: "Nessun luogo corrisponde ai filtri.",
    places: "Luoghi", expand: "Espandi elenco", shrink: "Riduci elenco", directions: "Indicazioni", card: "Apri scheda",
    list: "Torna ai luoghi", partner: "Partner", about: "Come Taoleia sceglie i luoghi", retry: "Riprova",
    routeHint: "Le linee collegano le tappe sulla mappa. Per il percorso stradale, apri Indicazioni.",
  },
  en: {
    search: "Search for a place", filters: "Categories", all: "All", nearby: "Near me", locating: "Finding your location…",
    denied: "Location permission was denied. You can still explore the map.", locationFailed: "Location unavailable. Try again or explore the map.",
    here: "Your location", radius: "Radius", routes: "Walking itineraries", noRoute: "No itinerary", noPlaces: "No places match these filters.",
    places: "Places", expand: "Expand list", shrink: "Collapse list", directions: "Directions", card: "Open card",
    list: "Back to places", partner: "Partner", about: "How Taoleia chooses places", retry: "Try again",
    routeHint: "Lines connect the stops on the map. Use Directions for the walking route.",
  },
  fr: {
    search: "Rechercher un lieu", filters: "Catégories", all: "Toutes", nearby: "Près de moi", locating: "Recherche de votre position…",
    denied: "Accès à la position refusé. Vous pouvez continuer à explorer la carte.", locationFailed: "Position indisponible. Réessayez ou explorez la carte.",
    here: "Votre position", radius: "Rayon", routes: "Itinéraires à pied", noRoute: "Aucun itinéraire", noPlaces: "Aucun lieu ne correspond aux filtres.",
    places: "Lieux", expand: "Agrandir la liste", shrink: "Réduire la liste", directions: "Itinéraire", card: "Ouvrir la fiche",
    list: "Retour aux lieux", partner: "Partenaire", about: "Comment Taoleia choisit les lieux", retry: "Réessayer",
    routeHint: "Les lignes relient les étapes sur la carte. Ouvrez Itinéraire pour le trajet à pied.",
  },
  es: {
    search: "Buscar un lugar", filters: "Categorías", all: "Todas", nearby: "Cerca de mí", locating: "Buscando tu ubicación…",
    denied: "Permiso de ubicación denegado. Puedes seguir explorando el mapa.", locationFailed: "Ubicación no disponible. Reintenta o explora el mapa.",
    here: "Tu ubicación", radius: "Radio", routes: "Itinerarios a pie", noRoute: "Sin itinerario", noPlaces: "Ningún lugar coincide con los filtros.",
    places: "Lugares", expand: "Ampliar lista", shrink: "Reducir lista", directions: "Indicaciones", card: "Abrir ficha",
    list: "Volver a los lugares", partner: "Colaborador", about: "Cómo elige Taoleia los lugares", retry: "Reintentar",
    routeHint: "Las líneas unen las paradas en el mapa. Abre Indicaciones para ver el trayecto a pie.",
  },
  de: {
    search: "Ort suchen", filters: "Kategorien", all: "Alle", nearby: "In meiner Nähe", locating: "Standort wird ermittelt…",
    denied: "Standortzugriff verweigert. Du kannst die Karte weiter erkunden.", locationFailed: "Standort nicht verfügbar. Versuche es erneut oder erkunde die Karte.",
    here: "Dein Standort", radius: "Radius", routes: "Spazierrouten", noRoute: "Keine Route", noPlaces: "Keine Orte entsprechen den Filtern.",
    places: "Orte", expand: "Liste erweitern", shrink: "Liste einklappen", directions: "Wegbeschreibung", card: "Eintrag öffnen",
    list: "Zurück zu den Orten", partner: "Partner", about: "Wie Taoleia Orte auswählt", retry: "Erneut versuchen",
    routeHint: "Die Linien verbinden die Stationen auf der Karte. Den Fußweg findest du unter Wegbeschreibung.",
  },
};

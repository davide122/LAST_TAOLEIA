import { normalize } from "../activities/text";

// Keep only vocabulary about the visit. Free text can contain names, addresses,
// identifiers and credentials that contact-pattern redaction alone cannot detect.
const vocabulary = new Set(normalize(`
  a ad al alla alle allo agli andare aperto aperta aperti apertura audioguida autobus cena cenare centro chi
  chiude chiusura ci come con cosa costo costa da dal dalla dei del della delle di dove e è ed entrata entrare
  fare fermata giorno giorni gli ha i il in ingresso itinerario l la le lo locale luogo mangiare mare menu
  migliore monumento museo musei orari ora parcheggio passeggiata per piscina posso pranzo prenotare prenotazione
  prezzi prezzo qual quale quando quanto questa questo ristorante ristoranti sera spiaggia spiagge stasera
  storico storia tavolo tempo tragitto treno un una vedere visita visitare vicino vista
  a access activities an and are at beach beaches booking book bus can card center centre charge close closing
  cost day days dinner do does eat entry food for from get guide have history hours how i in is it itinerary
  lunch menu museum museums near night of on open opens opening or park parking place places pool price
  prices restaurant restaurants see sight sights stop table the time to today tonight tour train visit walk what when where which with
  à accès activité aller au aux avec billet bus ce centre combien comment d dans de des dîner du en entrée
  est et faire fermé fermeture guide histoire horaire horaires il itinéraire jour jours la le les manger
  menu musée musées où ouvert ouverture parking plage plages pour près prix quand que quel quelle réserver
  réservation restaurant soir sur table train un une visite visiter voir
  a abierto abre acceso al aparcamiento aquí autobús billete cena cenar centro cierra cierre comer cómo
  con cuánto de del dónde el en entrada es esta está este guía hace hacer historia hora horario horarios
  itinerario ir la las los menú museo museos noche o para paseo playa playas por precio precios que qué
  reserva reservar restaurante ruta se sitios tiene tren un una ver visita visitar
  ab an am auf aus bahn besuch besuchen bus das der die ein eine eintritt essen fahrplan finden für geöffnet
  gesperrt heute ich in ist kann kostet kosten mit museum museen nach nähe offen öffnet öffnungszeiten oder
  parkplatz preis preise reservieren restaurant route schließt sehenswürdigkeit sehen speisekarte strand
  stunde stunden tagesroute tisch und um von wann was welche wie wo zug zum zur
`).trim().split(/\s+/));

export function anonymizeQuestion(text: string) {
  const clean = text
    .replace(/\b(?:mozilla|chrome|safari|curl|firefox)\/[\s\S]*/gi, "…")
    .replace(/(?:https?:\/\/|www\.)\S+|\S+@\S+|[\p{L}\p{N}_.:-]*\p{N}[\p{L}\p{N}_.:-]*/gu, "…");
  return clean
    .replace(/[\p{L}\p{M}]+/gu, (word) => vocabulary.has(normalize(word)) ? word : "…")
    .replace(/[^\p{L}\p{M}\s'’?!,…]/gu, " ")
    .replace(/…(?:[\s'’,.-]*…)+/g, "…")
    .replace(/\s+/g, " ")
    .trim();
}

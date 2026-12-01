# Sponsorship

- Added `db/migrations/002_sponsorship.sql` for payment history, coverage dates, and the recording admin. `test/global-setup.ts` applies both migrations twice and loads `test/fixtures/sponsorship-seed.sql` afterwards. Apply 002 before deploying this code.
- Added the calculator and batched lookup in `src/server/sponsorship/`. Payment coverage uses inclusive dates in Taormina. Partial months are prorated by the number of days in each calendar month. The calculator takes dated amounts so it can exclude expired or future coverage and sum the monthly equivalents, then returns `min(1, sqrt(monthly EUR / 300))`.
- Updated `src/server/activities/` and `src/server/agent/`. Exact names retain priority. The sponsorship bonus breaks relevance ties and is capped at 10% of the relevance threshold. Suggestions rotate daily among equally relevant sponsors within the same tenth of the weight scale. Tool results contain place details only. Visitors can tap suggested names to request a card.
- Added payment registration, history and confirmed deletion under `src/app/admin/(panel)/activities/`. The activities list has status filters. The overview in `src/app/admin/(panel)/page.tsx` shows EUR receipts by payment date, active sponsors and covers ending within 30 days. The admin queries and UI helpers are in `src/server/admin/` and `src/features/admin/`.

## Verification

- `npm run typecheck` and `npm run lint` passed.
- All 64 tests passed using PGlite and the fake OpenAI responses over temporary in-process transports. The standard test command hit a sandbox denial when binding a loopback port.
- The production build passed with Next's webpack option and cached Fraunces and Inter assets. The standard Turbopack build remains unverified because the sandbox blocks Google Fonts and the port used by Turbopack's font mock.
- No production database was contacted. Activity deletion cascades to its payment history. Revenue and ranking use EUR records.
- The sandbox also denies writes to the linked worktree's Git index. The commits use a temporary index. If Git shows staged reversals in the linked worktree, `git reset --mixed HEAD` from a regular terminal synchronizes the index while preserving source files.

## Backoffice, mappa e trasparenza

- Applicare `db/migrations/003_backoffice.sql` dopo 002. La migrazione aggiunge i ruoli, il registro, l’impostazione di trasparenza, le miniature facoltative e gli indici. Gli utenti esistenti conservano il ruolo `admin`. Gli amministratori possono assegnare `editor` ai redattori. Il ruolo attuale viene letto dal database anche con una sessione già aperta.
- La lista delle attività mostra 50 righe per pagina e conserva ricerca, filtri e ordinamento nella URL. Le operazioni in blocco usano la selezione della pagina. L’AI traduce una lingua alla volta e mostra l’avanzamento. La ricerca di posizioni usa i link Maps salvati. L’editor ha un’anteprima dal vivo e avvisa se ci sono modifiche da salvare. La duplicazione copia i contenuti, le immagini, le coordinate e le traduzioni. La copia ha un nuovo identificativo ed è subito in guida, come una nuova attività. Pagamenti, statistiche e storico rimangono associati all’originale.
- Il registro salva operatore, tipo di modifica, entità, ID e un riepilogo fisso nella stessa transazione della scrittura. Le password, le note dei pagamenti e i testi delle schede non entrano nel registro.
- Le statistiche usano le occorrenze nelle schede registrate in `conversation_messages.metadata.cards`. Un’apertura equivale a una scheda mostrata da Taoleia in chat. La domanda associata è il messaggio utente precedente nella stessa conversazione. Le settimane iniziano di lunedì nel fuso di Roma. Il report usa un intervallo inclusivo e include i pagamenti per data di incasso. Nelle domande da stampare vengono oscurati email e numeri di telefono riconoscibili. Rileggere i testi prima di condividere il PDF.
- Partner e CSV espongono gli incassi in euro. Il costo per apertura usa la quota dei pagamenti in euro attribuita ai giorni di copertura negli ultimi 30 giorni e il conteggio delle schede nello stesso periodo. Con zero aperture il valore è vuoto nel CSV.
- La mappa carica punti e itinerari con una richiesta. Le tappe si abbinano per nome italiano e le linee collegano le tappe geolocalizzate. Indirizzo, orari e scheda completa si caricano alla selezione. Le miniature si possono indicare nell’editor. Geolocalizzazione e calcolo delle distanze avvengono nel browser dopo il tocco su «Vicino a me». Configurazione tile e attribuzione nel README.
- Per chi gestisce la chat, `ActivityCard.partner?: boolean` vale `true` quando la sponsorizzazione EUR è attiva e «Mostra l’etichetta Partner» è abilitato. In tutti gli altri casi il campo è omesso. Renderizzare un’etichetta discreta nella scheda della chat. Il backend controlla il flag anche quando riusa una scheda dalla cache. La mappa applica già l’etichetta in elenco e nella scheda. Il CDN può mostrare i dati precedenti per un massimo di cinque minuti. La pagina `/come-funziona` è disponibile in italiano, inglese, francese, spagnolo e tedesco.

### Costi da monitorare

- **OpenAI**. Una traduzione in blocco può generare quattro richieste per scheda. Conservare un hash dei campi italiani tradotti per lingua e saltare le richieste se il testo è identico all’ultima traduzione confermata.
- **ElevenLabs**. Le audioguide riproducono spesso lo stesso testo. Conservare audio e allineamento per hash di testo, lingua, voce e modello, con invalidazione quando cambia l’audioguida.
- **Neon**. Le statistiche su JSONB leggono lo storico dei messaggi e gli indici GIN aumentano le scritture. Misurare i piani con dati rappresentativi e passare a un riepilogo giornaliero per attività se scansioni e indici iniziano a dominare il consumo.
- **Vercel**. Le risposte vocali inviano l’audio in base64 e fanno passare i byte attraverso le funzioni. Servire le audioguide pre-generate da object storage con URL versionati ridurrebbe invocazioni e banda delle funzioni.

### Verifica della seconda fase

- `npm test`, `npm run typecheck` e `npm run lint` passano. I test usano PGlite nel processo, applicano 001–003 due volte e simulano OpenAI via SSE senza aprire porte o usare credenziali.
- `npx next build --webpack` passa con Tailwind compilato e i subset latini di Inter e Fraunces serviti localmente. `npx next build` con Turbopack si ferma nel sandbox su `binding to a port: Operation not permitted` nel worker del loader CSS.
- Le verifiche hanno usato il database in memoria. I commit sono locali. Il sandbox impedisce la riscrittura dell’indice Git del worktree collegato, quindi lo stato dell’indice può ancora mostrare le inversioni descritte sopra.

## Foto, tipi di luogo, area partner, prenotazioni e itinerari

### Migrazioni e configurazione

Applicare in ordine `001_baseline.sql`, `002_sponsorship.sql`, `003_backoffice.sql`, `004_activity_images.sql`, `004_partner_bookings.sql`, `004_place_kinds.sql` e `004_visitor_itineraries.sql`. Le 004 aggiungono campi, tabelle e indici. Le attività esistenti sono generiche e gli itinerari precedenti restano in bozza, incluso «nuovo test».

- Le uniche nuove variabili applicative sono `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY` e `CLOUDINARY_API_SECRET`, documentate in `.env.example`. `POST /api/admin/activities/upload-signature` è riservata ad amministratori e redattori. Il browser invia i file direttamente alla cartella dinamica `taoleia/activities/{id}`. Per una nuova attività, salvare prima la scheda. Sul salvataggio, il backend verifica in blocco gli ID, le URL, il formato e la dimensione delle nuove foto. Le foto Cloudinary sono consegnate con trasformazioni dedicate, comprese le schede chat da 800 × 450 px. Le URL incollate restano supportate. Le foto senza testo alternativo continuano a essere visibili e vanno descritte al prossimo salvataggio della scheda.
- `/partner/login`, `/partner/password` e `/partner` usano la sessione separata `taoleia-partner`. Le route POST sono `/api/partner/auth/login`, `/api/partner/auth/password` e `/api/partner/auth/logout`. Le sessioni decadono al reset o alla disabilitazione dell’account. La pagina e `GET /api/partner/bookings/export` usano l’ID attività della sessione e risposte private con `no-store`. In `/admin/settings` impostare l’indirizzo per «Rinnova» e la visibilità degli importi.
- `POST /api/bookings` accetta `activityId`, `visitorName`, `email`, `phone?`, `date` in formato ISO, `time` in formato HH:MM, `partySize`, `notes?`, `language`, `consent: true`, `requestKey?` (UUID per ripetere una richiesta senza duplicarla) e il campo esca `website?`. Il successo registra una richiesta in attesa, con `emailDelivered: false` se una delle notifiche non parte. Lo staff vede tutte le richieste in `/admin/bookings`. Il README propone la cancellazione giornaliera dopo 180 giorni dalla data di prenotazione. Il deploy deve configurare il job.
- Le aperture si basano sulle schede emesse in chat, con settimane e finestre calcolate nel fuso di Roma. Il rango include tutti i luoghi della categoria. La quota usa i nomi restituiti dagli strumenti che sono diventati suggerimenti cliccabili, registrati in `metadata.suggestions` da questa versione. Le domande conservano solo parole comuni legate alla visita e oscurano il resto. I dati della conversazione usati per collegare le domande rimangono lato server.
- Le tappe si collegano salvando l’itinerario quando il titolo corrisponde in modo univoco a un nome, ignorando maiuscole e minuscole. Lo staff può scegliere un’attività diversa o nessuna. La mappa usa gli ID salvati per i soli itinerari pubblicati. `suggest_itinerary({ topic })` restituisce fino a due itinerari pubblicati pertinenti. `open_itinerary({ itinerary_id })` verifica nuovamente la pubblicazione quando il modello ne sceglie uno.

### Contratto per chi integra la chat

- `ActivityCard.kind` contiene una chiave del registro `PLACE_KINDS` o `null` per una scheda generica. `ActivityCard.facts` è una lista breve di `{ label: string, value: string }` già costruita nella lingua della scheda. I valori liberi usano la traduzione inserita dallo staff e ricadono sull’italiano se manca. I contatti per le prenotazioni sono esclusi da `facts`. I campi standard non applicabili al tipo arrivano come `null`.
- `request_booking({ activity_id })` restituisce la disponibilità e, se presente, emette `{ type: "booking", activityId: number, activityName: string }`. Montare `BookingForm` da `src/features/booking/BookingForm.tsx` con `{ activityId, activityName, lang, onDone }`. `onDone()` scatta a richiesta registrata, anche se SMTP segnala un mancato invio. Se si smonta il modulo a quel punto, mostrare la conferma di ricezione nell’interfaccia. I dati personali e il consenso si raccolgono nel modulo.
- `{ type: "itinerary", itinerary }` porta `{ id, title, description, days, durationLabel?, stops: [{ title, day, start, end, activityId?, description? }] }`. `day` parte da uno e gli orari sono locali. Montare `ItineraryCard` da `src/features/itinerary/ItineraryCard.tsx` con `{ itinerary, lang, onOpenPlace }`. `onOpenPlace(activityId)` scatta sulla tappa collegata. I testi editoriali degli itinerari vengono mostrati come salvati dallo staff. I nomi delle tappe collegate che coincidono con il nome dell’attività usano la traduzione della scheda, quando presente.
- I due componenti e gli eventi sono pronti per l’integrazione dell’ingegnere della chat.

### Limiti operativi

- Le firme sono vincolate al percorso e al formato. Cloudinary riceve direttamente i byte, quindi un limite rigido prima dello stoccaggio richiede una quota per immagine configurata anche sul prodotto Cloudinary. L’app blocca le immagini oltre 10 MB e le rifiuta al salvataggio dopo la verifica della dimensione effettiva. La rimozione dall’editor agisce sul database. Gli originali rimangono su Cloudinary e gli upload abbandonati possono richiedere pulizia. [Cloudinary upload limits](https://cloudinary.com/documentation/upload_widget_reference)
- Le email usano SMTP in fase di richiesta o risposta. Gli errori lasciano intatto lo stato già salvato e non partono reinvii automatici. Il partner può ricontattare il visitatore dalla dashboard. I limiti per IP condividono il contatore in memoria della singola istanza. Impostare SMTP e il recapito per le notifiche prima di abilitare le prenotazioni.
- La cache CDN della mappa può conservare un itinerario pubblicato in precedenza fino alla scadenza, normalmente cinque minuti. L’agente verifica direttamente lo stato di pubblicazione.

### Verifica della terza fase

- `npm test` con 80 test, `npm run typecheck`, `npm run lint` e `npx next build` passano. I test applicano le migrazioni due volte su PGlite e simulano OpenAI, Cloudinary e SMTP. Coprono l’isolamento tra attività partner, CSV e decisioni comprese, il consumo della password temporanea, la revoca della sessione e l’esclusione delle bozze dagli strumenti dell’agente.
- Nel sandbox macOS il build Turbopack esegue il loader Tailwind in thread perché il processo figlio non può aprire il socket locale. L’opzione è limitata al build nel sandbox. Next segnala un possibile problema di terminazione dei thread nelle versioni recenti di Node. Il build di questa fase è completato con l’avviso.
- Le verifiche non usano un database reale o credenziali Cloudinary e SMTP. I commit usano l’indice Git temporaneo descritto sopra. L’indice originale del worktree conserva le modifiche già presenti.

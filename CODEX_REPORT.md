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

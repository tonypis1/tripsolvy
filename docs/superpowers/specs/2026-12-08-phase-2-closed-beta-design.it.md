# Fase 2 — Beta chiusa dell'MVP: design

> Stato: **BOZZA — in attesa di approvazione del fondatore.**
> Si basa su: [`PRODUCT_SPEC.md`](../../PRODUCT_SPEC.md) (§3–§16, §18), [`ARCHITECTURE.md`](../../ARCHITECTURE.md), [`PLAN.md`](../../PLAN.md) Fase 2, decisioni D5–D9, D14, D16–D20, D34–D36 in [`DECISIONS.md`](../../DECISIONS.md). Inglese (riferimento): [`…-design.md`](2026-12-08-phase-2-closed-beta-design.md).
> Spec di prodotto e architettura sono state approvate il 2026-12-02 e restano il riferimento per **cosa** fa ogni funzione. Questo documento fissa **come si consegna la Fase 2**: perimetro, ordine, rilascio, cosa è cambiato dal 2 dicembre e cosa resta a chi costruisce.
> Le voci marcate **[scelta di Claude]** sono proposte che il fondatore può cambiare prima dell'approvazione.

---

## 1. Intento

Trasformare il sito pubblico in un'app funzionante per una **beta chiusa, gratuita e solo su invito** di circa 50 persone scelte dalla waitlist (D14). Usano **Now** e **Check** davvero, nei loro weekend in città. Il paywall e Stripe Checkout funzionano in **modalità test**, con l'etichetta "beta — nessun addebito reale", così misuriamo quanti comprerebbero.

L'obiettivo del fondatore sono gli **utenti paganti** (D1). Questa fase è il passo prima: dimostra che le persone vogliono le risposte, e quante arrivano al paywall e "comprano". I pagamenti reali partono dopo la nascita della società (D7) e il via del fondatore (Fase 4).

**Successo per questa fase:**
- circa 50 invitati possono registrarsi, usare Now e Check, vedere storico e risparmi, installare la PWA e fare un checkout di prova, in EN e IT;
- l'AI non inventa mai un luogo;
- la spesa mensile per AI e API resta sotto il tetto di €150 (D6, D16);
- il fondatore riceve un report qualità/costo per scegliere il modello AI (D20) e i numeri reali della beta (richieste, visite al paywall, acquisti di prova).

## 2. Obiettivi, non-obiettivi, anti-obiettivi

**Obiettivi:** tutto ciò che è in PLAN.md Fase 2 (task 2.1–2.18), come specificato in PRODUCT_SPEC §6–§15:
- **Account e accesso:** registrazione/login con Clerk, codici d'invito monouso dalla waitlist e un primo uso anonimo (D9b).
- **Regole d'uso:** quote e diritti (anonimo → gratis 3+3 → Trip Pass / Check Pack / Annual), limiti di frequenza e tetto di budget a gradini con avvisi al fondatore (D16).
- **Check:** foto → scheda verdetto, basata su un dataset curato di prezzi di riferimento per le 5 città (D19).
- **Now:** una proposta + piano B + fino a 3 "gira", scelte solo tra candidati reali di Google Places aperti per almeno altri 45 minuti.
- **Pagamenti in modalità test:** prodotti Stripe, checkout, webhook con idempotenza, Trip Pass attivato al primo uso, portale cliente, revoca in caso di rimborso o contestazione.
- **Storico e condivisione:** storico per viaggio, "minuti / € risparmiati" onesti con "come lo calcoliamo", e schede condivisibili (pagina pubblica `noindex`).
- **App ed email:** PWA installabile con stato offline; email transazionali (benvenuto, ricevuta, pass in scadenza).
- **Funzioni privacy:** spiegazione della posizione, opt-in per ogni foto, cancellazione di storico e account, export dei dati.
- **Misura:** eventi analytics (§15) dopo il consenso; eval e report sui modelli (D20).
- **Legale:** testi legali aggiornati per la beta, rivisti dall'avvocato prima del primo invito (§6).
- **Lancio:** inviti spediti, monitoraggio, un canale per il feedback.

**Non-obiettivi:**
- Pagamenti reali, Stripe Tax e gestione IVA (dopo D7).
- Vote, Plan, Local, Escape (Fase 3); Group Pass (D17).
- App native; notifiche push.
- Pagine SEO per città; link di affiliazione.
- Lingue oltre EN/IT.
- Un pannello admin (al suo posto uno script da riga di comando documentato, spec §9.4).
- Vercel Pro (D36: la beta è gratuita e non commerciale, quindi gira su Hobby).

**Anti-obiettivi (spec §3.3, ripetuti perché valgono per ogni task):**
- **Luoghi:** un luogo consigliato inventato, chiuso o fuori dalla lista dei candidati.
- **Check:** una stima presentata come certezza; un locale nominato o accusato senza dati.
- **Risparmi e pressione:** risparmi senza base dichiarata; streak, sensi di colpa, rinnovi nascosti.
- **Prompt injection:** testo in una foto che cambia il comportamento dell'AI.
- **Privacy:** posizione o foto conservate senza consenso esplicito.
- **Soldi:** spesa oltre il tetto perché un controllo ha ceduto; un addebito reale a un utente della beta.

## 3. Vincoli

- **Stack già costruito** nelle Fasi 0–1:
  - Next.js 16, next-intl, Tailwind 4, Zod 4, Drizzle + Neon (PGlite in locale), Upstash, Resend, PostHog EU dietro consenso.
  - Vitest, Playwright, axe e Lighthouse in CI; pnpm 12 con età minima di rilascio; Node 26; Vercel `fra1`.
  - `eslint.config.mjs` è protetto e non si modifica mai.
- **Convenzioni del progetto (CLAUDE.md):**
  - il nome del brand sta solo in `src/config/brand.ts`, e i testi UI solo in `messages/{en,it}.json`;
  - le variabili d'ambiente si leggono solo da `src/env/server.ts` / `public.ts`;
  - gli errori si registrano solo tramite `src/server/log.ts`;
  - un segreto diventa obbligatorio in produzione solo quando esce la funzione che lo usa.
- **Nuovi servizi da ARCHITECTURE §2:** Clerk, Stripe (test), Anthropic SDK, Google Places API (New), meteo MET Norway, Serwist, Sentry.
  - Ognuno fissato alla versione più recente ammessa dalla regola sull'età di rilascio.
  - Ogni voce **(verify)** si ricontrolla sulla documentazione ufficiale al momento di implementarla (ARCHITECTURE §12).
- **Vercel Hobby (D36):**
  - una sola regione per le funzioni, cron solo giornaliero, limiti d'uso inclusi;
  - prima del Blocco B si verifica il limite attuale di durata delle funzioni rispetto alla chiamata AI più lenta (Check con immagine).
- **Budget:** al massimo €150/mese per AI + Places + meteo (D6), imposto nel codice (D16) e affiancato da tetti di spesa sui fornitori, che imposta il fondatore.
- **Azioni del fondatore necessarie** (guide scritte da Claude, in italiano semplice):
  - un'app Clerk;
  - una chiave API Anthropic con limite di spesa;
  - un progetto Google Cloud con fatturazione, una chiave Places API e un avviso di budget;
  - i prodotti di prova su Stripe;
  - la revisione dei prezzi di riferimento;
  - la scelta del modello dopo l'eval;
  - la revisione dell'avvocato sui testi aggiornati;
  - la scelta e l'invio degli inviti alla beta.

## 4. Approcci considerati

**Pagamenti nella beta**

| | Approccio | Compromesso | Esito |
|---|---|---|---|
| **A** | Beta gratuita, Stripe solo in modalità test; società costituita in parallelo | Si costruisce e si impara subito; ancora niente incassi | **Scelto dal fondatore (2026-12-08)** |
| B | Pagamenti reali già nella beta | Servono prima società, IVA e una seconda revisione legale; incassi prima, partenza più lenta | Scartato |

**Rilascio**

| | Approccio | Compromesso | Esito |
|---|---|---|---|
| **1** | Costruire tutta la Fase 2, poi aprire a ~50 persone in una volta | Il più semplice da gestire; il primo feedback reale arriva solo alla fine | **Scelto dal fondatore (2026-12-08)** |
| 2 | Due ondate: ~10–15 persone con Check + Now, poi tutti con il resto | Feedback prima; due giri di inviti, prima versione più scarna | Scartato |
| 3 | Un servizio alla volta (prima Check, poi Now) | Feedback più rapido; il servizio centrale "una risposta" arriva tardi | Scartato |

## 5. Consegna: cinque blocchi, un rilascio [scelta di Claude]

Come nella Fase 1, il lavoro esce in **cinque PR (blocchi)**. Il fondatore approva ogni PR. Ogni blocco si controlla sulla sua anteprima Vercel, dietro il controllo degli inviti. **Nessun utente della beta entra prima del Blocco E.** L'ordine segue le dipendenze: Check viene prima di Now perché non richiede un account Google, e questo dà al fondatore il tempo di configurare Google.

| Blocco | Contenuto (task del PLAN) | Azioni del fondatore durante il blocco |
|---|---|---|
| **A — Fondamenta** | 2.1 modello dati e migrazioni · 2.2 autenticazione Clerk + controllo inviti + primo uso anonimo · 2.3 quote, diritti, limiti di frequenza · 2.4 tetto di budget, misura dei costi, email di avviso al fondatore | Creare l'app Clerk (guida) |
| **B — Livello AI + Check** | 2.5 livello AI (wrapper SDK, prompt versionati, output strutturato + Zod, difese da injection, fallback sui rifiuti, log dei costi) · 2.6 dataset di prezzi di riferimento per le 5 città · 2.7 Check completo · 2.8 eval, metà Check | Chiave Anthropic + limite di spesa; rivedere i prezzi di riferimento; iniziare la configurazione Google Cloud |
| **C — Now** | 2.9 Places + meteo + tempo a piedi · 2.10 Now completo · 2.8 eval, metà Now → report sui modelli (D20) | Chiave Google + avviso di budget; scegliere il modello AI |
| **D — Soldi e memoria** | 2.11 Stripe in modalità test · 2.12 storico, viaggi, risparmi + "come lo calcoliamo" · 2.13 schede condivisibili | Rivedere i prodotti di prova su Stripe |
| **E — Pronti per la beta** | 2.14 PWA · 2.15 email transazionali · 2.16 funzioni privacy · 2.17 eventi analytics · testi legali aggiornati (§6) · 2.18 lancio della beta (inviti, monitoraggio, canale di feedback) | Revisione dell'avvocato; scegliere e spedire gli inviti |

Ogni blocco termina con il "fatto" di PRODUCT_SPEC §16: test verdi, tipi e lint puliti, responsive, WCAG 2.2 AA, EN + IT, documentazione aggiornata, anteprima controllata.

## 6. Legale e privacy per la beta [scelta di Claude sul processo]

La beta tratta dati che i testi approvati non coprono ancora:
- account (Clerk);
- foto inviate al fornitore AI (Anthropic);
- posizione nella richiesta e ricerche di luoghi (Google);
- checkout di prova (Stripe);
- storico delle richieste;
- pagine di verdetto condivise;
- monitoraggio degli errori (Sentry).

Quindi nel Blocco E:
- **Informativa privacy e cookie policy** vengono estese: nuove finalità, fornitori, conservazione (spec §14), trasferimenti. Gli esiti su dove Anthropic tratta i dati e su Clerk in UE (ARCHITECTURE §12 punti 5–6) si scrivono in modo chiaro.
- **Termini d'uso** ricevono una sezione beta: accesso gratuito, solo pagamenti di prova, stime e non certezze, uso corretto.
- **Il processo è lo stesso della Fase 1:**
  1. Claude prepara un pacchetto per la revisione (testi + domande);
  2. il fondatore lo manda all'avvocato;
  3. si applicano le correzioni;
  4. `reviewedByLawyer` torna a `false` mentre i testi cambiati sono in revisione, e di nuovo a `true` all'approvazione.
- **Nessun invito parte prima dell'OK dell'avvocato.**
- Il testo del consenso della waitlist non cambia, quindi `CONSENT_TEXT_VERSION` resta com'è. L'email d'invito alla beta è un messaggio transazionale sulla beta a cui le persone si sono iscritte, ma lo conferma l'avvocato.

## 7. Aspetto dell'app [scelta di Claude]

L'app usa il sistema di brand **Notturno** già costruito (D28): token, caratteri, componenti. La home è il layout a tre pulsanti di PRODUCT_SPEC §6. Vote mostra "in arrivo — entra in lista".

Il fondatore vede ogni schermata sull'anteprima del blocco prima di approvare la PR. I mockup arrivano solo se una schermata pone una vera scelta, per esempio il layout della scheda verdetto o della scheda Now. Non è prevista una consulenza di design.

## 8. Dettagli già decisi nello spec approvato (non si riaprono)

- **Piano gratuito:** 3 Now + 3 Check a persona, per sempre. Il primo uso funziona senza account e conta nel totale (durante la beta, solo da un link d'invito: §9).
- **Prodotti:** Trip Pass €4,99 / 72 h in una città, dal primo uso. Check Pack €2,99 / 5 scansioni. Annual €39. Tutti in modalità test.
- **Regole di Now:**
  - candidati solo da Places, aperti ora e per almeno altri 45 minuti;
  - l'AI ordina al massimo 12 candidati, e il server rifiuta gli ID sconosciuti;
  - fino a 3 "gira" per richiesta senza una nuova chiamata AI.
- **Regole di Check:**
  - supporto pieno per menu, scontrini e preventivi taxi; gli altri tipi sono etichettati beta, con confidenza al massimo "bassa";
  - foto non supportata o illeggibile → nessun credito consumato;
  - la foto si elimina dopo il verdetto, salvo opt-in dell'utente;
  - i risparmi li calcola il codice del server, mai l'AI.
- **Tetto di budget (D16):** avvisi al 50% e all'80%; al 100% si fermano le richieste gratuite e anonime; al 120% si ferma tutto, e nessun credito viene consumato.
- **Modello (D20):** si parte con Opus 5.5; decide l'eval. L'ID del modello è configurazione.

## 9. Regole della beta decise dopo la revisione (2026-12-08)

**Deciso dal fondatore:**
- **Gli acquisti di prova sbloccano il prodotto, con limiti.**
  - Un checkout di prova Stripe attiva il diritto vero, così vediamo come si usa un pass.
  - Limiti: un solo Trip Pass attivo alla volta; al massimo 3 acquisti di prova per utente in tutta la beta; i tetti di uso corretto qui sotto.
  - I diritti di prova sono marcati come test (`livemode = false`), scadono a fine beta e non passano mai alla modalità reale.
- **Il primo uso anonimo, durante la beta, è solo su invito.**
  - Il "usa una volta senza account" di D9b funziona solo per chi arriva da un link d'invito (cookie firmato impostato dal link).
  - Ogni altro visitatore vede il sito pubblico e la waitlist, come oggi. L'uso anonimo aperto arriva con il lancio pubblico.

**[Scelta di Claude] (il fondatore può cambiarla):**
- **Città per Check:**
  - Check usa la città del viaggio in corso.
  - Un viaggio inizia quando l'utente sceglie la città al primo uso: una delle 5 città di lancio oppure "altra". Il campo si precompila dalla posizione solo se l'utente ha dato il consenso.
  - "Altra" limita la confidenza a "bassa" (spec §9.3).
  - Il Trip Pass si lega alla città del viaggio.
- **Inviti e Clerk:**
  - Ogni invito è un codice monouso legato a una riga della waitlist, spedito come link.
  - L'app riscatta il codice subito dopo la registrazione Clerk. Il codice non è legato all'email, perché un accesso con Google può usare un indirizzo diverso.
  - Un account senza codice riscattato vede la schermata "la beta è chiusa — entra in waitlist" e non può fare richieste.
  - I codici si possono revocare, e i tentativi di riscatto hanno un limite di frequenza.
- **Uso corretto e limiti di frequenza nella beta** (valori di configurazione, regolati sui dati reali):
  - Trip Pass: fino a 40 richieste per pass.
  - Annual: fino a 60 richieste al mese durante la beta.
  - Check Pack: le sue 5 scansioni.
  - Per utente: al massimo 10 richieste ogni 10 minuti.
  - Anonimo (link d'invito): il limite per IP di D9b.
  - Caso peggiore approssimativo: 50 utenti × 40 richieste × circa $0,03 ≈ $60, dentro il tetto.
- **Tetto di budget:**
  - Resta a €150 (D16), salvato in `budget_state.ceiling_eur`.
  - Cambia solo su decisione del fondatore, applicata da Claude con uno script da riga di comando documentato, e registrata in DECISIONS.
  - Se con Opus 5.5 l'avviso del 50% arriva presto, la soluzione è cambiare l'ID del modello dopo l'eval (D20), non alzare il tetto.
- **Email "pass in scadenza":** Hobby ha solo il cron giornaliero, quindi l'email si programma con l'invio pianificato di Resend al momento dell'attivazione.
- **Termini EEA di Google Places:** si verificano prima di iniziare il Blocco C; se bloccano il piano, Claude si ferma e lo riferisce al fondatore.

## 10. Lasciato a chi costruisce

- Colonne e indici esatti dello schema oltre ARCHITECTURE §4; suddivisione delle migrazioni per blocco.
- Testo dei prompt, esempi few-shot, criteri di valutazione dell'eval e i 30 + 30 casi di eval (foto fornite dal fondatore o da Claude, con i verdetti attesi).
- **Archiviazione delle foto con opt-in:** Vercel Blob o un bucket EU compatibile S3, quello che offre la residenza dei dati in UE (ARCHITECTURE §4).
- Stati di errore e di caricamento, e layout delle singole schermate dentro il sistema Notturno.
- **Sentry:** cosa conta come cattura degli errori "strettamente necessaria" senza dati personali. Si decide nel pacchetto legale.
- Aggiungere Sonnet 5.5 come terza colonna nell'eval dei modelli, se costa poco **[scelta di Claude]**.

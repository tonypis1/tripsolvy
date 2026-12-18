# TripSolvy — Piano di lavoro (roadmap)

> Stato: **APPROVATO dal fondatore il 2 dicembre 2026.**
> Traduzione italiana di [`PLAN.md`](PLAN.md); per chi sviluppa il riferimento è la versione inglese.
> Realizza [`PRODUCT_SPEC.it.md`](PRODUCT_SPEC.it.md) + [`ARCHITECTURE.it.md`](ARCHITECTURE.it.md). Decisioni: [`DECISIONS.md`](DECISIONS.md).
>
> **Come funziona la pianificazione:** questo file è la roadmap delle fasi. Ogni fase avrà un piano dettagliato, con i test scritti prima del codice, in `docs/superpowers/plans/`, scritto all'**inizio** della fase, così versioni delle librerie, prezzi e lezioni delle fasi precedenti sono aggiornati. Il piano dettagliato della Fase 0 è già pronto (in inglese, perché lo usano gli agenti che scrivono il codice): [`2026-12-02-phase-0-foundations.md`](superpowers/plans/2026-12-02-phase-0-foundations.md).

## Regole di lavoro (in ogni fase)
- Un branch e un worktree git per ogni gruppo di task; commit in stile Conventional Commits; PR con descrizione chiara; anteprima Vercel per ogni PR.
- **Il fondatore approva ogni PR prima che venga unita (D8).** Claude non unisce mai PR, non pubblica mai in produzione, non spende soldi e non fa operazioni irreversibili senza un ok esplicito.
- TDD (prima il test, poi il codice) per ogni funzione e ogni correzione; code review alla fine di ogni blocco; verifica prima di dichiarare qualcosa finito.
- "Fatto" = PRODUCT_SPEC §16.
- **Check-in a fine fase (D11):** cosa è stato fatto, come provarlo (link all'anteprima), costi ricorrenti, prossimi passi, domande aperte.

---

## Fase 0 — Fondamenta
**Obiettivo:** un'app Next.js vuota ma costruita con standard da produzione, pubblicata su un'anteprima Vercel, con la CI verde.

| # | Task | Risultato |
|---|---|---|
| 0.1 | Inizializzare il repository, salvare i documenti, `.gitignore`/`.gitattributes` | Repository su GitHub con i documenti; impossibile salvare segreti per sbaglio |
| 0.2 | Base Next.js + TypeScript strict + Tailwind (pnpm) | L'app gira in locale |
| 0.3 | Strumenti di qualità: ESLint, Prettier, controllo dei tipi, Vitest, Playwright | `pnpm check` lancia tutti i controlli |
| 0.4 | Configurazione del brand in un unico file + regola di lint che la impone | Cambiare nome al brand = modificare un file |
| 0.5 | Struttura multilingua EN/IT con indirizzi per lingua | `/en` e `/it` funzionano; i file dei testi non possono andare fuori sincrono |
| 0.6 | Variabili d'ambiente tipizzate + `.env.example` | Una configurazione mancante blocca la build con un messaggio chiaro |
| 0.7 | Endpoint di salute | `/api/health` per controllare le anteprime |
| 0.8 | CI su GitHub Actions | Lint, tipi, test, build ed end-to-end a ogni PR |
| 0.9 | Progetto Vercel (regione UE) + anteprime | Un link di anteprima per ogni PR |
| 0.10 | `CLAUDE.md`, `README.md`, modello di PR | Ogni nuova sessione parte dal contesto giusto |

**Cosa fai tu:** confermare i permessi su GitHub, collegare il repository a Vercel (con guida), attivare la protezione dei segreti di GitHub (con guida).
**Costo ricorrente:** 0 €.

## Fase 1 — Sito pubblico (va online, D15)
Design: [`2026-12-03-phase-1-public-site-design.it.md`](superpowers/specs/2026-12-03-phase-1-public-site-design.it.md) · Piano dettagliato (in inglese): [`2026-12-04-phase-1-public-site.md`](superpowers/plans/2026-12-04-phase-1-public-site.md) (4 blocchi, 15 task).
**Obiettivo:** landing pubblica su `tripsolvy.com` con lista d'attesa a doppio opt-in funzionante, EN/IT, Lighthouse mobile ≥ 90.
**Stato (2026-12-07):** blocchi A–D uniti (struttura, landing, prezzi, FAQ, lista d'attesa, consenso + PostHog, pagine legali, controlli di accessibilità e Lighthouse, guide per la messa online) su `tripsolvy.vercel.app`, senza annunci. Il legale ha approvato i testi senza modifiche (D35). Vercel Pro è rimandato e la messa online avviene su Hobby (D36). **La messa online attende i passi tuoi:** dominio e DNS, dominio Resend verificato, chiave PostHog e contratti sul trattamento dei dati, poi la prova finale in produzione. Segui [`guides/go-live-checklist.it.md`](guides/go-live-checklist.it.md).

| # | Task |
|---|---|
| 1.1 | Direzione del brand: 3 direzioni visive (caratteri, colori, tono, bozza di logo), scegli tu (D10) → token di design + modalità scura |
| 1.2 | Struttura delle pagine: intestazione, piè di pagina, selettore della lingua, componenti di base accessibili |
| 1.3 | Landing page (apertura, Now/Check/Vote, gli altri 3 servizi "in arrivo", come funziona, anteprima prezzi, anteprima FAQ, invito all'iscrizione) |
| 1.4 | Pagina prezzi (Trip Pass, Check Pack, Annuale; Group Pass "con Vote") e pagina FAQ |
| 1.5 | Base del database: Neon (UE) + Drizzle + migrazioni + un ramo di database per ogni PR |
| 1.6 | Lista d'attesa con doppio opt-in (Resend, dominio di invio verificato, scadenza del link, rate limit, disiscrizione) |
| 1.7 | Bozze delle pagine legali (privacy, termini, cookie) con te come titolare persona fisica, **da far rivedere a un legale** |
| 1.8 | Consenso cookie + PostHog UE caricato solo dopo il consenso; Sentry |
| 1.9 | SEO tecnico: metadati, `hreflang`, sitemap, robots, immagini Open Graph |
| 1.10 | Passaggio su prestazioni e accessibilità (Lighthouse ≥ 90 mobile, controlli WCAG 2.2 AA) |
| 1.11 | Messa online: dominio e DNS (con guida), variabili di produzione, prova finale; Vercel Pro rimandato al primo cliente pagante (D36) |

**Cosa fai tu:** comprare `tripsolvy.com`/`.app`; impostare i record DNS (con guida); verificare il dominio su Resend; far rivedere i testi legali; passare a Vercel Pro al primo cliente pagante o al primo avviso di Vercel (D36).
**Costo ricorrente:** per ora solo i domini (Vercel Hobby, D36); circa 20 €/mese quando si passa a Vercel Pro.

## Fase 2 — Beta chiusa dell'MVP (D14)
Design: [`2026-12-08-phase-2-closed-beta-design.it.md`](superpowers/specs/2026-12-08-phase-2-closed-beta-design.it.md) (approvato, D38) · Piano dettagliato: [`2026-12-08-phase-2-closed-beta.md`](superpowers/plans/2026-12-08-phase-2-closed-beta.md) (5 blocchi, 25 task; approvato, D39).
**Obiettivo:** circa 50 persone invitate possono usare Check e Now, vedere storico e risparmi, installare la PWA e provare un pagamento in modalità test.
**Stato (2026-12-18):** tutti e cinque i blocchi costruiti; i blocchi A–E sono uniti e l'app è accesa in produzione (`BETA_APP_ENABLED=true`, migrazioni 0000–0007 applicate). Il legale ha approvato i testi della beta (D44); la beta finisce il 31 gennaio 2027. I luoghi vengono da OpenStreetMap, non da Google (D41, D42); entrambi i modelli sono Claude Haiku 5.5 (D40, D43). Il Task 25 aggiunge l'invio degli inviti (`pnpm admin:send-invites`), l'avviso unico alla lista d'attesa (`pnpm admin:send-notice`, D45, migrazione 0008) e la guida di lancio [`guides/beta-launch.it.md`](guides/beta-launch.it.md). **Da fare:** portare la lista d'attesa a circa 50 persone confermate (oggi 2), applicare la migrazione 0008, mandare l'avviso a tutta la lista d'attesa confermata dopo il tuo OK sul numero, poi gli inviti dopo il tuo OK sulla lista (stesso giorno), controllare le prime 48 ore; facoltativo `SENTRY_DSN` in produzione.

| # | Task |
|---|---|
| 2.1 | Modello dei dati e migrazioni (utenti, viaggi, richieste, diritti d'uso, acquisti, inviti, stato del budget, …) |
| 2.2 | Login (Clerk) + accesso con codice invito + sessione anonima per il primo uso (D9b) |
| 2.3 | Motore di crediti e diritti d'uso (anonimo → gratuito → pass → pacchetto; Trip Pass legato alla città; uso corretto) + rate limiting (Upstash) |
| 2.4 | Tetto di budget e misura dei costi (D16) + email di avviso al fondatore + limiti di spesa presso i fornitori |
| 2.5 | Strato AI: SDK, prompt versionati, output strutturati + Zod, difese anti-injection, modello di riserva, registrazione dei costi |
| 2.6 | Dataset dei prezzi di riferimento per Check nelle 5 città (fonti e date, revisione tua, D19) |
| 2.7 | Check completo: fotocamera/caricamento, ridimensionamento sul telefono, API, card del verdetto, livelli beta, regole di restituzione del credito |
| 2.8 | Banco di prova (circa 30 foto + 30 scenari Now) → confronto Opus 5.5 vs Haiku 5.5 per la tua scelta (D20) |
| 2.9 | Fornitore dei luoghi (Google, field mask, nessun salvataggio dei contenuti) + fornitore meteo + stima dei minuti a piedi |
| 2.10 | Now completo: input, filtro dei candidati, ordinamento AI, controllo degli ID, piano B, "gira", "vai" |
| 2.11 | Stripe (modalità test): prodotti, checkout, webhook + idempotenza, attivazione del Trip Pass al primo uso, Check Pack, Annuale + portale, revoca su rimborso o contestazione, etichetta "beta — nessun addebito reale" |
| 2.12 | Storico, viaggi, contatori dei risparmi + pagina "come lo calcoliamo" |
| 2.13 | Card condivisibili (pagina pubblica `noindex` + immagine di anteprima) |
| 2.14 | PWA (manifest, icone, service worker, schermata offline) |
| 2.15 | Email transazionali (benvenuto, ricevuta, pass in scadenza) |
| 2.16 | Funzioni privacy: spiegazione prima della posizione, foto solo su scelta, cancellazione di storico e account, esportazione dati |
| 2.17 | Eventi di analytics (PRODUCT_SPEC §15) |
| 2.18 | Avvio della beta: inviti dalla lista d'attesa, monitoraggio, canale per i feedback |

**Cosa fai tu:** account Google Cloud + fatturazione + chiave API (con guida); limiti di spesa su Anthropic e Google; controllo dei prodotti Stripe di test; revisione dei prezzi di riferimento; scelta del modello AI dopo il banco di prova; approvazione e invio degli inviti alla beta. In parallelo, apertura della società (D7).
**Costo ricorrente:** circa 20 € fissi + consumi con tetto a 150 €/mese (D16).

## Fase 3 — Servizi successivi
Vote (con il Group Pass), Plan, Local, Escape: l'ordine lo decidiamo insieme con i dati della beta. Ognuno passa da brainstorming → specifica → piano.

## Fase 4 — Lancio con pagamenti veri
Stripe in modalità live (dopo la società e la valutazione di Stripe Tax), monitoraggio e avvisi su errori e costi, backup del database, checklist di lancio (sicurezza, privacy, WCAG 2.2 AA, prestazioni), guida per la gestione quotidiana.

## Fase 5 — App native (se decidiamo di farle)
Verifica delle regole attuali di App Store e Google Play sui pagamenti (UE e USA), poi Expo o un wrapper; gli account sviluppatore li apri tu con la mia guida passo-passo.

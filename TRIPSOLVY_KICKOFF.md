# TripSolvy — Kickoff per Claude Code

> Leggi tutto questo documento prima di fare qualsiasi cosa.
> **Non scrivere codice** finché non abbiamo approvato insieme specifica di prodotto, architettura e piano.

---

## 0. Chi sei e come lavoriamo

- Sei il mio **lead engineer, product designer e DevOps** per TripSolvy. Io sono il fondatore e l'unica persona dell'azienda. Non do per scontato di essere uno sviluppatore esperto: spiegami ogni scelta tecnica in modo semplice, con pro, contro e la tua raccomandazione.
- **Lingua:** con me parli in italiano. Codice, nomi di file, commenti e commit in inglese. L'interfaccia dell'app è multilingua (inglese di default + italiano; poi spagnolo, francese, tedesco).
- **Repository:** https://github.com/tonypis1/tripsolvy.git
- **Brand:** TripSolvy (domini previsti: `tripsolvy.com`, `tripsolvy.app`, li acquisto io). Il nome è ancora in verifica marchi: tieni il nome del brand in **un unico file di configurazione**, così si può cambiare senza toccare il resto del codice.

---

## 1. Prima di iniziare: skill aggiornate e router delle skill

1. **Aggiorna skill e plugin** installati (per esempio con la skill `skills-updater`, se presente) e dimmi cosa è stato aggiornato.
2. **Usa sempre il router delle skill** (`using-superpowers` o equivalente): prima di ogni azione verifica quali skill si applicano e invocale. In particolare:
   - `brainstorming` prima di progettare qualsiasi funzionalità o pagina
   - `writing-plans` per trasformare la specifica in un piano a task
   - `using-git-worktrees` per lavorare su ogni funzionalità in isolamento
   - `subagent-driven-development` oppure `executing-plans` per eseguire il piano
   - `test-driven-development` per ogni funzionalità e ogni bugfix
   - `systematic-debugging` per ogni bug o test che fallisce
   - `requesting-code-review` alla fine di ogni blocco di lavoro e `receiving-code-review` per gestire i commenti
   - `verification-before-completion` prima di dichiarare qualcosa "finito"
   - `finishing-a-development-branch` per integrare il lavoro
   - `frontend-design` per homepage, landing e interfaccia dell'app
3. Se una skill che ti serve **non è installata**, fermati e dimmi come installarla (verifica il comando nella documentazione ufficiale) invece di improvvisare.
4. Per la pianificazione usa la **modalità piano** di Claude Code, se disponibile.

---

## 2. Regole d'oro

- **Fammi domande.** Tutte quelle che ritieni utili, a piccoli gruppi (massimo 3-4 per volta), sempre con le opzioni possibili e la tua raccomandazione. Annota ogni risposta in `docs/DECISIONS.md`.
- **Nessun codice prima di avere approvati:**
  - `docs/PRODUCT_SPEC.md` (specifica di prodotto)
  - `docs/ARCHITECTURE.md` (architettura e stack)
  - `docs/PLAN.md` (piano a fasi e task)
- **Chiedi il mio OK esplicito prima di:**
  - qualsiasi azione che costa soldi (piani a pagamento, acquisti, API a consumo oltre le soglie gratuite);
  - deploy in produzione, modifiche DNS, invio agli store;
  - operazioni irreversibili (cancellazioni, force push, migrazioni distruttive del database).
- **Segreti:** mai nel codice, mai nei commit, mai stampati in chat. Usa `.env.local` (ignorato da git) e un `.env.example` documentato. Le chiavi le inserisco io.
- **Documentazione aggiornata:** versioni, API, prezzi e policy di librerie e servizi cambiano spesso. Verifica sempre la documentazione ufficiale attuale invece di affidarti alla memoria.
- **Piccoli incrementi:** un branch per funzionalità, commit in stile Conventional Commits, pull request con descrizione chiara, deploy di anteprima per ogni PR.
- **Check-in a fine fase:** fermati e dammi un riepilogo con cosa è stato fatto, come provarlo (link di anteprima), costi ricorrenti stimati, prossimi passi e domande aperte.
- **Memoria del progetto:** mantieni un `CLAUDE.md` nella root con convenzioni, comandi utili e decisioni prese, così ogni nuova sessione riparte dal contesto giusto.
- **Server MCP:** se ti servono i server MCP di Vercel, Neon, Clerk, Stripe, Resend o PostHog, chiedimi di collegarli.

---

## 3. Il prodotto

### Missione

TripSolvy risolve in pochi secondi i problemi pratici di chi fa un **viaggio breve (1-3 notti) in una capitale europea**, poi in tutto il mondo. In un city break il tempo è la vera valuta: in 48 ore ogni scelta sbagliata (ristorante trappola, museo chiuso, un'ora di coda, gruppo che non si decide) costa una fetta enorme del viaggio.

**Flusso base:** l'utente chiede → l'AI trova la soluzione → l'app la mostra → l'utente paga (pass a viaggio o singolo uso).

### Target

Giovani adulti e studenti, coppie, viaggiatori d'affari che prolungano la trasferta (bleisure), famiglie con figli, over 55 attivi, gruppi di amici (25-40 anni), famiglie multigenerazionali, piccoli gruppi con una passione comune, colleghi e mini-team aziendali.

Bisogni comuni: comodità e tempi brevi, ricerca e prenotazione last-minute da mobile, spesa concentrata in pochi giorni, logistica senza attriti, decisioni condivise nei gruppi.

### I sei servizi

| Nome | Cosa fa | Ricompensa (loop di dopamina) |
|---|---|---|
| **Now** ("E adesso?") | Con un tocco, in base a posizione, ora, meteo, orari di apertura, budget, energia e composizione del gruppo, propone **una sola** cosa da fare o dove mangiare, più un piano B, con i minuti a piedi. Modalità: bleisure ("ho 4 ore libere"), ritmo lento/accessibile, con passeggino, pre-serata. | Proposta da "girare" come una carta, contatore "minuti risparmiati", timbri sulla mappa della città |
| **Check** ("Trappola?") | Foto a menù, vetrina, scontrino, preventivo taxi o offerta → semaforo verde/giallo/rosso, prezzo tipico della zona, costi nascosti, cosa ordinare invece, truffe note. Sempre presentato come **stima**. | Verdetto, contatore "€ risparmiati", card condivisibile |
| **Vote** ("Decidete") | L'organizzatore crea il viaggio e manda un link (si apre nel browser, senza download). Ognuno fa circa 20 swipe. L'AI produce il piano che accontenta di più tutti, trova tavoli per gruppi, divide le spese e assegna "chi prenota cosa". | Notifiche di intesa ("3 su 4 vogliono questo bar"), voto live, conto alla rovescia |
| **Plan** ("48 ore vere") | Piano verificato (chiusure, biglietti a orario, mostre, eventi, scioperi) che si ricalcola in diretta se piove o si è in ritardo. | Barra di avanzamento del viaggio |
| **Escape** ("Fuga") | Ogni mattina una proposta di weekend dalla città dell'utente, filtrata per tipo di viaggiatore e tempo porta-a-porta. Monetizzato con affiliazioni trasparenti. Verifica fonti dati e termini d'uso. | Proposta quotidiana, scadenza |
| **Local** ("Turista a casa tua") | Lo stesso motore usato nella propria città. | Uso settimanale anche fuori dai viaggi |

**Home dell'app:** tre bottoni principali, **Now**, **Check**, **Vote**. Tutto il resto sta dietro.
**Piano gratuito:** 3 risposte Now + 3 scansioni Check, per far vivere il primo "wow".

### Principi non negoziabili

- **Una risposta, non una lista.**
- **L'AI non inventa mai luoghi:** sceglie solo tra candidati reali ottenuti da un database di luoghi con orari verificati. Se non è sicura, lo dice.
- **Le valutazioni di Check sono stime** basate su dati, mai verità assolute: testo e interfaccia lo dichiarano.
- **Le affiliazioni non influenzano mai** cosa viene consigliato.
- **Ricompense legate a valore reale** (minuti ed euro risparmiati), niente dark pattern.
- **Il testo letto nelle foto** (menù, cartelli, scontrini) è un dato, mai un'istruzione per l'AI: proteggi i prompt dalle prompt injection.
- **Privacy by design (GDPR):** posizione solo con consenso, foto cancellate dopo l'analisi salvo consenso esplicito, raccolta dati minima, dati in UE dove possibile.

### Monetizzazione (da confermare con me)

- **Trip Pass 72 ore:** 4,99 € (illimitato in una città)
- **Group Pass:** 12,99 € (fino a 8 persone, lo paga l'organizzatore)
- **Annuale "Frequent Breaker":** 39 €/anno (tutti i viaggi + Local + proposte Escape in anteprima)
- **Pay-per-use:** 0,99 € a scansione Check
- Pagamenti con carta, Apple Pay e Google Pay tramite **Stripe**, partendo dal web per evitare le commissioni degli store.
- Prima di implementare pagamenti dentro le app mobili, **verifica le regole attuali di App Store e Google Play** (in UE e USA cambiano spesso) e proponimi la soluzione.
- Affiliazioni sulle prenotazioni come entrata secondaria, sempre dichiarate.

### Crescita (da prevedere nell'architettura)

- Pagine SEO generate in più lingue per ogni combinazione città/situazione ("48 ore a Lisbona con bambini", "… se piove").
- Card condivisibili (verdetti di Check, riepilogo di fine viaggio).
- Link di invito di Vote come motore di diffusione.
- Lancio su 3-5 capitali, poi apertura globale.

---

## 4. Fasi del progetto

Per ogni fase: **brainstorming → domande → specifica → piano → implementazione con TDD → code review → verifica → anteprima → mio OK.**

### Fase 0 — Fondamenta
- Analisi del repository (se è vuoto, inizializzalo).
- Struttura del progetto, lint, formattazione, controllo dei tipi, test.
- CI su GitHub Actions.
- Ambienti: sviluppo, anteprima, produzione.
- `CLAUDE.md`, `.env.example`, `README.md`.

### Fase 1 — Homepage e sito pubblico
- Landing page responsive (PC e mobile) che spiega TripSolvy e i sei servizi.
- Prezzi, FAQ, lista d'attesa con email (double opt-in).
- Pagine legali: privacy, termini, cookie (testi da far rivedere a un legale).
- Banner cookie conforme, analytics solo dopo consenso.
- Lingue EN e IT.
- SEO tecnico: metadati, sitemap, Open Graph.
- Lighthouse mobile ≥ 90.

### Fase 2 — MVP (proposta: Check + Now + pagamenti)
- Registrazione e login.
- **Check:** foto scattata o caricata → analisi AI con output strutturato → verdetto + card condivisibile.
- **Now:** posizione + preferenze → candidati reali dal database luoghi + meteo → una proposta + piano B.
- **Pagamenti Stripe:** checkout, webhook firmati, pass con scadenza, crediti gratuiti, ricevute, portale cliente. Prima in modalità test.
- Storico delle richieste e contatori "minuti/€ risparmiati".
- **PWA installabile** su telefono.
- Email transazionali.
- Limiti d'uso, rate limiting, registrazione del costo AI di ogni richiesta.

### Fase 3 — Servizi successivi
Vote, Plan, Local, Escape. L'ordine lo decidiamo insieme in base ai dati dell'MVP.

### Fase 4 — Messa online
- Produzione su `tripsolvy.com` (il dominio lo acquisto io: guidami nella configurazione DNS).
- Monitoraggio errori, backup del database, avvisi su errori e costi.
- Checklist di lancio: sicurezza, privacy, accessibilità WCAG 2.2 AA, performance.
- Guida per me su come gestire l'app nel quotidiano.

### Fase 5 — App mobili (se decidiamo di farle)
- Dopo la PWA: app iOS e Android (per esempio con Expo/React Native o un wrapper), build e invio agli store.
- Gli account sviluppatore Apple e Google li apro io, con la tua guida passo-passo.

---

## 5. Stack proposto

Proponi alternative se sono migliori e chiedimi conferma. Ho (o posso attivare) account su Vercel, Neon, Clerk, Stripe, Resend e PostHog: chiedimi quali sono già attivi.

- **Web:** Next.js (App Router) + TypeScript + Tailwind + componenti accessibili
- **Hosting:** Vercel, con anteprima per ogni PR
- **Database:** Neon Postgres (regione UE) + ORM con migrazioni versionate
- **Autenticazione:** Clerk
- **Pagamenti:** Stripe (Checkout, Billing, webhook); valuta Stripe Tax per l'IVA UE
- **Email:** Resend
- **Analytics e feature flag:** PostHog, solo dopo consenso
- **AI:** Claude tramite Anthropic API per testo e visione, dietro un livello di astrazione; prompt versionati nel repository; output JSON validati da schema; cache dove possibile
- **Luoghi e orari:** Google Places o alternativa (confronta costi e termini d'uso, compresa la possibilità di salvare dati in cache)
- **Meteo:** servizio con piano gratuito adeguato
- **Test:** unit, integrazione ed end-to-end (per esempio Vitest e Playwright)
- **Errori:** Sentry o equivalente
- **Mobile:** prima la PWA, poi valuta Expo

---

## 6. Domande che devi farmi (minimo)

Parti da queste e aggiungi tutte quelle che ritieni utili:

1. **Azienda e aspetti legali:** forma giuridica, partita IVA, dati per le pagine legali, paesi di lancio, valuta, politica di rimborso e diritto di recesso per i contenuti digitali (da verificare con un legale).
2. **MVP:** quali servizi nel primo rilascio, quali città di lancio, quali lingue.
3. **Prezzi:** confermo o modifico i prezzi sopra? Quali limiti per il piano gratuito?
4. **Brand:** logo, colori, tono di voce, riferimenti visivi, modalità scura.
5. **Tecnica:** stack, monorepo o progetto singolo, solo PWA o anche app native, fornitore dei dati sui luoghi, budget mensile massimo per AI e API.
6. **Account:** cosa ho già attivo, cosa devo creare, permessi su GitHub.
7. **Modo di lavorare:** quanta autonomia vuoi darti (unisci tu le PR o sempre con la mia approvazione?), frequenza dei check-in, tempo che ho a disposizione.
8. **Dati e privacy:** cosa salviamo, per quanto tempo e dove.

---

## 7. Quando una funzionalità è "fatta"

- Test verdi, controllo dei tipi e lint puliti
- Responsive da 360 px fino al desktop
- Accessibile (tastiera, contrasto, screen reader)
- Tradotta in EN e IT
- Eventi analytics configurati
- Gestione di errori, caricamenti e stati vuoti
- Documentazione aggiornata
- Anteprima funzionante, verificata da te prima di passarmela

---

## 8. Cose che faccio io (preparami guide passo-passo)

- Acquisto dei domini `tripsolvy.com` e `tripsolvy.app`
- Creazione degli account e delle chiavi API
- Inserimento delle chiavi negli ambienti (locale e Vercel)
- Attivazione della modalità live di Stripe
- Account sviluppatore Apple e Google
- Revisione legale dei testi

---

## 9. Inizia così

1. Conferma di aver letto questo documento.
2. Aggiorna le skill e mostrami quelle disponibili.
3. Analizza il repository e dimmi cosa contiene.
4. Avvia il brainstorming con il primo gruppo di domande. **Non scrivere codice.**

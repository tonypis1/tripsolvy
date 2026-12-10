# TripSolvy — Architettura (Fasi 0-2)

> Stato: **APPROVATO dal fondatore il 2 dicembre 2026.**
> Traduzione italiana di [`ARCHITECTURE.md`](ARCHITECTURE.md). Le due versioni vanno tenute allineate; per chi sviluppa il riferimento è la versione inglese.
> Perimetro di prodotto: [`PRODUCT_SPEC.it.md`](PRODUCT_SPEC.it.md). Decisioni: [`DECISIONS.md`](DECISIONS.md).
> Versioni, prezzi e termini sono stati verificati il **2 dicembre 2026** dove è citata una fonte. Tutto ciò che è marcato **(da verificare)** va ricontrollato sulla documentazione ufficiale al momento dell'implementazione.

---

## 1. Forma del sistema (approccio A, D13)

Una sola applicazione **Next.js (App Router) + TypeScript**, pubblicata su **Vercel**, che contiene il sito pubblico, l'app, le API e la logica AI lato server. Moduli interni ben separati permettono di estrarre dei pezzi in futuro (per esempio per un'app Expo).

```
 Browser / PWA
     │  HTTPS
     ▼
 ┌────────────────────── Next.js su Vercel (regione UE) ──────────────────────────┐
 │  app/[locale]/(marketing)  sito pubblico, SEO, lista d'attesa                   │
 │  app/[locale]/(app)        Now, Check, storico, account (login richiesto*)      │
 │  app/api/*                 API: check, now, webhook Stripe, ...                 │
 │                                                                                 │
 │  src/server/                                                                    │
 │    ai/          strato di astrazione → SDK Anthropic; prompts/ (versionati);    │
 │                 schemas/ (Zod); difese anti-injection; misura dei costi         │
 │    places/      strato di astrazione → Google Places API (New)                  │
 │    weather/     strato di astrazione → MET Norway (da verificare) / riserva     │
 │    pricing-ref/ prezzi di riferimento curati per città (JSON versionato)        │
 │    billing/     checkout Stripe, webhook, diritti d'uso                         │
 │    quota/       crediti, uso corretto, rate limit                               │
 │    db/          schema Drizzle + migrazioni                                     │
 │  src/config/brand.ts   unica fonte per nome del brand, domini, colori          │
 └────────────────────────────────────────────────────────────────────────────────┘
     │            │             │            │           │          │
  Neon PG      Clerk        Stripe       Resend      PostHog     Sentry
  (UE)         (login)      (pagamenti)  (email)     (UE, dopo   (errori)
                                                     consenso)
     │
  Anthropic API (Claude) · Google Places API · API meteo
```
\* tranne il primo uso anonimo (D9b).

## 2. Scelte dello stack (con motivazioni)

| Area | Scelta | Perché | Alternative scartate |
|---|---|---|---|
| Framework | **Next.js App Router, TypeScript in modalità strict** | Pagine generate lato server per la SEO, API nella stessa app, miglior supporto su Vercel | Remix/SvelteKit: ecosistema più piccolo per questo stack |
| Interfaccia | **Tailwind CSS + shadcn/ui (componenti Radix)** | Componenti accessibili di base (tastiera, ARIA); il codice dei componenti sta nel nostro repository | MUI/Chakra: più pesanti, più difficili da rendere distintivi |
| Lingue | **next-intl** | Nativo per App Router, testi tipizzati, indirizzi per lingua `/en`, `/it` | i18next: più codice di raccordo |
| Hosting | **Vercel**, funzioni in una regione UE (es. `fra1`) | Anteprime automatiche per ogni PR; il fondatore ha già l'account | — |
| Database | **Neon Postgres, regione UE (Francoforte)** | Serverless, un ramo di database per ogni PR, il fondatore ha l'account | Supabase: si sovrappone a Clerk e Resend |
| ORM | **Drizzle ORM + migrazioni drizzle-kit** | Leggero, migrazioni SQL versionate, funziona con il driver serverless di Neon | Prisma: più pesante, avvii a freddo più lenti in serverless (da verificare) |
| Login | **Clerk** | Il fondatore ha l'account; schermate pronte, login social, gestione sessioni | Auth.js: più codice da mantenere |
| Pagamenti | **Stripe Checkout + Billing + portale cliente**, webhook firmati | Carta/Apple Pay/Google Pay, ricevute, gestione abbonamento in autonomia | — |
| Email | **Resend** (+ modelli React Email) | Il fondatore ha l'account; API semplice | — |
| Analytics e feature flag | **PostHog EU Cloud**, caricato solo dopo il consenso | Analytics di prodotto e feature flag in un unico strumento | — |
| Errori | **Sentry** (piano gratuito per sviluppatori, da verificare) | Integrazione con Next.js, source map | — |
| AI | **Anthropic API tramite l'SDK ufficiale `@anthropic-ai/sdk`**, dietro `src/server/ai` | Requisito del kickoff; visione + output strutturati | — |
| Luoghi | **Google Places API (New)** dietro `src/server/places` (D5) | Migliore copertura degli orari in Europa | Foursquare, OSM/Overture (tenuti come riserva o lista di partenza futura) |
| Meteo | **MET Norway Locationforecast** (gratuito, con attribuzione e User-Agent identificativo, termini da verificare) | Gratuito anche per uso commerciale; copertura mondiale | Il piano gratuito di Open-Meteo è non commerciale (da verificare); piani a pagamento più avanti se servono |
| Rate limiting | **Upstash Redis** tramite Vercel Marketplace (piano gratuito, da verificare) | Limiti a finestra scorrevole su ogni API | Contatori in Postgres: vanno bene per i crediti, troppo lenti per limiti al secondo |
| PWA | **Serwist** (service worker) + manifest web | Successore mantenuto di next-pwa (da verificare) | — |
| Test | **Vitest** (unit/integrazione), **Playwright** (end-to-end), **MSW** per simulare le API | Veloci, nativi TypeScript | Jest: più lento, più configurazione |
| Lint/formattazione | **ESLint (configurazione Next) + Prettier**, `tsc --noEmit` in CI | Standard | Biome: valido, ma con meno regole specifiche per Next |
| Gestore pacchetti | **pnpm** | Veloce, rigoroso | npm/yarn |
| CI | **GitHub Actions**: lint, controllo tipi, unit test, build, test end-to-end sull'anteprima | Requisito del kickoff | — |

Le versioni di tutte le librerie si fissano al momento dell'implementazione sull'ultima versione stabile, verificata quel giorno sul sito ufficiale o su npm.

## 3. Ambienti

| Ambiente | App | Database | Stripe | Chiavi |
|---|---|---|---|---|
| **Sviluppo** | `localhost` | ramo Neon `dev` | modalità test | `.env.local` (ignorato da git) |
| **Anteprima** | anteprima Vercel per ogni PR | ramo Neon per ogni PR (integrazione Neon ↔ Vercel) | modalità test | variabili "Preview" di Vercel |
| **Produzione** | `tripsolvy.com` (dalla Fase 1, D15) | Neon `main` | modalità test finché D7 non è risolto, poi live | variabili "Production" di Vercel |

- `.env.example` documenta ogni variabile; i segreti li inserisce solo il fondatore.
- **Piano Vercel:** il piano gratuito Hobby è per uso personale e non commerciale (da verificare). Come da D15, il progetto passa a **Vercel Pro (circa 20 $/mese per membro, prezzo da confermare al momento)** quando il sito di Fase 1 va online pubblicamente. Per le anteprime private prima di allora basta Hobby.
- **La produzione parte nella Fase 1** (D15): `tripsolvy.com` (il dominio lo compra il fondatore, con la guida DNS di Claude) serve il sito pubblico. Le pagine dell'app restano chiuse dietro i codici invito fino alla beta di Fase 2 (D14).

## 4. Modello dei dati (prima versione)

```
users            id, clerk_user_id, locale, created_at, deleted_at
anon_sessions    id (cookie firmato), invite_id, used_at, merged_into_user_id, created_at   -- nessun IP salvato
trips            id, user_id, city_code, started_at            -- raggruppa lo storico per città
requests         id, user_id|anon_id, trip_id, kind(now|check), city_code,
                 input_summary(jsonb, senza posizione precisa), result(jsonb),
                 status, prompt_version, model, tokens_in, tokens_out,
                 ai_cost_eur, places_cost_eur, latency_ms, created_at
photos           id, request_id, storage_key, created_at        -- solo se l'utente l'ha scelto
entitlements     id, user_id, kind(free|trip_pass|check_pack|annual),
                 credits_now, credits_check, starts_at, expires_at,
                 activated_at, stripe_ref
purchases        id, user_id, stripe_session_id, product, amount_eur,
                 vat_eur, status, created_at
stripe_events    id (id evento Stripe, unico), type, processed_at   -- idempotenza
savings          id, user_id, request_id, minutes, euros, basis
waitlist         id, email, locale, confirmed_at, token_hash, created_at
invites          id, code_hash, waitlist_id, redeemed_by_user_id, redeemed_at   -- accesso alla beta (D14)
shared_verdicts  id, request_id, user_id, payload(jsonb ridotto), created_at, deleted_at
budget_state     month, spent_eur, ceiling_eur, level(ok|warn50|warn80|free_paused|all_paused)
```
- Le coordinate precise non vengono mai salvate (per la privacy e per i termini di Google).
- Archivio per le foto scelte dall'utente: **Vercel Blob** o un bucket compatibile S3 in UE (si decide nella Fase 2; verificare la disponibilità di una regione UE).

## 5. Flussi principali

### 5.1 Check
1. Il telefono ridimensiona la foto (lato lungo massimo circa 1600 px, JPEG qualità circa 0,8). Così resta sotto il limite di dimensione delle richieste di Vercel (circa 4,5 MB, da verificare) e costa meno in token AI.
2. `POST /api/check` → controllo login o credito anonimo → prenotazione del credito → rate limit.
3. Il server compone la richiesta: prompt di sistema (file versionato) + prezzi di riferimento della città (JSON) + immagine + riga di contesto dell'utente. Il testo dell'immagine viene isolato e dichiarato come **dato non affidabile**.
4. Claude restituisce un **output strutturato** validato da uno schema Zod (`verdict`, `confidence`, `items[]`, `typical_range`, `hidden_costs[]`, `instead`, `scams[]`, `unsupported_reason?`).
5. Il server fa controlli successivi (per esempio confidenza limitata fuori dalle città di lancio; "non supportata/illeggibile" → credito restituito).
6. L'immagine viene scartata salvo scelta dell'utente; risultato e costo vengono registrati; il risparmio lo calcola il codice del server, mai l'AI.

### 5.2 Now
1. `POST /api/now` con gli input generali e le coordinate attuali (tenute solo in memoria).
2. **Luoghi:** ricerca Nearby/Text con una **field mask**, cioè l'elenco dei soli campi che ci servono (id, nome, posizione, aperto ora/orari, fascia di prezzo, tipi, valutazione). Il codice filtra: aperto ora e per almeno altri 45 minuti, raggio in base a energia e modalità, tipi coerenti con l'intenzione.
3. **Meteo:** in cache per celle di circa 1 km per 30 minuti (consentito dal fornitore, da verificare).
4. Minuti a piedi: distanza in linea d'aria × fattore strade (circa 1,3) / velocità di camminata secondo la modalità (precisione da verificare; un'API di percorsi è un miglioramento futuro).
5. Claude riceve al massimo 12 candidati (ID + dati) e deve restituire `{primary_id, plan_b_id, spins[], reasons}` come output strutturato. Il server rifiuta qualsiasi ID che non sia nella lista dei candidati.
6. I "giri" usano la stessa lista già ordinata (nessuna nuova chiamata AI).

### 5.3 Pagamenti
1. `POST /api/billing/checkout` crea una sessione Stripe Checkout (prodotto, id utente nei metadati, consenso alla rinuncia al recesso registrato).
2. **Webhook** `/api/stripe/webhook`: firma verificata, id dell'evento salvato per non elaborarlo due volte, diritto d'uso creato o esteso. L'interfaccia non concede mai diritti d'uso da sola.
3. Portale cliente per l'abbonamento annuale.
3b. `charge.refunded` / `charge.dispute.created` → diritto d'uso revocato. I crediti manuali si danno con uno script documentato (`pnpm admin:credits`), senza interfaccia admin nell'MVP.
4. **Stripe Tax** per calcolare l'IVA UE paese per paese (commissione per transazione, da verificare): da valutare prima della modalità live; richiede la società (D7).

## 6. Google Places: cosa permettono i termini (verificato il 2 dicembre 2026)
- Gli **ID dei luoghi** si possono salvare senza limiti di tempo. **Latitudine e longitudine** si possono tenere in cache fino a 30 giorni. **Nomi, orari, valutazioni, recensioni, foto:** nessuna eccezione → si chiedono in diretta a ogni richiesta e non si salvano mai. Quando si mostrano contenuti Google valgono le regole di attribuzione. Fonte: [Places API policies](https://developers.google.com/maps/documentation/places/web-service/policies).
- **Esistono termini specifici per lo Spazio Economico Europeo** per chi ha l'indirizzo di fatturazione nel SEE ([termini SEE](https://cloud.google.com/terms/maps-platform/eea)). Non è stato possibile leggerli in automatico: **vanno esaminati prima della Fase 2**, perché potrebbero cambiare le regole sulla cache.
- Conseguenze per il progetto:
  - Lo storico salva l'ID del luogo più i nostri testi (motivo, minuti) e richiede di nuovo il nome quando lo mostra, oppure mostra un nostro riassunto.
  - **Le pagine SEO generate non possono usare contenuti Google**: useranno contenuti nostri, curati o scritti con l'AI, e dati aperti.
- **Prezzi (USD per 1.000 chiamate, prima fascia; chiamate gratuite al mese):** Text Search Pro 32 $ (5.000 gratuite), Nearby Search Pro 32 $ (5.000 gratuite), Place Details Pro 17 $ (5.000 gratuite), Place Details Enterprise 20 $ (1.000 gratuite). I campi degli orari potrebbero far rientrare una chiamata in una fascia più cara: **verificare quale fascia attiva la nostra field mask**. Fonte: [pricing](https://developers.google.com/maps/billing-and-pricing/pricing).
- Costo stimato dei dati Google per ogni richiesta Now, oltre la quota gratuita: **circa 0,03-0,04 $** (una chiamata di ricerca). Avvisi di budget su Google Cloud impostati sulla soglia di D6.

## 7. Strato AI

- **SDK:** l'SDK ufficiale `@anthropic-ai/sdk`, chiamato solo dal codice del server, mai dal browser.
- **Modello:** **Claude Haiku 5.5** (`claude-haiku-5-5`) per Check (visione), scelto dopo il test di valutazione del 2026-12-09 (stessi 30 casi su 30 superati di Opus, a circa 1/30 del costo); **Claude Haiku 5.5** anche per l'ordinamento di Now, scelto dopo il test del 2026-12-10 (146/150 contro 148/150 di Opus, entrambi 30 su 30, a circa 1/37 del costo). Entrambi con **ragionamento adattivo a sforzo `low`** per Now e `medium` per Check (regolabile per ogni funzione dopo il test di valutazione). Attivato il modello di riserva in caso di rifiuto (`fallbacks: "default"`, funzione beta lato server).
- **Costo per richiesta (stima, Opus 5.5 a 4 $/20 $ per milione di token):** Check circa 2.500 token in ingresso + 800 in uscita ≈ **0,026 $**; Now circa 3.000 in ingresso + 500 in uscita ≈ **0,022 $**. Con la cache del prompt di sistema e dei dati di riferimento, che non cambiano, il costo in ingresso scende ancora.
- **Opzione modello più economico (D20):** Claude Haiku 5.5 (0,10 $/0,50 $ per milione) porterebbe ogni chiamata ben sotto 0,001 $, ma potrebbe essere meno preciso nel leggere i menù e nel riconoscere le trappole. Si decide dopo il test descritto più sotto in "Scelta del modello".
- **Prompt** in `src/server/ai/prompts/<nome>.v<N>.md`; la versione viene registrata con ogni richiesta.
- **Output strutturati** (`output_config.format` / `messages.parse`) + validazione Zod. Se l'output non è valido: un nuovo tentativo, poi un messaggio d'errore cortese con il credito restituito.
- **Difesa dalla prompt injection:** il testo dell'immagine o dell'utente non viene mai unito al prompt di sistema. Viene isolato ed etichettato come dato non affidabile; in Check il modello **non ha strumenti**; gli output sono vincolati da uno schema; l'ultima parola spetta ai controlli del server (ID, fasce di valori).
- **Residenza dei dati:** Anthropic elabora le richieste sulla sua infrastruttura. Va verificato se per il nostro account esiste l'opzione di elaborazione in UE (`inference_geo`, da verificare), da indicare nella privacy policy.
- **Misura dei costi e tetto di budget (D16):** token di `usage` × tabella prezzi → `requests.ai_cost_eur` (+ `places_cost_eur`). Ogni richiesta AI aggiunge il suo costo a `budget_state` nella stessa operazione in cui viene registrata, e il controllo dei crediti legge `budget_state.level` prima di chiamare qualsiasi API a pagamento: 50% e 80% → email al fondatore; 100% → richieste gratuite e anonime rifiutate prima di qualsiasi chiamata a pagamento; 120% → tutte le richieste AI rifiutate. Come seconda rete di sicurezza si impostano limiti di spesa anche dai fornitori (limite nella console Anthropic, avviso di budget su Google Cloud).
- **Scelta del modello (D20):** si parte con Opus 5.5. Un banco di prova (circa 30 foto reali + 30 scenari Now, valutati rispetto a verdetti e vincoli attesi) gira su Opus 5.5 e Haiku 5.5 e produce una tabella qualità/costo per la decisione del fondatore. L'ID del modello è un valore di configurazione, non scritto nel codice.

## 8. Sicurezza e privacy
- Segreti solo nelle variabili d'ambiente; file `.env*` ignorati da git; scansione dei segreti di GitHub (push protection) attiva. È importante perché il repository è **pubblico** (D4b).
- Verifica della firma dei webhook (Stripe, Clerk); tabella di idempotenza.
- Rate limit per IP e per utente su ogni API AI; limiti di dimensione delle richieste; controllo del tipo reale delle immagini.
- Header di sicurezza (CSP, HSTS, frame-ancestors), API protette dagli attacchi CSRF.
- Posizione: la richiesta di permesso del browser compare solo dopo una spiegazione nell'app; la posizione non viene mai salvata.
- Il gestore del consenso cookie blocca PostHog e la registrazione delle sessioni di Sentry fino al consenso. La sola cattura degli errori, senza dati personali, potrebbe rientrare tra i cookie "strettamente necessari": da far valutare al legale.
- GDPR: la funzione di cancellazione elimina le righe dell'utente, le foto scelte e l'utente su Clerk; i dati Stripe restano per la contabilità.

## 9. Agganci per la crescita (preparati, non costruiti nell'MVP)
- Schema di indirizzi `/{locale}/{city}/{situation}` riservato alle pagine SEO.
- Card condivisibili (nell'MVP): la riga `shared_verdicts` si crea solo quando l'utente preme Condividi (parte del verdetto, senza foto, nome del locale o dati utente). È servita su `/{locale}/s/{id}` con `noindex` e un'immagine di anteprima generata con `next/og`; l'utente può cancellarla.
- Il concetto di link di affiliazione resta fuori per costruzione dal percorso che ordina i consigli: il codice di ordinamento non ha accesso ai dati di affiliazione.

## 10. Configurazione del brand
`src/config/brand.ts` esporta nome, ragione sociale, domini, email di supporto, colori e percorsi del logo. Nessun altro file scrive "TripSolvy" direttamente (lo impone una regola di lint).

## 11. Costi ricorrenti (stima prima del lancio)
| Servizio | Piano | €/mese |
|---|---|---|
| Vercel | Hobby durante lo sviluppo privato → **Pro quando la Fase 1 va online** (D15) | 0 → circa 19 |
| Neon | Gratuito | 0 |
| Clerk | Piano gratuito (limiti da verificare) | 0 |
| Stripe | A transazione (1,5% + 0,25 € per carte SEE standard) | 0 fissi |
| Resend | Piano gratuito (da verificare) | 0 |
| PostHog | Piano gratuito | 0 |
| Sentry | Piano gratuito per sviluppatori | 0 |
| Upstash | Piano gratuito | 0 |
| Anthropic API | A consumo | entro 150 € (D6) |
| Google Places | A consumo, prima le chiamate gratuite mensili | entro 150 € (D6) |
| Domini | circa 10-40 €/anno ciascuno (li compra il fondatore) | circa 3 |
| **Totale fisso** | | **circa 0 € durante lo sviluppo, circa 20 € al lancio + consumi** |

## 12. Punti tecnici aperti
Nessuno blocca l'approvazione. Da verificare al momento dell'implementazione:
1. **Termini SEE** di Google Maps Platform (prima della Fase 2).
2. Quale fascia di prezzo di Places attiva la nostra field mask (costi).
3. Prezzo attuale di Vercel Pro (prima che la Fase 1 vada online; ok del fondatore già dato, D15).
4. Termini del fornitore meteo (MET Norway).
5. Opzioni di Clerk per i dati in UE, per la privacy policy.
6. Disponibilità dell'elaborazione AI in UE presso Anthropic, per la privacy policy.

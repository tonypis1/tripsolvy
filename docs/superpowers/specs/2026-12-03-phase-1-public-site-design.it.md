# Fase 1 — Sito pubblico: design

> Stato: **APPROVATO dal fondatore il 4 dicembre 2026.**
> Traduzione italiana di [`…-design.md`](2026-12-03-phase-1-public-site-design.md); per chi sviluppa il riferimento è la versione inglese.
> Si basa su: [`PRODUCT_SPEC.it.md`](../../PRODUCT_SPEC.it.md) (§3.1, §14, §15, §16, §17, §18), [`ARCHITECTURE.it.md`](../../ARCHITECTURE.it.md), [`PLAN.it.md`](../../PLAN.it.md) Fase 1, decisioni D10, D14–D16, D23–D30 in [`DECISIONS.md`](../../DECISIONS.md).
> I punti marcati **[scelta di Claude]** sono proposte che puoi cambiare prima dell'approvazione.

---

## 1. Obiettivo

Mettere online su `tripsolvy.com` un sito che **spiega TripSolvy a colpo d'occhio e raccoglie iscrizioni vere** alla lista d'attesa, con doppio opt-in. La lista è il serbatoio da cui sceglierai i circa 50 beta tester della Fase 2 (D14). La fase è riuscita quando il sito è online, i testi legali sono stati rivisti, i dati si misurano (dopo il consenso) e le persone possono iscriversi e confermare in italiano e in inglese.

## 2. Obiettivi, esclusioni, anti-obiettivi

**Obiettivi**
- Una landing che renda chiara la promessa già dalla prima schermata: *una risposta, non una lista*, per city break di 1-3 notti nelle 5 città di lancio.
- Mostrare i tre servizi della home (Now, Check, Vote) come appariranno nel prodotto; Plan, Escape e Local come "in arrivo".
- Pagine prezzi e FAQ; lista d'attesa con doppio opt-in e due domande facoltative (D26).
- Pagine legali (privacy, termini, cookie) scritte in bozza per la revisione dell'avvocato, con te come titolare persona fisica (D15, D25).
- Consenso ai cookie; PostHog UE caricato solo dopo il consenso.
- Inglese (predefinito) + italiano, SEO tecnico, Lighthouse mobile ≥ 90, WCAG 2.2 AA.
- Messa online su `tripsolvy.com` (DNS su Hostinger, D24), con Vercel Pro al momento del lancio (D15).

**Esclusi da questa fase**
- Qualsiasi funzione dell'app: Now, Check e Vote non funzionano ancora, e il sito dice "in arrivo con la beta".
- Account, pagamenti, Clerk, Stripe (Fase 2).
- Pagine SEO generate per città e situazione (più avanti); un blog.
- Email di marketing o newsletter oltre alle email della lista d'attesa.

**Anti-obiettivi (un fallimento anche se "funziona")**
- Il sito lascia credere che l'app funzioni già, oppure mostra recensioni finte, numeri di utenti finti, loghi di giornali finti o testimonianze inventate.
- Il locale d'esempio nelle bozze dell'app potrebbe sembrare un consiglio vero (§5.4).
- Analytics o qualsiasi cookie non necessario prima del consenso; rifiutare più difficile che accettare.
- Un'iscrizione che invia email senza conferma, o che si può usare per mandare spam ad altri.
- Un sito scuro bellissimo che non rispetta il contrasto o non si legge all'aperto su un telefono.

## 3. Vincoli

- Lo stack costruito nella Fase 0 (Next.js 16, next-intl, Tailwind 4, Zod, Vitest, Playwright, pnpm 12 con controllo sull'età dei rilasci, Node 26). `eslint.config.mjs` è protetto da un hook locale e non si modifica mai.
- Il nome del brand solo in `src/config/brand.ts`; i testi dell'interfaccia solo in `messages/{en,it}.json`.
- Le variabili d'ambiente solo tramite `src/env.ts`, che **va diviso in parte privata (solo server) e parte pubblica prima di aggiungere il primo segreto** (lasciato dalla Fase 0).
- GDPR: raccolta minima dei dati, dati in UE dove possibile (Neon Francoforte, PostHog UE, Resend regione UE se disponibile: da verificare).
- Design: alla costruzione della landing si applica la skill di design del progetto (`design-taste-frontend`): niente viola, niente elementi inclinati, una sezione per schermata, foto e interfacce reali dove servono, piccole animazioni al passaggio del mouse, ingresso dell'apertura una sola volta, rispetto della preferenza "riduci il movimento".
- Servono azioni tue per: record DNS su Hostinger, verifica del dominio su Resend, segreti su Vercel, revisione dell'avvocato, passaggio a Vercel Pro (ok già dato, prezzo da confermare al momento).

## 4. Approcci valutati (aspetto del brand)

| | Approccio | Compromesso | Esito |
|---|---|---|---|
| **A** | Tre bozze cliccabili e usa e getta della prima schermata | Concreto, veloce, non si butta niente di grosso | **Scelto (D27)** |
| B | Prima un documento completo con il sistema di design | Troppo astratto per un fondatore non designer | Scartato |
| C | Immagini di landing generate dall'AI | Non sono pagine vere; ingannano su un telefono | Scartato |

Hai scelto la **direzione 3 · Notturno** (D28).

## 5. Sistema del brand (da "Notturno")

### 5.1 Colori
| Nome | Valore | Uso |
|---|---|---|
| `--bg` | `#0F1420` | sfondo della pagina |
| `--surface` | `#1A2133` | schede, bottoni |
| `--surface-2` | `#232C42` **[scelta di Claude]** | superfici in rilievo, bordi |
| `--text` | `#F2F4F8` | testo |
| `--muted` | `#B6C2D6` | testo secondario |
| `--accent` | `#FF7A3D` (mandarino) | azioni principali, evidenziazioni |
| `--accent-2` | `#3DD6C4` (acquamarina) | accento secondario, contorno del focus, conferme |
| `--danger` | `#FF5A5F` **[scelta di Claude]** | errori (il "rosso" di Check) |
| `--warning` | `#FFC24B` **[scelta di Claude]** | il "giallo" di Check |

Ogni coppia testo/sfondo deve superare il livello WCAG AA (≥ 4,5:1 per il testo normale, ≥ 3:1 per testi grandi ed elementi dell'interfaccia); i bottoni usano testo scuro sul mandarino. Ogni coppia viene verificata con dei test.

### 5.2 Tema chiaro **[scelta di Claude]**
Notturno nasce scuro. Una variante chiara (sfondo bianco caldo, stessi accenti scuriti per il contrasto) si attiva da sola quando il dispositivo di chi visita preferisce il tema chiaro, e c'è anche un interruttore nel piè di pagina. Motivo: leggibilità all'aperto, di giorno, su telefono (chi usa l'app cammina in città) e accessibilità.

### 5.3 Caratteri
- Titoli: **Bricolage Grotesque** (variabile, spessore 700-800); testi: **Figtree** (400-600). Caricati con `next/font`, cioè salvati nel sito al momento della build: nessuna richiesta a Google mentre si naviga (privacy). Set di caratteri latino ed esteso.
- Sostituiscono i caratteri di partenza Geist/Arial (lasciato dalla Fase 0).
- Dimensioni (telefono → computer): titolo principale 44→72 px, titoli di sezione 32→48, testo 16→18, testo piccolo 14. Righe al massimo di circa 70 caratteri.

### 5.4 Forme, icone, movimento
- Angoli **arrotondati** (app per il pubblico): schede 20-24 px, bottoni a pillola o 20 px.
- La proposta di Now è una **carta da "girare"** (scorrimento o "avanti"), dritta e non inclinata; resta l'ombra acquamarina sfalsata della bozza.
- Icone: un unico set open source di icone per l'interfaccia (es. Lucide) per Now, Check, Vote e il resto **[scelta di Claude]**; niente emoji nel sito vero.
- **I contenuti d'esempio nelle bozze sono chiaramente inventati** (es. "Tasca do Largo"), segnalati come esempio con testo nascosto per gli screen reader, e mai presentati come un consiglio vero.
- Movimento: l'apertura entra una volta al caricamento; le schede si alzano di 2 px al passaggio del mouse e i bottoni reagiscono alla pressione. Un solo "momento" animato nella landing: la carta di Now gira tra 3 proposte d'esempio (ciclo ≤ 4 secondi, pausa al passaggio del mouse o al focus, ferma per chi ha scelto "riduci il movimento").

### 5.5 Tono di voce
Complice, giocoso, in seconda persona ("tu" in italiano, "you" in inglese), frasi brevi, numeri concreti (minuti a piedi, euro risparmiati). Mai: superlativi senza dati, finta urgenza, sensi di colpa. Il titolo dalla bozza: IT "E adesso? Te lo diciamo noi." / EN "What now? We'll tell you." **[scelta di Claude sulla versione inglese]**.

## 6. Mappa del sito e contenuti

Tutte le pagine esistono sotto `/en/...` e `/it/...`, con i collegamenti `hreflang` tra le due lingue.

### 6.1 Landing `/` (sezioni, una per schermata su computer)
1. **Apertura** — titolo (la frase del tono di voce) + una frase che nomina categoria e pubblico ("city break brevi, 1-3 notti, a Roma, Parigi, Barcellona, Lisbona, Amsterdam") + invito alla lista d'attesa + un telefono con la home dell'app (tre bottoni e la carta di Now).
2. **Come funziona** — 3 passi: chiedi → scegliamo tra posti reali e aperti → una risposta + piano B.
3. **Now** — cosa fa, la carta che gira, le modalità (bleisure, passeggino, ritmo lento, pre-serata).
4. **Check** — foto di un menù → bozza del verdetto a semaforo, con la frase "è una stima" ben visibile.
5. **Vote** — link per il gruppo, circa 20 swipe, "in arrivo con la beta".
6. **In arrivo** — Plan, Escape, Local in tre piccole schede.
7. **Anteprima prezzi** — Trip Pass 4,99 € (72 ore, una città), Check Pack 2,99 € (5 scansioni), Annuale 39 €/anno (D9, D18); "prova gratis: 3 Now + 3 Check, la prima senza account" (D9b); link a `/pricing`.
8. **Anteprima FAQ** — 4 domande, link a `/faq`.
9. **Lista d'attesa** — modulo (§7) + cosa succede dopo.

Piè di pagina: cambio lingua, interruttore del tema, link legali, email di contatto, link "impostazioni cookie".

### 6.2 `/pricing`
I tre prodotti dell'MVP (D9, D17, D18) con cosa include ciascuno, prezzi in euro IVA inclusa, "il Group Pass arriva con Vote", la prova gratuita, e una nota onesta: **i pagamenti aprono con la beta** (nessun checkout nella Fase 1).

### 6.3 `/faq`
Circa 10 domande e risposte: cos'è, quali città, come scegliamo i posti (posti reali, orari verificati, nessun posto inventato), quanto è affidabile Check (è una stima), privacy (posizione solo con consenso, foto cancellate), le affiliazioni non influenzano mai le scelte, prezzi, quando parte la beta, come entrare, come cancellare i miei dati.

### 6.4 Pagine legali: `/privacy`, `/terms`, `/cookies`
Scritte in bozza da Claude in inglese e italiano partendo da PRODUCT_SPEC §14 e dai trattamenti reali della Fase 1 (lista d'attesa, consenso, analytics, hosting). Titolare: tu, con nome e cognome + `infots@tripsolvy.com` (D29, D30; nessun indirizzo postale salvo richiesta dell'avvocato). Restano marcate "bozza — in revisione legale" **finché non mi confermi l'approvazione dell'avvocato**; fino ad allora il sito non va online.

### 6.5 Pagine della lista d'attesa
`/waitlist/confirm?token=…` (confermato / scaduto / già confermato), `/waitlist/unsubscribe?token=…`.

### 6.6 404
404 tradotta con il testo già nell'HTML del server (correzione lasciata dalla Fase 0); 404 generale per gli indirizzi senza lingua.

## 7. Lista d'attesa (doppio opt-in)

**Campi del modulo:** email (obbligatoria); prossima città (facoltativa: le 5 città di lancio + "altro"); con chi viaggi (facoltativa: da solo, in coppia, con amici, in famiglia con bambini, per lavoro, altro); casella di consenso per l'email di conferma, con link alla privacy (obbligatoria); un campo nascosto anti-bot. La lingua viene registrata dalla pagina.

**Flusso**
1. Invio del modulo → controllo dei dati (Zod) → limite di richieste (per IP, salvato solo come impronta, e per email) → se l'email è già confermata: stesso messaggio di successo (nessuno può scoprire chi è iscritto) → altrimenti si salva la riga in attesa con un codice casuale (ne salviamo solo l'impronta SHA-256), valido **48 ore** **[scelta di Claude]**.
2. Invio dell'email di conferma con Resend nella lingua di chi si iscrive (modello React Email), mittente e indirizzo di risposta `infots@tripsolvy.com`, l'unica casella (D29).
3. Clic → la pagina di conferma registra la conferma e mostra "ci sei" + cosa succede dopo; **nessuna** email di benvenuto, per restare a una sola email **[scelta di Claude]**.
4. Ogni email ha il link per cancellarsi; la cancellazione elimina la riga (raccolta minima dei dati) **[scelta di Claude]**.
5. Le righe non confermate si cancellano dopo 7 giorni con un'attività programmata (Vercel Cron) **[scelta di Claude]**.

**Casi particolari [scelta di Claude]**
- Email in attesa inviata di nuovo: un nuovo codice sostituisce il vecchio e parte una nuova email, al massimo una ogni 10 minuti e 3 ogni 24 ore per indirizzo; oltre, stesso messaggio di successo e nessun invio.
- Email già confermata inviata di nuovo: stesso messaggio di successo e **nessuna email**; il server segue lo stesso percorso, così il tempo di risposta non rivela chi è iscritto.
- Codice scaduto o sconosciuto: la pagina dice che il link è scaduto e mostra di nuovo il modulo (niente bottone "rinvia", che si potrebbe usare in automatico).
- Cancellazione: elimina la riga e conserva solo l'impronta SHA-256 dell'email in `waitlist_suppressions`, così a quell'indirizzo non arriva più nessuna email; una nuova iscrizione da quell'indirizzo è possibile ma richiede comunque il clic di conferma, che toglie il blocco.

**Dati (Neon, UE)** — tabella `waitlist`: `id, email (unica, in minuscolo), locale, next_city?, travel_party?, token_hash, token_expires_at, last_sent_at, sends_24h, confirmed_at?, consent_text_version, created_at, ip_hash?` (nessun IP in chiaro); tabella `waitlist_suppressions`: `email_hash, created_at`. Nessun uso di marketing oltre agli inviti alla beta e alle novità sul lancio, come scritto nel modulo.

**Testo del consenso [scelta di Claude]:** il testo della casella e il riassunto dell'informativa stanno in `messages/*.json`; `consent_text_version` è un valore nel codice che si aggiorna ogni volta che quel testo cambia. L'avvocato lo rivede insieme alle pagine legali.

**Ambienti [scelta di Claude]:** le anteprime usano un ramo del database Neon per ogni PR (integrazione Vercel–Neon) e inviano email solo a una lista di indirizzi di prova (`WAITLIST_EMAIL_ALLOWLIST`, solo server); la produzione invia a tutti. La CI e i test end-to-end non chiamano mai Resend (simulato); Upstash e PostHog sono disattivati nella CI.

**Protezione dagli abusi:** campo nascosto anti-bot + limiti di richieste per IP e per email (Upstash Redis, piano gratuito) **[scelta di Claude]**; nessun CAPTCHA (accessibilità e privacy).

## 8. Consenso e analytics

- Un banner dei cookie leggero fatto da noi, senza servizi esterni **[scelta di Claude]**, con due categorie: *necessari* (cookie della lingua `NEXT_LOCALE`, 1 anno; cookie del consenso, 6 mesi) e *analytics* (PostHog). "Rifiuta" e "Accetta" ugualmente in evidenza; "Impostazioni" per scegliere; si riapre dal piè di pagina. Entrambi i cookie sono elencati in `/cookies`.
- PostHog UE si carica **solo dopo** il consenso agli analytics; nessuna raccolta automatica dei campi dei moduli; eventi (sottoinsieme di PRODUCT_SPEC §15): `landing_viewed`, `waitlist_submitted`, `waitlist_confirmed`, `cta_clicked`, `locale_switched`, `pricing_viewed`, `faq_opened`.
- Monitoraggio degli errori (Sentry) **rimandato alla Fase 2** **[scelta di Claude]**: non c'è ancora un account Sentry (D4) e per un sito di presentazione bastano i log di Vercel.

## 9. SEO

Metadati per ogni pagina (titolo, descrizione, indirizzo canonico, `hreflang` EN/IT/predefinito), `sitemap.xml`, `robots.txt` (la produzione si fa indicizzare, le anteprime no), immagini di anteprima per i social generate per ogni lingua con `next/og` nello stile del brand, dati strutturati JSON-LD `Organization` + `WebSite`. L'indirizzo base in produzione viene da `NEXT_PUBLIC_SITE_URL`; le anteprime lo ricavano dall'indirizzo che dà Vercel (lasciato dalla Fase 0). Correzione: gli indirizzi sconosciuti con un punto devono dare 404 già alla prima richiesta (lasciato dalla Fase 0).

## 10. Livello di qualità

PRODUCT_SPEC §16: test verdi, tipi e lint puliti, responsive da 360 px al computer, tastiera, contrasto e screen reader (WCAG 2.2 AA), EN + IT, eventi di analytics collegati, stati di errore, caricamento e vuoto, documentazione aggiornata, anteprima controllata. Lighthouse mobile ≥ 90 su ogni pagina pubblica, misurato nella CI su una build di produzione locale, perché le anteprime sono dietro il login di Vercel **[scelta di Claude: controllo Lighthouse nella CI]**.

**Immagini [scelta di Claude]:** il prodotto si mostra con schermate dell'app ricostruite in HTML/CSS (carta di Now, verdetto di Check, swipe di Vote), che sono la "vera interfaccia" di un prodotto che ancora non esiste; l'atmosfera delle città usa foto con licenza delle 5 città di lancio (es. licenza Unsplash), con i crediti in una riga in fondo alla pagina, mai presentate come utenti o clienti. Sulla landing si applica il controllo finale della skill di design.

## 11. Messa online (tu + Claude)

1. Tu: su Vercel aggiungi `tripsolvy.com` (+ reindirizzamento da `www`); su Hostinger inserisci i record DNS che Vercel ti mostra (guida `docs/guides/dns-hostinger.it.md`).
2. Tu: su Resend aggiungi il dominio e inserisci su Hostinger i record SPF/DKIM (e DMARC); la casella `infots@tripsolvy.com` (D29) esiste già su Hostinger e riceve risposte e richieste privacy.
3. Tu: inserisci i segreti su Vercel (chiave API di Resend, Upstash, chiave pubblica di PostHog; Neon tramite l'integrazione con Vercel).
4. Tu: l'avvocato approva i testi legali → io tolgo le scritte "bozza".
5. Tu: passi a Vercel Pro (D15) → io pubblico in produzione → prova finale (lista d'attesa dall'inizio alla fine con una casella vera, consenso, entrambe le lingue, Lighthouse).

## 12. Lasciato dalla Fase 0 (da fare nella Fase 1)
- Dividere `src/env.ts` in parte solo server e parte pubblica prima dei segreti.
- Indirizzo del sito nelle anteprime ricavato dalle variabili di sistema di Vercel; in produzione da `NEXT_PUBLIC_SITE_URL`.
- Testo della 404 nell'HTML del server; 404 già alla prima richiesta per gli indirizzi con un punto.
- Caratteri tramite `next/font` (togliere i resti di Geist/Arial).
- Configurazione di Vitest in `.mts` (avviso CJS); il test del brand usa il percorso del file invece di `process.cwd()`.
- In `src/config/brand.ts`, `supportEmail` passa da `support@tripsolvy.com` a `infots@tripsolvy.com` (D29).

## 13. Lasciato a chi sviluppa
Suddivisione in componenti, testi esatti nel rispetto del tono e dei fatti sopra (li rivedi nell'anteprima), scelta di foto e illustrazioni nel rispetto delle regole della skill di design, organizzazione dei file di test, Upstash o un'alternativa se le condizioni del piano gratuito sono cambiate (da verificare), struttura dei modelli React Email, orario esatto dell'attività programmata.

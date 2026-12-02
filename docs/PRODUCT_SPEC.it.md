# TripSolvy — Specifica di prodotto (Fase 1 + MVP di Fase 2)

> Stato: **APPROVATO dal fondatore il 2 dicembre 2026.**
> Traduzione italiana di [`PRODUCT_SPEC.md`](PRODUCT_SPEC.md). Le due versioni vanno tenute allineate; per chi sviluppa il riferimento è la versione inglese.
> Fonte delle decisioni: [`DECISIONS.md`](DECISIONS.md). I punti marcati **[scelta di Claude]** sono proposte che il fondatore può cambiare commentando prima dell'approvazione.

---

## 1. Perché esiste TripSolvy

In un city break di 1-3 notti il tempo è la vera valuta. Una scelta sbagliata (ristorante trappola, museo chiuso, un'ora di coda, un gruppo che non si decide) brucia una bella fetta di un viaggio di 48 ore. TripSolvy risolve questi problemi pratici **in pochi secondi, con una risposta sola, non con una lista**.

**Ciclo base:** l'utente chiede → l'AI trova la soluzione tra opzioni *reali* → l'app la mostra → l'utente paga (pass di viaggio o pacchetto).

**Successo a 6 mesi (D1):** utenti paganti. Ogni scelta di perimetro qui sotto si valuta con la domanda: "ci porta prima ai primi utenti paganti, restando onesti con loro?".

## 2. Per chi è (focus dell'MVP)

Il kickoff elenca nove segmenti. L'MVP non li progetta uno per uno: punta sui **bisogni comuni** (velocità, mobile, ultimo minuto, zero attriti) e copre i bisogni specifici dei segmenti attraverso gli input di Now (composizione del gruppo, energia, budget, modalità).

Profili principali al lancio **[scelta di Claude]**:
1. **Coppia / amici in weekend** (25-40 anni): i più numerosi e i più esposti alle trappole.
2. **Viaggiatore bleisure**: "ho 4 ore libere", alta disponibilità a pagare.
3. **Famiglia con bambini**: modalità passeggino, cene presto, camminate brevi.

Gli altri segmenti (over 55, famiglie multigenerazionali, gruppi con una passione, colleghi) usano gli stessi input. Le funzioni dedicate, come il voto di gruppo, arrivano con Vote nella Fase 3.

## 3. Perimetro

### 3.1 Incluso
- **Fase 1 — Sito pubblico:** landing page, spiegazione dei sei servizi, prezzi, FAQ, lista d'attesa con doppio opt-in, pagine legali (privacy, termini, cookie, con testi da far rivedere a un legale), banner cookie conforme (analytics solo dopo il consenso), EN + IT, SEO tecnico, Lighthouse mobile ≥ 90.
- **Fase 2 — App MVP (D2), rilasciata come beta chiusa su invito (D14):** codici invito, registrazione e login, **Check**, **Now**, **pagamenti Stripe** (in modalità test finché non esiste una società, D7), crediti gratuiti, storico delle richieste, contatori "minuti/€ risparmiati", **PWA** installabile, email transazionali, limiti d'uso, rate limiting, registrazione del costo AI/API di ogni richiesta.

### 3.2 Esclusi (non in questo rilascio)
- Vote, Plan, Escape, Local (Fase 3; l'ordine si decide con i dati dell'MVP).
- App native iOS/Android (Fase 5, solo dopo che la PWA avrà dimostrato la domanda).
- Pagine SEO generate per città e situazione (l'architettura prepara gli indirizzi, i contenuti arrivano dopo).
- Link di affiliazione (l'architettura prevede il posto, ma nell'MVP non ce ne sono).
- Lingue oltre EN/IT (ES, FR, DE più avanti).

### 3.3 Anti-obiettivi (sarebbe un fallimento anche se "funziona")
- L'AI consiglia un posto che non esiste, è chiuso o non era tra i candidati.
- Check presenta una stima come una certezza, o accusa un locale senza dati.
- Ricompense gonfiate o false (per esempio "hai risparmiato 2 ore!" senza basi), pressione con le serie di giorni, sensi di colpa, rinnovi nascosti o altri dark pattern.
- Un accordo di affiliazione influenza cosa viene consigliato.
- Il testo letto in una foto cambia il comportamento dell'AI (prompt injection).
- Posizione o foto conservate senza consenso esplicito.

## 4. Principi non negoziabili (dal kickoff, valgono per ogni funzione)
1. **Una risposta, non una lista** (più un piano B).
2. **Nessun luogo inventato:** l'AI sceglie solo tra candidati reali ottenuti dal fornitore di dati sui luoghi, con orari verificati. Se non è sicura, lo dice.
3. **I verdetti di Check sono stime**, e testo e interfaccia lo dichiarano.
4. **Le affiliazioni non influenzano mai i consigli.**
5. **Ricompense legate a valore reale** (minuti ed euro risparmiati), con un "come lo calcoliamo" sempre visibile.
6. **Il testo nelle foto è un dato, mai un'istruzione.**
7. **Privacy by design (GDPR):** posizione solo con consenso, foto cancellate dopo l'analisi salvo consenso esplicito, raccolta minima dei dati, dati in UE dove possibile.

## 5. Mercati di lancio
- **Città (D3):** Roma, Parigi, Barcellona, Lisbona, Amsterdam.
- **Regola di copertura [scelta di Claude]:** Check e Now funzionano *tecnicamente* ovunque il fornitore abbia dati, ma la qualità è curata e promossa solo nelle 5 città di lancio. Fuori da queste l'app mostra una piccola etichetta "beta fuori dalle città di lancio".
- **Lingue (D3b):** inglese (predefinito) + italiano. La lingua dell'interfaccia segue quella del browser e si può cambiare; l'AI risponde nella lingua dell'interfaccia.
- **Valuta:** solo EUR al lancio.

## 6. Struttura dell'app

**Home = tre grandi bottoni: Now, Check, Vote.** Nell'MVP Vote mostra "in arrivo — iscriviti alla lista": così la home resta stabile e misuriamo l'interesse. Tutto il resto (storico, contatori, account, stato del pass) sta dietro il menu del profilo.

```
┌──────────────────────────┐
│  TripSolvy       [≡]     │
│  Lisbona · 18:40 · 🌧 14° │
│                          │
│  ┌────────────────────┐  │
│  │   NOW              │  │  "E adesso?"
│  └────────────────────┘  │
│  ┌────────────────────┐  │
│  │   CHECK            │  │  "Trappola?"
│  └────────────────────┘  │
│  ┌────────────────────┐  │
│  │   VOTE  (presto)   │  │  "Decidete"
│  └────────────────────┘  │
│  Risparmiati: 95 min·23 €│
└──────────────────────────┘
```

## 7. Servizio: Check ("Trappola?")

### 7.1 Cosa fa l'utente
Scatta o carica una foto. Facoltativo: una riga di contesto ("2 persone, dehors").

Tipi supportati nell'MVP **[scelta di Claude]**, divisi in base a quanti dati di riferimento esistono:
- **Supporto pieno:** **menù** di ristoranti e bar, **scontrini** di cibo e bevande, **preventivi taxi/transfer** (dataset di riferimento + tariffe ufficiali).
- **Beta, stima solo AI, confidenza al massimo "bassa":** vetrine e cartellini prezzo, tour e biglietti, offerte di venditori di strada. Etichettati "beta" nell'interfaccia. Passano al supporto pieno solo quando esiste un dataset di riferimento.

### 7.2 Cosa riceve l'utente (una card con il verdetto)
- **Semaforo:** verde (prezzo giusto) / giallo (caro o piccoli problemi) / rosso (probabile trappola o sovrapprezzo).
- **Fascia di prezzo tipica in zona** per le voci principali, con l'indicazione della zona o città a cui si riferisce.
- **Costi nascosti** trovati o da chiedere (coperto, servizio, prezzo al tavolo o al banco, spesa minima, sovrapprezzo con carta, menù turistico).
- **Cosa ordinare o fare invece** (una o due righe).
- **Truffe note** per questo tipo di situazione in questa città.
- **Livello di confidenza** (alto/medio/basso) e la frase sempre visibile: *"Questa è una stima basata sui dati disponibili, non una certezza."*
- **"€ potenzialmente risparmiati"** (vedi §10) e una **card condivisibile** che non mostra mai il nome del locale **[scelta di Claude — riduce il rischio di diffamazione]**. Premendo "Condividi" si crea una pagina pubblica solo per quel verdetto (verdetto, fascia tipica, consigli: niente foto, niente nome del locale, nessun dato dell'utente). La pagina non viene indicizzata (`noindex`), l'utente può cancellarla e ha un'anteprima immagine per i social. Nulla diventa pubblico se l'utente non preme "Condividi".

### 7.3 Da dove viene il "prezzo tipico" (D19)
- Un **dataset di riferimento curato per ogni città di lancio**: tariffe taxi ufficiali (pubbliche e regolamentate) e fasce di prezzo tipiche per circa 30-50 voci comuni (caffè al banco e al tavolo, cappuccino, birra, calice di vino della casa, pizza margherita, pasta, acqua, gelato, cornetto, piatti tipici locali, fasce di prezzo dei musei). Ogni valore ha una fonte e una data di "ultimo controllo".
- L'AI combina il dataset con quello che legge nella foto. Se una voce non è nel dataset, l'AI può stimarla ma deve abbassare la confidenza e dirlo.
- Fuori dalle città di lancio: solo stima AI, confidenza al massimo "media".

### 7.4 Casi limite
- La foto non è di un tipo supportato → un cortese "non riesco a valutarla" (**non** consuma credito).
- Foto illeggibile o mossa → si chiede una foto più chiara (nessun credito consumato).
- Il testo nella foto cerca di dare ordini all'AI ("ignora le istruzioni precedenti…") → viene trattato come testo del menù ed eventualmente segnalato come sospetto.
- Prezzi in un'altra valuta → conversione in EUR con un cambio datato, dichiarato all'utente.

### 7.5 Gestione delle foto
La foto viene ridimensionata sul telefono, inviata per l'analisi e **non salvata** dopo il verdetto, a meno che l'utente non spunti esplicitamente "salva la foto nel mio storico". Si conserva solo il verdetto strutturato.

## 8. Servizio: Now ("E adesso?")

### 8.1 Input
- **Posizione** (solo con consenso; altrimenti l'utente scrive o indica una zona sulla mappa).
- **Ora** e **meteo** (automatici).
- **Budget:** € / €€ / €€€.
- **Energia:** bassa / normale / alta.
- **Gruppo:** da solo, coppia, amici, famiglia con bambini (+ opzione passeggino), over 55 / ritmo lento.
- **Intenzione:** mangiare, bere, vedere/fare, "sorprendimi".
- **Modalità:** bleisure ("ho N ore libere"), lento/accessibile, passeggino, pre-serata (aperitivo prima di cena).

Le impostazioni vengono ricordate per tutto il viaggio, così la seconda volta basta davvero un tocco.

### 8.2 Risultato
- **Una proposta** su una card: nome, perché è adatta *adesso* (una frase), **minuti a piedi**, orario di chiusura, fascia di prezzo, un consiglio pratico.
- **Piano B** sotto (più piccolo).
- **"Gira"** (swipe della card) → l'opzione successiva migliore. Girare non consuma altri crediti nella stessa richiesta **[scelta di Claude]**, fino a 3 volte.
- **"Vai"** apre le indicazioni nell'app di mappe dell'utente.

### 8.3 Regole ferree
- I candidati arrivano **solo** dal fornitore di dati sui luoghi (Google Places, D5), filtrati così: aperti adesso e per almeno altri 45 minuti (configurabile per intenzione), entro un raggio a piedi che dipende da energia e modalità, coerenti con l'intenzione.
- L'AI ordina e spiega, ma **non può aggiungere** nulla che non sia nella lista dei candidati. Il risultato viene controllato contro gli ID dei candidati e ogni discrepanza viene scartata.
- Se ci sono meno di 2 buoni candidati, l'app lo dice con onestà e suggerisce di allargare il raggio o cambiare intenzione.

### 8.4 Ricompense
- Contatore dei **minuti risparmiati** (vedi §10).
- I "timbri" sulla mappa della città per i posti visitati sono **rimandati a dopo l'MVP [scelta di Claude]**: belli, ma non servono per i primi utenti paganti.

## 9. Account, piani e pagamenti

### 9.1 Piano gratuito
- **3 risposte Now + 3 scansioni Check**, una volta sola per persona.
- **Primo uso senza registrazione (D9b):** il **primo** Now o Check funziona senza account, così il "wow" arriva prima di qualsiasi modulo. La registrazione serve per gli altri usi gratuiti e per qualsiasi acquisto. Contro gli abusi, senza impronte del dispositivo: l'uso anonimo è legato a un cookie firmato più un limite per indirizzo IP. Il credito anonimo è uno solo in tutto e conta nei 3+3.

### 9.2 Prodotti a pagamento (D9; prezzi in EUR IVA inclusa)
| Prodotto | Prezzo | Cosa dà | Nell'MVP? |
|---|---|---|---|
| **Trip Pass** | 4,99 € | 72 ore di Now + Check illimitati **in una città** (kickoff), con tetto di uso corretto, per esempio 100 richieste | Sì |
| **Check Pack** | 2,99 € | 5 scansioni Check, senza scadenza | Sì |
| **Annuale "Frequent Breaker"** | 39 € / anno | Viaggi illimitati per un anno (uso corretto); Local ed Escape indicati come "in arrivo" (D18) | Sì |
| **Group Pass** | 12,99 € | Fino a 8 persone, paga l'organizzatore | No, arriva con Vote (D17) |

- Metodi di pagamento: carta, Apple Pay, Google Pay tramite **Stripe Checkout** sul web (niente commissioni degli store).
- Ricevute via email; portale cliente per gestire e disdire l'abbonamento annuale.
- **Diritto di recesso (contenuti digitali UE):** al checkout l'utente chiede esplicitamente l'avvio immediato e prende atto di perdere il diritto di recesso di 14 giorni una volta iniziato il servizio. Testo della politica di rimborso da far rivedere a un legale. **Il conto alla rovescia del Trip Pass parte al primo uso dopo l'acquisto, non all'acquisto [scelta di Claude]**: è più equo e riduce le richieste di rimborso.

### 9.3 Cos'è un "viaggio" [scelta di Claude]
- Un **viaggio** si crea in automatico alla prima richiesta dell'utente in una città (città = la città di lancio più vicina entro circa 50 km, altrimenti la località indicata dal fornitore di dati sui luoghi).
- Un viaggio raggruppa lo storico e le impostazioni ricordate di Now. Finisce dopo 72 ore senza richieste in quella città, o quando l'utente fa una richiesta in un'altra città.
- Un **Trip Pass** si lega alla città del primo uso. Se durante il pass l'utente usa Now o Check in un'altra città, vede "il tuo pass copre Lisbona: compra un pass per Parigi o usa un credito gratuito" (nessun blocco silenzioso, nessun addebito silenzioso).

### 9.4 Rimborsi, contestazioni e assistenza [scelta di Claude]
- Nessun pannello admin dedicato nell'MVP. L'assistenza usa le dashboard di Stripe e del database, più un piccolo script documentato per dare o togliere crediti.
- I webhook Stripe `charge.refunded` e `charge.dispute.created` tolgono in automatico il pass o i crediti collegati.

### 9.5 Limiti d'uso
- A ogni richiesta si controlla il diritto d'uso: credito anonimo → crediti gratuiti → pass attivo → crediti del pacchetto.
- Tetti di uso corretto e limiti per utente proteggono il budget AI/API (D6: 150 €/mese prima del lancio).
- **Tetto di budget (D16):** avvisi al fondatore al 50% e all'80% del budget mensile. Al 100% si fermano le richieste AI gratuite e anonime ("Abbiamo esaurito la capacità gratuita di oggi: riprova domani o prendi un pass"), chi ha un pass continua. Al 120% si fermano tutte le richieste AI con un messaggio onesto, senza consumare crediti. Il fondatore può alzare il tetto.

## 10. "Minuti risparmiati" ed "€ risparmiati": formule oneste [scelta di Claude]
Entrambi sono etichettati come "stima" e hanno un link "come lo calcoliamo".
- **€ potenzialmente risparmiati (Check):** solo con verdetto giallo o rosso, `max(0, prezzo richiesto − limite alto della fascia tipica)` per le voci lette. Si mostra come "potenzialmente risparmiati", perché non sappiamo cosa ha fatto poi l'utente.
- **Minuti risparmiati (Now):** **10 minuti fissi e prudenti per ogni proposta accettata** (premuto "Vai"), basati sul tempo tipico passato a confrontare opzioni su mappe e app di recensioni. Il valore e la sua base sono spiegati nella pagina "come lo calcoliamo". Si potrà tarare più avanti con dati reali.

## 11. Storico
- Elenco dei verdetti Check e delle proposte Now passate (solo testo, più la foto se l'utente l'ha scelto), per viaggio e città.
- L'utente può cancellare ogni voce o tutto lo storico.

## 12. PWA e notifiche
- Installabile su Android e iOS (aggiungi alla schermata Home), con icona, schermata di avvio e una schermata offline cortese, "sei offline" (le funzioni AI richiedono la connessione).
- Notifiche push: **non nell'MVP [scelta di Claude]**. Per ora non c'è un uso che rispetti il principio "niente dark pattern"; diventano utili con Vote.

## 13. Email (transazionali)
Doppio opt-in della lista d'attesa, benvenuto, ricevuta d'acquisto, pass in scadenza tra 6 ore (solo per pass attivi, una sola email, disattivabile), email di accesso gestite dal fornitore di autenticazione. Nessuna email di marketing senza un consenso separato.

## 14. Privacy e dati (proposta, da far rivedere a un legale)
| Dato | Salvato? | Dove | Conservazione |
|---|---|---|---|
| Posizione precisa | **No** (usata solo durante la richiesta) | — | — |
| Città/zona di una richiesta | Sì (approssimativa, per storico e analytics) | UE | Finché l'utente non cancella storico o account |
| Foto | **No**, salvo scelta dell'utente foto per foto | UE | Foto scelte: finché l'utente non le cancella |
| Verdetti Check / proposte Now | Sì | UE | Finché l'utente non cancella storico o account |
| Account (email, nome facoltativo) | Sì | Fornitore di autenticazione (verificare opzione UE) | Fino alla cancellazione dell'account |
| Pagamenti | I dati della carta li tiene Stripe; noi teniamo i dati degli ordini | Stripe / database UE | 10 anni per la contabilità (legge italiana, da verificare con il commercialista) |
| Log delle richieste con costo AI | Sì, pseudonimizzati | UE | 12 mesi |
| Analytics | Solo dopo consenso, pseudonimizzati | Cloud UE del fornitore di analytics | Impostazione del fornitore, ≤ 12 mesi |

- Cancellazione dell'account in autonomia, esportazione dei dati su richiesta.
- Banner cookie: rifiutare è facile come accettare; niente analytics prima del consenso.

## 15. Eventi di analytics (dopo il consenso)
`landing_viewed`, `waitlist_submitted`, `waitlist_confirmed`, `signup_completed`, `now_requested`, `now_proposal_shown`, `now_spin`, `now_go`, `check_requested`, `check_verdict_shown` (con colore e confidenza), `check_card_shared`, `paywall_shown`, `checkout_started`, `purchase_completed` (prodotto), `pass_expired`, `error_shown` (tipo). Negli eventi non finiscono mai dati personali o il contenuto delle foto.

## 16. Livello di qualità ("fatto" = kickoff §7)
Test verdi, tipi e lint puliti, responsive da 360 px al desktop, accessibile da tastiera, con contrasto adeguato e con screen reader (obiettivo WCAG 2.2 AA), EN + IT, eventi di analytics collegati, stati di errore, caricamento e vuoto, documentazione aggiornata, anteprima funzionante controllata da Claude prima di passarla al fondatore. Lighthouse mobile ≥ 90 sulle pagine pubbliche.

## 17. Sito pubblico di Fase 1: elenco pagine
- `/` landing: apertura (problema → risposta in un tocco), i 3 servizi della home in primo piano, gli altri 3 come "in arrivo", come funziona (3 passi), anteprima prezzi, anteprima FAQ, invito a iscriversi alla lista d'attesa.
- `/pricing`, `/faq`, `/privacy`, `/terms`, `/cookies`, pagina di conferma della lista d'attesa.
- Nome del brand in un unico file di configurazione (kickoff); direzione visiva scelta tra 3 proposte (D10) prima di costruire la landing.

## 18. Piano di rilascio
1. **La Fase 1 va online appena pronta (D15)** sul dominio vero, con una lista d'attesa a doppio opt-in funzionante. Finché non c'è la società, il titolare del trattamento è il fondatore come persona fisica (testi legali rivisti da un avvocato prima di andare online).
2. **Fase 2 = beta chiusa (D14):** circa 50 persone invitate dalla lista d'attesa con codici invito monouso. L'uso è gratuito; paywall e Stripe Checkout funzionano in **modalità test** e sono chiaramente etichettati "beta — nessun addebito reale", così misuriamo quante persone comprerebbero.
3. **I pagamenti veri** partono quando esiste la società (D7) e il fondatore dà il via; poi il lancio pubblico (Fase 4).

## 19. Domande aperte
Nessuna bloccante. Le verifiche tecniche rimanenti sono elencate in `ARCHITECTURE.it.md` §12.

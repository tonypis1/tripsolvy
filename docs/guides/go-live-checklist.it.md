# Lista di controllo: mettere online TripSolvy su `tripsolvy.com`

Questa è la lista da seguire, in ordine, per passare da "il sito funziona su `tripsolvy.vercel.app`, senza annunci" a "il sito è pubblico su `https://tripsolvy.com`".
Non serve saper programmare: ogni passo dice **chi lo fa** (**Tu** oppure **Claude**) e quale guida seguire.

Tempo stimato: 2-3 ore di lavoro tuo, spalmate su qualche giorno (la revisione del legale e la diffusione del dominio sono i tempi di attesa).

> **Regola che vale per tutta la lista: ogni azione sul sito di produzione la fa Claude solo dopo il tuo "ok" esplicito, scritto in chat.**
> Claude non spende soldi, non cambia il DNS, non pubblica e non unisce modifiche (merge) senza il tuo ok. Le chiavi segrete non si scrivono mai in chat: si incollano solo nei campi di Vercel.

---

## Costi ricorrenti

| Servizio | Costo | Note |
| --- | --- | --- |
| Vercel Pro (rimandato, D36: per ora Hobby, gratis) | **20 dollari al mese** (IVA esclusa, secondo le pagine ufficiali controllate il 2026-12-06) | Include 20 dollari al mese di credito d'uso. Un solo posto che pubblica (il tuo). Guarda il prezzo finale sulla schermata di pagamento. |
| Neon (database, Francoforte) | gratis | Piano Free. |
| Upstash (anti-abuso) | gratis | Piano Free. |
| Resend (email) | gratis | Piano gratuito: controlla i limiti su <https://resend.com/pricing>. |
| PostHog (statistiche, UE) | gratis | Piano Free: 1.000.000 di eventi al mese, nessuna carta richiesta. |
| Hostinger (dominio e casella email) | già pagato da te | Il rinnovo del dominio lo vedi nel pannello Hostinger. |

Se in qualunque passo ti viene chiesta una carta di credito che non è quella di Vercel Pro (passo 2), fermati e scrivimi.

---

## Panoramica: l'ordine dei passi

| # | Cosa | Chi | Guida |
| --- | --- | --- | --- |
| 1 | Revisione del legale e suo ok | Tu (legale) → Claude | questa lista, passo 1 |
| 2 | Vercel Pro: **rimandato** (D36), si resta su Hobby | Tu, più avanti | questa lista, passo 2 |
| 3 | Dominio e DNS su Hostinger | Tu | `dns-hostinger.it.md` |
| 4 | Dominio email verificato su Resend + DMARC | Tu | `resend-setup.it.md` |
| 5 | PostHog (statistiche UE) e chiave su Vercel | Tu | questa lista, passo 5 |
| 6 | Contratti sul trattamento dei dati (DPA) e regione di Upstash | Tu | questa lista, passo 6 |
| 7 | `NEXT_PUBLIC_SITE_URL` e nuovo deploy | Tu (o Claude dopo il tuo ok) | `dns-hostinger.it.md`, Parte 6 |
| 8 | Prova finale in produzione | Claude | questa lista, passo 8 |
| 9 | Annuncio | Tu | questa lista, passo 9 |

**Ordine obbligatorio:** il dominio `tripsolvy.com` si collega (passo 3) e il sito di produzione si rifà (passo 7) **solo dopo** l'ok del legale (passo 1, fatto il 2026-12-06). Vercel Pro (passo 2) è rimandato per tua scelta (decisione D36): si va online sul piano gratuito Hobby, sapendo che i Termini di Vercel lo limitano all'uso personale o non commerciale (vedi il passo 2).

Mentre aspetti il legale puoi preparare, **senza collegare il dominio**: il passo 4 (Resend: dominio verificato ed email) e il passo 5 (PostHog: account, impostazioni, chiave su Vercel). Il passo 6 si può fare in qualsiasi momento. Il passo 3 e il passo 7 partono solo dopo il passo 1. Il passo 8 va dopo tutti gli altri.

---

## Passo 1 - Revisione del legale (Tu)

I testi legali sono **bozze scritte da noi**: finché un legale non li approva, ogni pagina mostra un'avvertenza "bozza" e **non si va online in pubblico**.

### 1.1 - Cosa mandare al legale

Il legale **non ha accesso a Vercel** e le anteprime di Vercel sono dietro il tuo login: non mandargli link di anteprima. Per far leggere i testi senza dargli accesso, scrivi a Claude **"prepara i testi per il legale"**: Claude ti consegna i sei testi legali (italiano e inglese) come file da allegare a una tua email (i file markdown nella cartella `content/legal`, oppure, se preferisci, in PDF). In alternativa, quando il sito sarà pubblico (dopo il passo 7), puoi mandargli gli indirizzi pubblici. Ma il passo 7 viene dopo l'ok del legale: per questo la strada normale è mandare i file.

I testi da fargli leggere sono questi (in italiano e in inglese):

- Informativa privacy (italiano e inglese)
- Termini d'uso (italiano e inglese)
- Informativa cookie (italiano e inglese)
- Il testo del consenso nel modulo della lista d'attesa (la frase sotto la casella e il link all'informativa): nel file `messages/it.json` la chiave `Waitlist.form.consent` e `Waitlist.form.consentPrivacy`; in inglese `messages/en.json`, stesse chiavi. Puoi chiedere a Claude di mandarti le due frasi già pronte da incollare in un messaggio.
- L'email di conferma che riceve chi si iscrive (oggetto e testo): chiedi a Claude di inviarti il testo in italiano e in inglese, oppure iscriviti tu con un indirizzo tuo e inoltra l'email al legale.
- Il testo del banner dei cookie: chiave `Consent` in `messages/it.json` e `messages/en.json`.

Il messaggio al legale lo mandi **tu**: Claude non scrive mai a terzi.

Spiega al legale che: il titolare è tu come persona fisica (decisione D34, per ora, in attesa di una società); il sito è informativo, **senza acquisti**; i prezzi sono quelli previsti per il futuro; non c'è un indirizzo postale nell'informativa (decisione D30).

### 1.2 - Cosa deve controllare il legale (le 15 domande)

Ti basta copiare questo elenco nel messaggio al legale.

1. Il titolare è una persona fisica (D34) e l'informativa non riporta un indirizzo postale (D30): serve indicare un indirizzo (o una PEC o un domicilio) nell'informativa, ai sensi dell'art. 13, par. 1, lett. a) GDPR?
2. Base giuridica della lista d'attesa: il consenso (art. 6, par. 1, lett. a) come scritto, oppure misure precontrattuali o legittimo interesse per la parte dell'email di conferma? "Inviti alla beta e novità sul lancio" è una sola finalità, o le novità sul lancio richiedono una spunta separata?
3. Conservazione "fino alla fine del reclutamento per la beta": va bene così o serve un termine massimo fisso? Il modulo parla anche di novità sul lancio, che potrebbero arrivare dopo la fine del reclutamento.
4. Conserviamo l'hash SHA-256 dell'email di chi si cancella: la base (legittimo interesse a rispettare la cancellazione) è inquadrata correttamente? Un hash senza "sale" è una pseudonimizzazione adeguata?
5. Trasferimenti: Vercel (trattamento dei registri tecnici negli Stati Uniti) e Resend (dati dell'account e registri delle email negli Stati Uniti). La formula "clausole contrattuali tipo + Data Privacy Framework" basta? Bisogna richiamare una valutazione d'impatto sui trasferimenti?
6. PostHog riceve l'indirizzo IP e può ricavare la posizione approssimativa: la copertura del consenso basta, oppure è meglio disattivare la raccolta dell'IP (lo faremo comunque, vedi il passo 5)? "Fino a 12 mesi" di conservazione è accettabile?
7. Il cookie `NEXT_LOCALE` (lingua, durata 1 anno) è "strettamente necessario" ai sensi dell'art. 122 del Codice privacy e delle linee guida cookie del Garante (2021)? Ora dura 1 anno, mentre il comportamento predefinito della libreria è un cookie di sessione.
8. Età minima: la specifica di prodotto non ne fissa una. La lista d'attesa deve indicarne una (per esempio 14 anni in Italia per il consenso dei minori ai servizi della società dell'informazione, art. 8 GDPR e art. 2-quinquies del Codice privacy)?
9. Termini d'uso: la clausola sulla responsabilità e la formula "legge italiana + foro del consumatore" sono adeguate per un sito pre-lancio senza acquisti? Serve un'indicazione del titolare del sito (art. 7 D.Lgs. 70/2003) per una persona fisica senza partita IVA?
10. Servono una dichiarazione sul DPO (non nominato) e una sul carattere facoltativo del conferimento dei dati (già inclusa)?
11. Trasferimenti, di nuovo: "aziende statunitensi che tengono i dati in regioni UE ma possono accedervi da fuori UE" è la formula corretta? "Clausole contrattuali tipo + DPF" bastano per Neon/Databricks, Upstash e PostHog?
12. `NEXT_LOCALE` dura 1 anno; la libreria usa di default un cookie di sessione, presentato nella sua documentazione come l'opzione prudente per il GDPR. Un cookie di preferenza linguistica di 1 anno è ancora "strettamente necessario"?
13. Dopo una revoca del consenso, PostHog tiene la chiave `__ph_opt_in_out_<chiave>` (registra la scelta) e dati di sessione legati alla scheda del browser fino alla chiusura della scheda. È accettabile?
14. Il link alla privacy nel modulo di iscrizione ora porta all'informativa completa, ma la versione del testo di consenso salvata nel database (`CONSENT_TEXT_VERSION`) è ancora `2026-12-04`. Va aggiornata (cioè: il testo di consenso è cambiato in modo rilevante e serve una nuova versione)?
15. Contratti sul trattamento (DPA): per Neon (contratto con Databricks) e Upstash non è chiaro dalle pagine pubbliche se il DPA si accetta in automatico con i termini di servizio o se va richiesto/firmato; per PostHog il DPA si firma dentro l'app (vedi passo 6) indicando una "ragione sociale": nel nostro caso, come persona fisica, che cosa si scrive? Basta l'accettazione automatica dove prevista?

### 1.3 - Dopo l'ok del legale

1. Il legale ti scrive le sue correzioni (o dice che va bene così).
2. **Mandale a Claude** in chat, oppure scrivi "il legale ha approvato senza modifiche". Non modifichi tu nessun file.
3. **Claude** applica le correzioni ai testi, aggiorna la data "ultimo aggiornamento" e, **solo dopo il tuo "ok, approvato"**, cambia nel codice `reviewedByLawyer` da `false` a `true` (file `src/config/legal.ts`). Così l'avvertenza "bozza" sparisce da tutte le pagine legali.
4. Se il legale chiede di cambiare il testo del consenso, Claude aggiorna anche la versione `CONSENT_TEXT_VERSION`, così nel database si capisce a quale testo ha acconsentito chi si è iscritto.
5. Claude apre una Pull Request. **Tu la approvi** (decisione D8): da lì, la modifica va in produzione.

Cosa dovresti vedere (dopo il merge): le pagine `/it/privacy`, `/it/terms` e `/it/cookies` **senza** l'avvertenza "bozza".

---

## Passo 2 - Passare a Vercel Pro (Tu)

**Rimandato (decisione D36, 2026-12-07).** Hai scelto di andare online sul piano gratuito Hobby e di passare a Pro più avanti.

**Il rischio che hai accettato:** i Termini di Vercel dicono che Hobby si usa solo per scopi "personali o non commerciali". Un sito che presenta un prodotto a pagamento e raccoglie una lista d'attesa potrebbe essere considerato commerciale: in quel caso Vercel può mettere in pausa il progetto e il sito va offline finché non si sistema.

**Quando passare a Pro**, qualunque cosa arrivi prima:

- al **primo cliente pagante**;
- **subito**, se Vercel ti scrive (email o avviso nella dashboard) sull'uso del piano Hobby, sui limiti o su una pausa. In quel caso scrivimi anche qui.

**Come si fa, quando sarà il momento:**

1. Segui la sezione "Cose da sapere sul piano" in `vercel-setup.it.md` e poi: dashboard Vercel → **Settings** → **Billing** → sotto **Plan** clicca **Upgrade**.
2. Controlla il **prezzo mostrato nella schermata di pagamento** (circa 20 dollari al mese, IVA esclusa). Se è diverso, fermati e scrivimi.
3. Inserisci la carta **solo nella pagina di Vercel** e clicca **Confirm and Upgrade**.

Cosa dovresti vedere: in alto, accanto al tuo nome, "Pro" al posto di "Hobby".

---

## Passo 3 - Dominio e DNS (Tu)

**Non iniziare** finché non hai l'ok del legale (passo 1, fatto). Vercel Pro non serve per questo passo (decisione D36): da qui in poi il sito diventa pubblico su `tripsolvy.com`.

Segui `dns-hostinger.it.md`, dalla Parte 1 alla Parte 5. Ricorda: su Hostinger si aggiunge e non si cancella; **i record `MX` della posta non si toccano mai**.

Cosa dovresti vedere: `https://tripsolvy.com` che mostra il sito, e `https://www.tripsolvy.com` che porta lì.

---

## Passo 4 - Email: dominio verificato e DMARC (Tu)

Segui `resend-setup.it.md`.

Cosa dovresti vedere: su Resend, `tripsolvy.com` con stato **Verified**; su Hostinger, un record `TXT` `_dmarc`.

---

## Passo 5 - PostHog (statistiche, solo UE) (Tu)

PostHog misura quante persone usano il sito, **solo dopo il consenso** del visitatore. Senza la chiave, le statistiche restano spente e il sito funziona lo stesso.

### 5.1 - Creare l'account e il progetto (regione UE)

1. Apri PostHog e crea un account scegliendo la **cloud europea** ("EU Cloud", server a Francoforte). Se la pagina ti chiede di scegliere la regione, scegli **EU**. Se non ti viene chiesto, controlla l'indirizzo nella barra del browser: deve essere quello europeo (inizia con `eu.`). Se vedi un indirizzo americano (`us.`), fermati e scrivimi.
2. Scegli il piano gratuito (**Free**): non serve la carta.
3. Crea un progetto chiamato `tripsolvy`.
4. Salta le proposte di installazione: ci pensiamo noi.

Cosa dovresti vedere: la dashboard di PostHog con l'indirizzo europeo.

### 5.2 - Impostazioni di privacy (importante)

1. In PostHog vai su **Settings** → **Project** (impostazioni del progetto), trova **IP data capture configuration** e attiva **Discard client IP data**. Significa che gli indirizzi IP dei visitatori **non vengono salvati** con gli eventi.
2. **Conservazione dei dati:** sul piano gratuito gli eventi si conservano **1 anno** e **non si può cambiare** ("Customizable data retention is not available on the Free plan"): quindi il limite di 12 mesi dell'informativa è già rispettato, non devi fare niente.

Cosa dovresti vedere: "Discard client IP data" attivo.

### 5.3 - Il contratto sul trattamento dei dati (DPA) di PostHog

Vedi il passo 6: per PostHog il DPA si firma dentro l'app.

### 5.4 - Mettere la chiave su Vercel (solo Production)

1. In PostHog copia la **Project token** (chiave del progetto) dalla pagina **Project**. È la chiave pubblica del progetto: non è un segreto bancario, ma incollala comunque solo nel campo di Vercel e non in chat. (Inizia di solito con `phc_`.)
2. In Vercel: progetto `tripsolvy` → **Settings** → **Environment Variables** → **Add**.
3. **Key:** `NEXT_PUBLIC_POSTHOG_KEY`
4. **Value:** incolla la chiave.
5. **Environments:** solo **Production** (non Preview, non Development): così le prove sulle anteprime non sporcano le statistiche.
6. Salva. L'indirizzo del server PostHog (`NEXT_PUBLIC_POSTHOG_HOST`) **non va impostato**: il valore predefinito è già quello europeo (`https://eu.i.posthog.com`).
7. La variabile vale dal prossimo deploy: lo facciamo al passo 7.

Cosa dovresti vedere: `NEXT_PUBLIC_POSTHOG_KEY` nell'elenco, con scritto **Production**.

---

## Passo 6 - Contratti sul trattamento dei dati (DPA) e regione di Upstash (Tu)

Un DPA è il contratto con cui ogni servizio si impegna a trattare i dati come ti chiede il GDPR. Per quasi tutti si attiva da solo quando accetti i loro termini; per PostHog va richiesto.
Controllato il 2026-12-06 sulle pagine ufficiali:

| Servizio | Cosa fare | Dove |
| --- | --- | --- |
| Vercel | Niente: il DPA diventa vincolante quando accetti i termini di Vercel (non c'è una firma separata). | <https://vercel.com/legal/dpa> |
| Resend | Niente: si accetta con i termini di servizio. Resend scrive che la copia eseguita si vede nel pannello Resend. | <https://resend.com/legal/dpa> |
| Hostinger | Niente: il DPA è allegato ai termini di servizio. | <https://www.hostinger.com/legal/dpa> |
| PostHog | **Da fare tu, in 5 minuti:** vai su <https://app.posthog.com/legal> (ti porta alla tua regione), clicca **+ New**, scegli **Data Processing Agreement (DPA)**, inserisci i dati richiesti (vedi sotto) e clicca **Send for signature**. Ti arriva un'email con PandaDoc: firma lì (PostHog ha già firmato). Alla fine ricevi il documento firmato: salvalo. È disponibile anche sul piano gratuito. | <https://posthog.com/docs/privacy> (testo di anteprima: <https://posthog.com/dpa>) |
| Neon | La pagina pubblica non dice se serva un'azione. **Non fare niente: è la domanda 15 della lista, la mandi tu al legale.** | <https://neon.com/dpa> |
| Upstash | Il testo del DPA è pubblico (è un file PDF), ma non ho potuto leggerne il contenuto per capire se si accetta in automatico. **Non fare niente: è la domanda 15 della lista, la mandi tu al legale.** | <https://upstash.com/trust/dpa.pdf> |

Per il modulo di PostHog: PostHog chiede la "ragione sociale". Finché non esiste la società, scrivi il tuo nome e cognome come persona fisica (lo stesso dell'informativa privacy) e indica come contatto `infots@tripsolvy.com`. Se il modulo non lo accetta, fermati e scrivimi.

### Verificare che il database di Upstash sia in Europa

1. In Vercel: progetto `tripsolvy` → scheda **Storage** → apri il database Upstash (`tripsolvy-ratelimit`) e, dalla sua pagina, apri la console di Upstash (pulsante tipo **Open in Upstash**).
2. Nei dettagli del database cerca la **regione** (**Region**).
3. Vanno bene **Frankfurt (eu-central-1)** o **Ireland (eu-west-1)**. Se vedi **London (eu-west-2)**, un'altra regione o un nome che non riconosci, **scrivimi**, senza cambiare niente.

Non sono riuscito a verificare sulla documentazione il punto esatto in cui la console mostra la regione: se non lo trovi, mandami uno screenshot della pagina del database.

Cosa dovresti vedere: una regione europea (Frankfurt o Ireland).

---

## Passo 7 - Indirizzo del sito e nuovo deploy (Tu, oppure Claude dopo il tuo ok)

Quando il dominio funziona (passo 3, quindi dopo i passi 1 e 2), il sito deve sapere il suo indirizzo: segui `dns-hostinger.it.md`, **Parte 6** (cambia `NEXT_PUBLIC_SITE_URL` in Production in `https://tripsolvy.com` e fai **Redeploy** della produzione). Questo deploy porta con sé anche `NEXT_PUBLIC_POSTHOG_KEY` (passo 5).

Poi controlla **tu** le variabili di produzione. In Vercel → **Settings** → **Environment Variables**, devono esserci tutte, con questi nomi (i valori non si guardano e non si mandano a nessuno):

| Variabile | Ambienti | Note |
| --- | --- | --- |
| `NEXT_PUBLIC_SITE_URL` | Production: `https://tripsolvy.com`; Preview: `https://tripsolvy.vercel.app` | Passo 7 |
| `DATABASE_URL` (e `DATABASE_URL_UNPOOLED`) | Production + Preview | Da Neon (integrazione Vercel) |
| `KV_REST_API_URL` e `KV_REST_API_TOKEN` (oppure `UPSTASH_REDIS_REST_URL` e `UPSTASH_REDIS_REST_TOKEN`) | Production + Preview | Da Upstash (Marketplace) |
| `RESEND_API_KEY` | Production + Preview | Secret |
| `CRON_SECRET` | Production + Preview | Secret |
| `IP_HASH_SECRET` | Production + Preview | Secret |
| `WAITLIST_EMAIL_ALLOWLIST` | solo Preview | Indirizzi di prova |
| `NEXT_PUBLIC_POSTHOG_KEY` | solo Production | Passo 5. Senza, le statistiche restano spente |
| `ENABLE_EXPERIMENTAL_COREPACK` | tutti | Vale `1` |

Se una manca, la costruzione della produzione si ferma con un errore che dice quale (le cinque obbligatorie sono database, `RESEND_API_KEY`, `IP_HASH_SECRET`, `CRON_SECRET` e Redis).

---

## Passo 8 - Prova finale in produzione (Claude, con il tuo ok)

Quando i passi 1-7 sono fatti, scrivi a Claude: **"ok per la prova finale"**. Claude la esegue su `https://tripsolvy.com` e ti riporta il risultato.

Ogni prova è un'azione sul sito vero, quindi serve il tuo ok. Per la prova di iscrizione ti servirà **un indirizzo email vero, tuo**, dove puoi aprire la posta in arrivo: dimmi quale usare.

La prova controlla:

1. **Indirizzi.** `https://tripsolvy.com` si apre con il lucchetto; `https://www.tripsolvy.com` porta a `https://tripsolvy.com`; `/api/health` risponde `{"status":"ok","commit":"…"}` e il `commit` coincide con l'ultima modifica unita (i primi 7 caratteri).
2. **Lingue.** `/en` e `/it`: testi, link del piè di pagina (privacy, termini, cookie) e pagine legali **senza** l'avvertenza "bozza".
3. **Lista d'attesa, dall'inizio alla fine, con un indirizzo vero.** Iscrizione con consenso in italiano; arriva l'email da `infots@tripsolvy.com` **nella posta in arrivo** (non nello spam) e le intestazioni dicono che SPF, DKIM e DMARC passano; il link di conferma funziona; riaprirlo dice "già confermato"; poi la cancellazione dal link nell'email e la verifica che il link di conferma non sia più valido. Ripetuta in inglese.
4. **Consenso cookie.** Al primo accesso compare il banner; "Rifiuta" e "Accetta" hanno lo stesso peso; con "Rifiuta" non parte nessuna richiesta verso PostHog; con "Accetta" parte, verso il server europeo, e gli eventi compaiono in PostHog; il ritiro del consenso funziona dal link "Impostazioni cookie" del piè di pagina. Il link di conferma (`?token=`) non compare mai nelle statistiche.
5. **Prestazioni e accessibilità.** Lighthouse su mobile sull'indirizzo di produzione (home `/en` e `/it`, prezzi, FAQ): tutti i punteggi almeno **90**.
6. **Pulizia notturna.** `/api/cron/waitlist-purge` senza la chiave risponde **401** (non autorizzato): vuol dire che è protetta.
7. **Pagine di servizio.** `robots.txt`, `sitemap.xml` e l'immagine di anteprima rispondono; le pagine hanno l'indirizzo canonico `https://tripsolvy.com/...`.

Il risultato lo trovi in un messaggio di Claude con "superato / non superato" per ogni punto. Se qualcosa non passa, **non si annuncia nulla**: lo sistemiamo e si ripete solo quel punto.

Cosa dovresti vedere: tutti i punti "superato".

---

## Passo 9 - Annuncio (Tu)

Solo quando il passo 8 è tutto superato:

- [ ] Hai l'ok scritto del legale (passo 1) e `reviewedByLawyer` è `true`.
- [ ] Vercel: piano Hobby per scelta (D36); passa a Pro al primo cliente pagante o al primo avviso di Vercel (passo 2).
- [ ] Puoi condividere `https://tripsolvy.com` (link da social, amici, contatti).
- [ ] Per i primi giorni guarda la posta di `infots@tripsolvy.com`: i rapporti DMARC (file `.xml`) e le risposte dei visitatori arrivano lì.
- [ ] Se noti un'iscrizione sospetta o un errore, scrivi subito a Claude.

Dopo l'annuncio: check-in di fine Fase 1 (cosa è stato fatto, link, costi, iscritti alla lista d'attesa, prossimi passi: Fase 2, domande aperte).

---

## Se qualcosa va storto

**Il sito non si apre su `tripsolvy.com`**
Torna a `dns-hostinger.it.md`, sezione "Se qualcosa va storto". Il sito su `tripsolvy.vercel.app` continua a funzionare.

**La costruzione della produzione fallisce dopo un cambio di variabili**
Apri **Deployments**, il deploy fallito, e leggi la riga rossa: di solito dice quale variabile manca. Il sito online resta quello di prima finché il nuovo non è pronto.

**Le email non arrivano o finiscono nello spam**
Torna a `resend-setup.it.md`, e controlla che Resend mostri **Verified**.

**Qualcosa nella prova finale non passa**
Non annunciare. Scrivi a Claude: lo sistemiamo e rifacciamo solo quel punto.

---

## Riepilogo da spuntare

- [ ] 1 - Legale: revisione fatta, correzioni applicate, `reviewedByLawyer` = `true`
- [ ] 2 - Vercel Pro: rimandato (D36), da attivare al primo cliente pagante o al primo avviso di Vercel
- [ ] 3 - `tripsolvy.com` e `www` collegati; HTTPS attivo
- [ ] 4 - Resend **Verified** + record `_dmarc`
- [ ] 5 - PostHog UE creato, IP scartato, `NEXT_PUBLIC_POSTHOG_KEY` (solo Production) su Vercel
- [ ] 6 - DPA PostHog firmato; regione di Upstash europea; Neon e Upstash segnalati al legale
- [ ] 7 - `NEXT_PUBLIC_SITE_URL` (Production) = `https://tripsolvy.com` e redeploy; variabili controllate
- [ ] 8 - Prova finale: tutti i punti "superato"
- [ ] 9 - Annuncio

## Fonti ufficiali usate per scrivere questa lista

- Piano Pro (20 dollari al mese, IVA esclusa, credito incluso): <https://vercel.com/docs/plans/pro-plan> e <https://vercel.com/pricing>
- Passare da Hobby a Pro: <https://vercel.com/docs/plans/hobby>
- Termini di Vercel (Hobby: uso personale e non commerciale): <https://vercel.com/legal/terms>
- DPA di Vercel: <https://vercel.com/legal/dpa>
- DPA e regioni di Resend: <https://resend.com/legal/dpa>, <https://resend.com/docs/dashboard/domains/regions>
- DPA di Hostinger: <https://www.hostinger.com/legal/dpa>
- DPA di PostHog (percorso `app.posthog.com/legal`): <https://posthog.com/docs/privacy>
- PostHog: scartare l'IP del cliente (**Settings** → **Project**, **IP data capture configuration**): <https://posthog.com/docs/privacy/data-storage>
- PostHog: conservazione dei dati (piano gratuito: 1 anno, non modificabile): <https://posthog.com/docs/data/events-retention.md>
- PostHog: prezzi e piano gratuito (1.000.000 di eventi, nessuna carta): <https://posthog.com/pricing>
- PostHog: cloud europea a Francoforte: <https://posthog.com/docs/privacy/gdpr-compliance>
- PostHog: chiave del progetto e indirizzo europeo `https://eu.i.posthog.com`: <https://posthog.com/docs/getting-started/install>
- Regioni di Upstash (Frankfurt `eu-central-1`, Ireland `eu-west-1`, London `eu-west-2`): <https://upstash.com/docs/redis/features/globaldatabase>
- DPA di Upstash: <https://upstash.com/trust/dpa.pdf>
- DPA di Neon: <https://neon.com/dpa>

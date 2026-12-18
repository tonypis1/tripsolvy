# Guida: aprire la beta chiusa agli invitati

Questa guida segue l'ordine del piano (Task 25). Per ogni passo c'è lo **stato al 18 dicembre 2026**, controllato sul repository e sul database di produzione (solo conteggi, nessuna email letta). I primi sei passi sono già fatti. Restano da fare: trovare le persone, mandare l'avviso a tutta la lista d'attesa, mandare gli inviti, controllare le prime 48 ore.

> **Regole che valgono per tutta la guida**
>
> - Gli inviti partono **solo dopo il tuo OK esplicito sulla lista esatta** delle persone. L'avviso alla lista d'attesa parte **solo dopo il tuo OK sul numero esatto** di persone. Claude non manda niente di sua iniziativa.
> - Si invita solo chi è **iscritto alla lista d'attesa e ha confermato** dal link nell'email. Gli altri indirizzi vengono saltati da soli.
> - Le chiavi sono segreti: **mai in chat, in un'email o in uno screenshot.**

---

## Passo 1 - OK del legale ✅ fatto

Il legale ha approvato privacy, termini e cookie per la beta il 17/12/2026 (decisione D44). I testi sono online senza la scritta "bozza".

Il legale non ha avuto commenti sulle 16 domande del pacchetto di revisione (decisione D45). Quindi i testi restano come sono: nessuna età minima e nessun indirizzo postale (resta valida la D30).

Se cambi qualcosa di importante nei testi prima dell'apertura, serve una nuova revisione.

## Passo 2 - Data di fine della beta ✅ fatto

La beta finisce il **31 gennaio 2027** a mezzanotte, ora italiana (`BETA.endsAt` in `src/config/beta.ts`). Dopo quella data:

- i pass di prova scadono;
- le prove anonime mai collegate a un account vengono cancellate entro 7 giorni.

## Passo 3 - Chiavi di produzione ✅ fatto (Sentry facoltativo)

Le sei chiavi che l'app richiede in produzione sono su Vercel (guida [`beta-production-setup.it.md`](beta-production-setup.it.md), Parti 1-5): Clerk, Anthropic, Stripe di prova, `COOKIE_SECRET`. L'elenco completo è `APP_PRODUCTION_REQUIRED` in `src/env/schema.ts`: se ne manca una, la produzione non si pubblica.

Google non serve più: i luoghi di Now vengono da OpenStreetMap (decisioni D41, D42).

**Ancora aperto:** `SENTRY_DSN` per Production, cioè la segnalazione degli errori. Non blocca l'apertura: senza Sentry l'app funziona, ma gli errori si vedono solo nei log di Vercel. È seguito in una sessione a parte.

## Passo 4 - Migrazioni del database ✅ fatto

Tutte le 9 modifiche al database (`drizzle/0000` … `0008`) sono applicate sul ramo di produzione di Neon.

La `0008` (19/12/2026, con il tuo OK, prima su un ramo di prova e poi in produzione) aggiunge solo la tabella `waitlist_notices`, dove lo script segna a chi ha già mandato l'avviso. Non ha toccato i dati che c'erano.

## Passo 5 - App accesa in produzione ✅ fatto

`BETA_APP_ENABLED=true` è su Production e il sito è stato ripubblicato. Chi non ha un invito vede "la beta è chiusa".

## Passo 6 - Prova con il tuo invito ✅ fatto in parte

Nel database di produzione c'è un invito già usato, con un account e una richiesta. Quindi l'invito, il login e l'app funzionano.

**Non ancora provata in produzione: l'email di invito.** Finora i link si creavano a mano e comparivano solo nel terminale. Per questo il primo invito vero è di prova (Passo 8f).

## Passo 7 - Scegliere le circa 50 persone ⏳ da fare

**Oggi la lista d'attesa ha solo 2 iscritti confermati.** L'invio funziona solo per chi è iscritto e ha confermato, quindi prima servono le persone.

1. Chiedi alle persone che vuoi nella beta di iscriversi su <https://tripsolvy.com/it> (o `/en`) e di **cliccare il link di conferma** che arriva per email.
   - La lingua scelta all'iscrizione è la lingua dell'email di invito.
2. Quando sono abbastanza, preparami la lista degli indirizzi email (anche in un file di testo, uno per riga).
3. Per variare il gruppo, puoi chiedermi quanti iscritti ci sono per città del prossimo viaggio e per tipo di gruppo (da soli, in coppia, famiglia, amici). Ti mostro solo i conteggi.

## Passo 8 - Prima l'avviso, poi gli inviti ⏳ da fare

Tutto nello stesso giorno, in quest'ordine: file con le chiavi (8a), avviso a tutta la lista d'attesa (8b), prova a vuoto degli inviti (8c), inviti (8d).

### 8a. Un file con le chiavi, solo sul tuo computer (una volta)

Gli script girano sul tuo computer, ma deve scrivere nel database di produzione e mandare email vere. Servono quattro valori, in un file che **resta solo sul tuo computer** e che git ignora.

1. Apri **Blocco note**.
2. Scrivi queste quattro righe:

   ```
   DATABASE_URL=
   RESEND_API_KEY=
   EMAIL_TRANSPORT=resend
   NEXT_PUBLIC_SITE_URL=https://tripsolvy.com
   ```

3. Dopo `DATABASE_URL=` incolla l'indirizzo del database di produzione:
   - <https://console.neon.tech> → progetto **tripsolvy** → **Connect**;
   - in alto scegli il ramo di **produzione** (lo stesso che usa Vercel per Production);
   - copia la stringa che inizia con `postgresql://`.
4. Dopo `RESEND_API_KEY=` incolla una chiave Resend nuova:
   - <https://resend.com/api-keys> → **Create API key**;
   - nome `inviti-beta`, permesso **Sending access**, dominio `tripsolvy.com`;
   - copiala subito: Resend la mostra una volta sola.
5. **File** → **Salva con nome**:
   - cartella `C:\dev\tripsolvy`;
   - **Tipo file: Tutti i file** (altrimenti diventa `.txt`);
   - nome `.env.invites.local`.
6. Scrivimi "file pronto". Io non lo apro: gli script lo leggono da soli e mostra **solo il nome del server** del database, per controllare che sia quello giusto.

### 8b. L'avviso a tutta la lista d'attesa (prima degli inviti)

Hai deciso di scrivere a **tutti gli iscritti confermati**, invitati o no (decisione D45). È una email breve, nella lingua di ciascuno, senza pubblicità e senza tracciamento. Dice:

- che apre la beta chiusa, solo su invito;
- che non tutti ricevono un invito in questo primo giro, e chi non lo riceve resta in lista d'attesa;
- che il 17 dicembre 2026 abbiamo aggiornato informativa privacy, termini e cookie policy, con i link alle tre pagine;
- come uscire dalla lista d'attesa (rispondendo all'email).

L'avviso va anche a chi si è iscritto dopo il 17 dicembre: lo script prende tutti i confermati del momento.

**Prima prova fatta il 19/12/2026:** con il tuo OK, l'avviso è partito ai 3 indirizzi confermati di quel momento, tutti tuoi, per provare Resend in produzione. Questi 3 non lo riceveranno più. Il giorno degli inviti lo stesso comando lo manda solo ai nuovi iscritti.

**1. Prova a vuoto.** Lancio:

```powershell
pnpm admin:send-notice --dry-run
```

Non scrive niente nel database e non manda email. Stampa il database, il sito dei link (deve essere `https://tripsolvy.com`), **quante persone** riceveranno l'avviso con la lingua di ciascuna, e quante l'hanno già ricevuto.

**2. Il tuo OK.** Ti incollo il risultato. Tu mi rispondi con l'OK esplicito sul numero, per esempio: "OK, manda l'avviso a queste 52 persone".

**3. L'invio.** Solo dopo il tuo OK:

```powershell
pnpm admin:send-notice --confirm 52
```

- Senza `--confirm`, o con un numero diverso dalla prova, lo script **si ferma e non manda niente**.
- Ognuno riceve l'avviso **una volta sola**: se lo script viene rilanciato, chi l'ha già ricevuto viene saltato.
- Se una email non parte, lo script si ferma subito e dice chi l'ha ricevuta e chi no. Rifacciamo la prova a vuoto e poi lo stesso comando: continua da dove si era fermato.

Poi, nello stesso giorno, gli inviti.

### 8c. La prova a vuoto degli inviti

Con la lista pronta, lancio:

```powershell
pnpm admin:send-invites --emails persona1@esempio.it,persona2@esempio.it --dry-run
```

La prova a vuoto **non crea inviti e non manda email**. Stampa:

- il database e il sito dei link (deve essere `https://tripsolvy.com`);
- **chi riceverà l'invito**, con la lingua (`it` o `en`);
- chi viene **saltato perché ha già un invito**;
- chi viene **saltato perché non è iscritto o non ha confermato**.

Ti incollo il risultato. Tu controlli i nomi e mi rispondi con l'OK esplicito, per esempio: "OK, manda a queste 48 persone".

### 8d. L'invio degli inviti

Solo dopo il tuo OK lancio lo stesso comando con `--confirm` e il numero di persone che la prova ha elencato:

```powershell
pnpm admin:send-invites --emails persona1@esempio.it,persona2@esempio.it --confirm 48
```

- Se il numero non corrisponde alla lista, lo script **si ferma e non manda niente**. Senza `--confirm` fa lo stesso.
- Le email partono una alla volta, poco più di una al secondo: 50 inviti richiedono circa un minuto.
- Ogni persona riceve l'email nella sua lingua, con un link personale. Nel database resta solo un'impronta del codice, mai il codice.

### 8e. Se qualcosa va storto

- **Una email non parte** (per esempio Resend la rifiuta): lo script si ferma subito. Stampa a chi è partita, chi ha fallito e chi non è stato provato. L'invito di chi ha fallito viene annullato. Rifacciamo la prova a vuoto e poi lo stesso comando: continua da dove si era fermato.
- **Lo script viene rilanciato per errore:** nessuno riceve due email. Chi ha già un invito viene sempre saltato, anche se l'invito era stato creato a mano o revocato.
- **Una persona dice di non aver ricevuto niente:** prima la cartella spam. Poi controllo io in Resend se l'email è stata consegnata. Un secondo invito a quella persona lo creo solo con il tuo OK.
- **Vuoi togliere l'accesso a qualcuno:** `pnpm admin:invites revoke`, con il tuo OK. Se l'invito era già stato usato, quella persona perde l'accesso per sempre.

### 8f. Il primo invito è di prova

Prima del gruppo grande, mandiamo **un solo invito** a una persona di cui ti fidi, o a un tuo secondo indirizzo iscritto alla lista. Controlliamo insieme che:

- l'email arrivi (e non nello spam);
- il pulsante apra l'app;
- dopo la registrazione arrivi anche l'email di benvenuto.

Poi mandiamo agli altri.

### 8g. Dopo l'invio

Cancella il file `.env.invites.local` e, su Resend, la chiave `inviti-beta`. Se serviranno altri inviti, li ricreiamo.

Il piano gratuito di Resend ha un limite giornaliero (oggi 100 email al giorno, 3.000 al mese). Nello stesso giorno partono l'avviso (una email per ogni iscritto confermato), gli inviti e le email di conferma, benvenuto e ricevuta. Se il totale supera 100, mandiamo l'avviso e una parte degli inviti il primo giorno, il resto il giorno dopo.

## Passo 9 - Le prime 48 ore ⏳ da fare

Ogni giorno per i primi due giorni controllo e ti mando un riassunto:

- **Statistiche** (`pnpm admin:stats --since <giorno dell'invio>`): inviti usati, account, richieste Now e Check, crediti restituiti, pollici su e giù, acquisti di prova, spesa. Solo numeri, mai nomi o email.
- **Budget:** il tetto è 150 € al mese. Ricevi un'email automatica al 50%, all'80%, al 100% e al 120%. Al 100% le richieste gratuite si fermano, al 120% tutte. Se arriva un avviso, scrivimi: alzare il tetto è una tua decisione.
- **Errori:** i log di Vercel e, se attivo, Sentry.
- **Feedback:** le email che arrivano a `infots@tripsolvy.com` dal link "Invia feedback" nell'app.

---

## Riepilogo da spuntare

- [x] OK del legale (D44)
- [x] Fine beta: 31 gennaio 2027
- [x] Chiavi di produzione su Vercel (Sentry facoltativo, ancora da attivare)
- [x] Migrazioni 0000-0008 in produzione
- [x] App accesa in produzione
- [x] Prova con il tuo invito (manca la prova dell'email di invito)
- [ ] Circa 50 persone iscritte e confermate in lista d'attesa
- [ ] File `.env.invites.local` pronto
- [ ] Avviso alla lista d'attesa: prova a vuoto, il tuo OK sul numero, invio
- [ ] Prova a vuoto, il tuo OK sulla lista, primo invio di prova a una persona
- [ ] Invio a tutti
- [ ] File e chiave Resend cancellati
- [ ] Controllo delle prime 48 ore

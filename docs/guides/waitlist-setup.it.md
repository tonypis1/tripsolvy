# Guida: attivare la lista d'attesa (Neon, Upstash, Resend, chiavi segrete)

Questa guida ti accompagna passo passo nel collegare i servizi che servono alla lista d'attesa (blocco C, PR #4).
Non serve saper programmare: segui i numeri e controlla che quello che vedi corrisponda a quello che è scritto.

Tempo stimato: 45-60 minuti, più l'attesa per la verifica del dominio email (di solito 15 minuti, a volte fino a 72 ore).

**Cosa otterrai**

- Un database in Europa (Neon, Francoforte) dove vengono salvate le iscrizioni.
- Il servizio anti-abuso (Upstash Redis) che limita i tentativi ripetuti.
- L'invio delle email di conferma da `infots@tripsolvy.com` (Resend: le email partono dalla regione europea di Irlanda, ma Resend conserva i dati dell'account e i registri delle email negli Stati Uniti).
- Le chiavi segrete per la pulizia notturna e per cifrare gli indirizzi IP.
- Un'anteprima funzionante, su cui provare iscrizione, conferma e cancellazione prima di pubblicare.

**Cosa ti serve**

- L'accesso a Vercel (progetto `tripsolvy`), a GitHub e al pannello Hostinger del dominio `tripsolvy.com`.
- Un indirizzo email per creare gli account Neon, Upstash e Resend (puoi usare "Continue with GitHub" dove c'è).
- Il computer con il progetto (cartella `C:\dev\tripsolvy`), solo per la Parte 6.

> **Importante: le chiavi segrete non vanno mai scritte in chat, in un file del progetto o in un'email.**
> Le incolli solo nei campi di Vercel (e, nella Parte 6, nella finestra di PowerShell sul tuo computer).
> Se per sbaglio ne incolli una in chat, dimmelo: la rigeneriamo.

> **Costi:** tutti i servizi qui sotto hanno un piano gratuito che basta per la lista d'attesa.
> Se in un passaggio ti viene chiesta una carta di credito o un piano a pagamento, fermati e scrivimi.
> Prima di confermare, controlla i limiti del piano gratuito sulla pagina prezzi di ciascun servizio (cambiano nel tempo).

---

## Parte 1 - Database: Neon (Europa, Francoforte)

Neon salva le iscrizioni. Lo creiamo prima su Neon, così possiamo scegliere la regione europea, e poi lo colleghiamo a Vercel.

1. Apri <https://console.neon.tech> e crea un account (va bene **Continue with GitHub**). Scegli il piano **Free**.
2. Crea un progetto (**New Project**):
   - **Project name:** `tripsolvy`
   - **Region:** scegli **AWS Europe Central 1 (Frankfurt)** (`aws-eu-central-1`). È importante: i dati restano in Europa e vicini ai server di Vercel (`fra1`).
   - Lascia il resto com'è e conferma.
3. Nel progetto Neon apri **Integrations**, trova **Vercel** e premi **Add**, poi **Install from Vercel Marketplace**.
4. Nella finestra di Vercel scegli **Link Existing Neon Account**.
5. Nella finestra "Integrate Neon":
   - **Vercel project:** `tripsolvy`
   - **Neon project:** `tripsolvy`, con il branch, il database e il ruolo proposti (quelli principali).
   - Attiva **Automatically delete obsolete Neon branches** (consigliato: cancella da solo i database di prova delle anteprime vecchie).
   - "Create a branch for your development environment": puoi lasciarlo spento.
6. Conferma.

Cosa dovresti vedere: in Vercel, **Settings → Environment Variables**, le variabili `DATABASE_URL` e `DATABASE_URL_UNPOOLED`.

Cose da sapere:

- Per ogni anteprima (Pull Request) Neon crea da solo un **database di prova** separato (`preview/<nome-del-ramo>`), copiato dal database principale. Così le prove non toccano i dati veri.
- Il piano gratuito ha un massimo di **10 branch** per progetto: per questo conviene la cancellazione automatica dei branch vecchi.

---

## Parte 2 - Anti-abuso: Upstash Redis (Europa)

Upstash conta i tentativi di iscrizione e blocca chi ci prova troppe volte (20 tentativi ogni 10 minuti per rete, 5 per indirizzo email).

1. In Vercel apri il progetto `tripsolvy` → scheda **Storage** (oppure <https://vercel.com/marketplace/upstash>).
2. Scegli **Upstash** → **Redis** e poi **Create New Upstash Account** (oppure **Link Existing Upstash Account** se ne hai già uno).
3. Nelle impostazioni del database:
   - **Nome:** `tripsolvy-ratelimit`
   - **Regione:** scegli una regione europea, se possibile **Frankfurt (eu-central-1)**.
   - **Piano:** **Free**.
4. Collegalo al progetto `tripsolvy` per gli ambienti **Production** e **Preview**.
5. Conferma.

Cosa dovresti vedere: in **Settings → Environment Variables** due nuove variabili per l'indirizzo e la chiave di Redis.
Il codice accetta entrambi i nomi possibili: `KV_REST_API_URL` + `KV_REST_API_TOKEN` **oppure** `UPSTASH_REDIS_REST_URL` + `UPSTASH_REDIS_REST_TOKEN`.
Se vedi nomi diversi da questi due gruppi, scrivimi quali sono (solo i **nomi**, mai i valori).

---

## Parte 3 - Email: Resend (invio dall'Irlanda)

Resend invia le email di conferma. Prima si aggiunge il dominio (regione europea), poi si crea la chiave.

Una precisione sulla regione: scegliendo **eu-west-1 (Ireland)** le email vengono inviate da server in Irlanda. Resend però conserva i dati dell'account, i metadati e i registri (log) delle email **negli Stati Uniti**, qualunque regione tu scelga (fonte: <https://resend.com/docs/dashboard/domains/regions>). Per questo l'informativa privacy lo dice apertamente.

### 3a. Aggiungere il dominio con regione europea

1. Apri <https://resend.com> e crea un account. Scegli il piano gratuito.
2. Vai su **Domains → Add Domain**.
3. Scrivi `tripsolvy.com`.
4. **Region:** scegli **eu-west-1 (Ireland)**. Attenzione: la regione **non si può cambiare dopo**. Per cambiarla bisogna cancellare il dominio e rifarlo da capo.
5. Lascia il "Return-Path" proposto (`send.tripsolvy.com`) e conferma.

Cosa dovresti vedere: la scheda **Records** con alcuni record DNS da copiare (di tipo `TXT` e `MX`).

### 3b. Inserire i record DNS su Hostinger

Questi record dicono alle caselle di posta che le email partite da Resend sono davvero nostre.
**Non cambiano il sito e non toccano la casella `infots@tripsolvy.com`:** si aggiungono, non si sostituisce niente.

1. Apri il pannello Hostinger → **Domini** → `tripsolvy.com` → **DNS / Nameserver**.
2. Per ogni riga della scheda **Records** di Resend, aggiungi un record su Hostinger con **stesso tipo, stesso nome, stesso valore** (copia e incolla, senza modifiche).
   - Se Hostinger aggiunge da solo `.tripsolvy.com` al nome, scrivi solo la prima parte (per esempio `send` invece di `send.tripsolvy.com`).
   - Per i record `MX` usa la priorità indicata da Resend.
3. **Non cancellare e non modificare** i record che esistono già, in particolare gli `MX` di `tripsolvy.com` (sono quelli della tua casella Hostinger) e i record del sito.
4. Torna su Resend e premi **Verify**. Di solito servono circa 15 minuti, a volte fino a 72 ore.

Cosa dovresti vedere: il dominio `tripsolvy.com` su Resend con lo stato **Verified**.

> Il record DMARC (protezione extra contro chi finge di essere noi) e il controllo dettagliato dei record sono nella guida `resend-setup.it.md`, da seguire prima del lancio.

### 3c. Creare la chiave API

1. Su Resend vai su **API Keys → Create API Key**.
2. **Name:** `tripsolvy-vercel`
3. **Permission:** **Sending access** (solo invio).
4. **Domain:** `tripsolvy.com`.
5. Crea la chiave. **Resend la mostra una volta sola:** copiala e passa subito alla Parte 3d (non salvarla in un file).

### 3d. Mettere la chiave su Vercel

1. In Vercel: progetto `tripsolvy` → **Settings → Environment Variables → Add**.
2. **Key:** `RESEND_API_KEY`
3. **Value:** incolla la chiave.
4. **Environments:** **Production** e **Preview**.
5. Se ti viene chiesto il tipo, scegli **Secret** (dopo il salvataggio non si può più leggere, solo sostituire).
6. Salva.

---

## Parte 4 - Due chiavi segrete: `CRON_SECRET` e `IP_HASH_SECRET`

- `CRON_SECRET` autorizza la pulizia notturna delle iscrizioni non confermate.
- `IP_HASH_SECRET` serve a cifrare gli indirizzi IP e le email usati dall'anti-abuso (gli IP non vengono mai salvati in chiaro).

Sono due stringhe casuali lunghe, **diverse tra loro**. Le generi sul tuo computer:

1. Apri **PowerShell** (menu Start → scrivi "PowerShell").
2. Incolla questo comando e premi Invio:

   ```powershell
   $b = New-Object byte[] 32; [Security.Cryptography.RandomNumberGenerator]::Create().GetBytes($b); Set-Clipboard -Value (($b | ForEach-Object { $_.ToString("x2") }) -join "")
   ```

3. Il comando non mostra niente: mette direttamente negli appunti una stringa di 64 caratteri (lettere e numeri). **Non copiarla dal terminale**: se va a capo, la copia porta con sé un "a capo" invisibile e Vercel blocca il deploy (errore `INVALID_CRON_SECRET`).
4. In Vercel → **Settings → Environment Variables → Add**:
   - **Key:** `CRON_SECRET`, **Value:** incolla con Ctrl+V (deve essere una sola riga, senza spazi prima o dopo), **Environments:** Production e Preview, tipo **Secret**. Salva.
5. Ripeti i punti 2-4 per generare una **nuova** stringa e salvarla come `IP_HASH_SECRET` (Production e Preview, Secret).
6. Chiudi PowerShell: le stringhe non restano salvate da nessuna parte.

---

## Parte 5 - Indirizzi di prova per le anteprime: `WAITLIST_EMAIL_ALLOWLIST`

Le anteprime inviano email **solo** agli indirizzi in questa lista, così durante le prove nessun altro riceve email per sbaglio.

1. In Vercel → **Settings → Environment Variables → Add**.
2. **Key:** `WAITLIST_EMAIL_ALLOWLIST`
3. **Value:** i tuoi indirizzi di prova separati da virgola, per esempio `mario.rossi@gmail.com,infots@tripsolvy.com`.
4. **Environments:** solo **Preview**.
5. Tipo: va bene **Config** (non è un segreto). Salva.

---

## Parte 6 - Creare le tabelle nel database (una volta sola)

Il database Neon è vuoto: bisogna creare le tabelle della lista d'attesa. Lo facciamo una volta sul database principale; i database di prova delle anteprime vengono copiati da lì.
L'operazione **aggiunge** soltanto le tabelle: non cancella e non modifica niente.

Se preferisci, fai questa parte insieme a me: avvisami e ti guido in diretta.

1. Su <https://console.neon.tech>, nel progetto `tripsolvy`, premi **Connect**.
2. Scegli il branch principale (`main` o `production`) e **disattiva "Connection pooling"**. Copia la stringa di connessione (inizia con `postgresql://`).
3. Apri **PowerShell** e vai nella cartella del blocco C:

   ```powershell
   cd C:\dev\tripsolvy\.worktrees\p1-waitlist
   ```

4. Scrivi questo comando, incollando la stringa al posto di `INCOLLA-QUI` (dentro le virgolette), e premi Invio:

   ```powershell
   $env:DATABASE_URL="INCOLLA-QUI"; & "C:\Program Files\nodejs\node.exe" .\node_modules\drizzle-kit\bin.cjs migrate
   ```

   Il comando usa Node direttamente, quindi funziona anche se PowerShell non trova `pnpm`. Chi ha `pnpm` nel PATH può usare `pnpm db:migrate`, che fa la stessa cosa.

5. Alla fine dovresti vedere un messaggio che conferma che le migrazioni sono state applicate, senza errori in rosso.
6. Chiudi PowerShell (così la stringa sparisce dalla memoria).

> **Attenzione:** quel terminale ora contiene la password del database. **Non allegarlo e non copiarlo in chat.** Se c'è un errore, scrivimi solo il messaggio di errore, senza la riga con `DATABASE_URL`.

Cosa dovresti vedere: in Neon, **Tables**, le tabelle `waitlist` e `waitlist_suppressions`.

**Branch dell'anteprima.** L'anteprima non usa il branch principale ma una copia, `preview/feat/p1-waitlist`, che Neon crea al primo deploy dell'anteprima. Se quella copia è nata **prima** della migrazione, è senza tabelle e il modulo risponde "Qualcosa non ha funzionato da parte nostra". In questo caso: in Neon → **Branches** → `preview/feat/p1-waitlist` → menu **⋯ → Reset from parent** e conferma. La copia riparte dal branch principale con le tabelle. Contiene solo dati di prova, quindi non si perde niente di importante. Non serve rifare il deploy.

---

## Parte 7 - Prova sull'anteprima

Le variabili nuove valgono solo per i deploy **successivi**, quindi bisogna rifare l'anteprima.

1. In Vercel → **Deployments**, trova l'ultimo deploy del ramo `feat/p1-waitlist` (anteprima della PR #4).
2. Menu **⋯ → Redeploy** e conferma.
3. Quando è pronto, aprilo (serve il login Vercel) e vai su `/it`.
4. Nella sezione della lista d'attesa iscriviti con **un indirizzo della Parte 5**, spunta il consenso e invia.
5. Controlla la posta: deve arrivare l'email in italiano da `infots@tripsolvy.com`. Premi **Conferma**: deve comparire la pagina "ci sei".
6. Riapri lo stesso link: deve dire che sei già confermato.
7. Nell'email premi il link per cancellarti e poi il pulsante di conferma: deve comparire la pagina di cancellazione.
8. Riapri il link di conferma: deve dire che il link non è più valido.

Se qualcosa non va, scrivimi cosa vedi (senza incollare chiavi o link con `token=`).

---

## Parte 8 - Unire la PR

Quando la prova della Parte 7 funziona, scrivimi **"prova ok"**. Controllo io che le variabili di **Production** siano tutte presenti (solo i nomi) e poi unisco la PR #4.

Da quel momento:

- la lista d'attesa funziona su `tripsolvy.vercel.app`;
- ogni notte (tra le 3 e le 4) le iscrizioni non confermate da più di 7 giorni vengono cancellate.

Se unissimo la PR prima di aver finito, non si romperebbe niente: Vercel rifiuta la nuova versione e lascia online quella attuale.

---

## Riepilogo da spuntare

- [ ] Parte 1 - Neon creato in Francoforte e collegato a Vercel (`DATABASE_URL` presente)
- [ ] Parte 2 - Upstash Redis collegato (Production + Preview)
- [ ] Parte 3a/3b - Dominio `tripsolvy.com` su Resend in eu-west-1, stato **Verified**
- [ ] Parte 3c/3d - `RESEND_API_KEY` su Vercel (Production + Preview, Secret)
- [ ] Parte 4 - `CRON_SECRET` e `IP_HASH_SECRET` su Vercel (Production + Preview, Secret)
- [ ] Parte 5 - `WAITLIST_EMAIL_ALLOWLIST` su Vercel (solo Preview)
- [ ] Parte 6 - Tabelle create nel database principale
- [ ] Parte 7 - Prova completa sull'anteprima riuscita
- [ ] Parte 8 - Scritto "prova ok"

## Link utili

- Neon e Vercel: <https://neon.com/docs/guides/neon-managed-vercel-integration>
- Piani Neon: <https://neon.com/docs/introduction/plans>
- Upstash e Vercel: <https://upstash.com/docs/redis/howto/vercelintegration>
- Resend, domini e regioni: <https://resend.com/docs/dashboard/domains/introduction>
- Resend, chiavi API: <https://resend.com/docs/dashboard/api-keys/introduction>
- Vercel, variabili d'ambiente: <https://vercel.com/docs/environment-variables>

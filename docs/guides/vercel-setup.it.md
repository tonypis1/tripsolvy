# Guida: collegare TripSolvy a Vercel (Europa) e attivare le anteprime

Questa guida ti accompagna, passo passo, nel mettere online il sito su Vercel.
Non serve saper programmare: segui i numeri e controlla che quello che vedi corrisponda a quello che è scritto.

Tempo stimato: 20-30 minuti.

**Cosa otterrai**

- Il sito pubblicato su Vercel, con i server in Europa (Francoforte).
- Una "anteprima" automatica per ogni modifica (Pull Request) proposta su GitHub.
- La protezione di GitHub che blocca la pubblicazione per errore di password e chiavi segrete.

**Cosa ti serve**

- Un account GitHub (quello che possiede il repository `tonypis1/tripsolvy`).
- Un indirizzo email per creare l'account Vercel.

> Importante: non scrivere mai password, chiavi o codici segreti in questa guida o nel repository.
> In questa guida non c'è nessun segreto da inserire.

---

## Parte 1 - Creare l'account Vercel e scegliere il piano

1. Apri <https://vercel.com/signup>.
2. Scegli **Continue with GitHub** e autorizza l'accesso. (Così Vercel vede i tuoi repository.)
3. Se ti viene chiesto che tipo di account vuoi, scegli **Hobby**.
4. Controlla di essere sul piano **Hobby**: è gratuito. Per ora va bene così.

Cosa dovresti vedere: la tua dashboard di Vercel, con scritto "Hobby" in alto accanto al tuo nome.

Cose da sapere sul piano:

- **Ora usiamo Hobby (gratis).** Non devi inserire nessuna carta di credito.
- **Hobby è solo per uso personale e non commerciale.** I Termini di Vercel dicono che il piano Hobby si usa per scopi personali o non commerciali (link in fondo). Va bene per sviluppare e provare, **non per il sito pubblico e commerciale**.
- **Pro è rimandato** (decisione D36): per tua scelta il lancio pubblico avviene su Hobby, accettando il rischio che Vercel consideri il sito commerciale e lo metta in pausa. Passi a Pro al primo cliente pagante, oppure subito se Vercel ti manda un avviso sull'uso del piano (`go-live-checklist.it.md`, passo 2).
- **Quanto costa Pro:** secondo le pagine ufficiali di Vercel (controllate il 2026-12-06) il piano Pro costa **20 dollari al mese** per un posto che può pubblicare (il tuo), con **20 dollari al mese di credito d'uso inclusi**. I prezzi sono in dollari **IVA esclusa**: l'IVA si aggiunge in base all'indirizzo di fatturazione. Gli utenti che possono solo guardare (Viewer) sono gratis; ogni posto in più che pubblica costa altri 20 dollari al mese. Controlla sempre il prezzo sulla schermata di pagamento prima di confermare.
- **Come si passa a Pro (quando sarà il momento):** dashboard → **Settings** → **Billing** → sotto **Plan** il pulsante **Upgrade** → (aggiungi eventuali colleghi: non serve) → inserisci la carta → **Confirm and Upgrade**. La carta la inserisci tu, solo nella pagina di Vercel.
- Con Hobby i server funzionano in **una sola regione** (per noi Francoforte, `fra1`). Va benissimo. Passando a Pro la regione resta quella indicata nel file `vercel.json` (Francoforte).
- Il dominio `tripsolvy.com` si collega a Vercel con un'altra guida: `dns-hostinger.it.md`.

---

## Parte 2 - Importare il repository

1. Nella dashboard clicca **Add New...** e poi **Project**.
2. Cerca **tripsolvy** nell'elenco dei repository GitHub. Se non compare, clicca **Adjust GitHub App Permissions** e dai a Vercel l'accesso al repository `tonypis1/tripsolvy`.
3. Clicca **Import** accanto a `tripsolvy`.
4. Nella schermata di configurazione controlla:
   - **Framework Preset**: dovrebbe essere **Next.js**. Se vedi **Other** è normale (il ramo main è ancora quasi vuoto): seleziona **Next.js**.
   - **Root Directory**: lascia `./`.
   - **Build Command**, **Output Directory**, **Install Command**: lasciali come sono (non attivare "Override").
5. **NON cliccare ancora Deploy.** Prima aggiungiamo le variabili (Parte 3).

---

## Parte 3 - Variabili d'ambiente

Le "variabili d'ambiente" sono impostazioni che il sito legge quando viene costruito. Ne servono due.
Nella stessa schermata di importazione apri la sezione **Environment Variables** (oppure, più avanti: progetto > **Settings** > **Environment Variables**).

### 3.1 - Indirizzo del sito: `NEXT_PUBLIC_SITE_URL`

Il sito si rifiuta di costruirsi se questo indirizzo manca o non è valido. È una protezione voluta.

1. In **Key** (Name) scrivi: `NEXT_PUBLIC_SITE_URL`
2. In **Value** scrivi un indirizzo completo che inizia con `https://`, per esempio:
   l'indirizzo `…vercel.app` che Vercel ti mostra (es. `https://tripsolvy.vercel.app`).
   (È un indirizzo provvisorio. Quando avremo il dominio vero lo cambieremo.)
3. Negli ambienti (**Environments**) lascia selezionati **Production** e **Preview**.
4. Clicca **Add** / **Save**.

Perché lo stesso valore anche per Preview? La documentazione di Vercel non prevede di scrivere nel valore qualcosa come `$VERCEL_URL` per "copiare" l'indirizzo dell'anteprima. Inoltre `VERCEL_URL` non contiene `https://`, quindi il sito lo rifiuterebbe comunque. Per le anteprime usiamo quindi un indirizzo fisso valido: serve solo a far passare il controllo di costruzione. Conseguenza: nelle anteprime i link "assoluti" generati dal sito (per esempio quelli per i motori di ricerca) punteranno all'indirizzo di produzione e non all'anteprima. In questa fase non è un problema, perché il sito mostra solo la pagina "in arrivo". Più avanti il team tecnico adatterà il codice per usare l'indirizzo reale dell'anteprima.

### 3.2 - Versione di pnpm: `ENABLE_EXPERIMENTAL_COREPACK`

Il progetto usa pnpm 12 (indicato nel file `package.json`). Senza questa impostazione Vercel sceglierebbe da solo una versione più vecchia di pnpm (9 o 10, in base al file `pnpm-lock.yaml`) e la costruzione potrebbe fallire o comportarsi in modo diverso.

1. **Key**: `ENABLE_EXPERIMENTAL_COREPACK`
2. **Value**: `1`
3. Environments: lascia selezionati tutti (Production, Preview, Development).
4. Clicca **Add** / **Save**.

Nota: Vercel chiama "sperimentale" questa funzione (Corepack), ma è il metodo indicato nella sua documentazione per fissare la versione di pnpm.

### 3.3 - Variabili di sistema (attive di default)

Controlla in **Settings** > **Environment Variables** che la casella **Enable access to System Environment Variables** sia **selezionata**. Serve perché `/api/health` mostri il codice (commit) della versione online.

---

## Parte 4 - Versione di Node.js e regione dei server

### 4.1 - Node.js

Il progetto richiede Node.js 26 (indicato in `package.json`, campo `engines`), e Vercel lo supporta: le versioni disponibili sono 26.x (predefinita), 24.x e 22.x.

Per sicurezza controllalo:

1. Nel progetto: **Settings** > **Build and Deployment**.
2. Scorri fino a **Node.js Version**.
3. Deve esserci **26.x**. Se vedi un'altra versione, selezionala dal menu e clicca **Save**.

### 4.2 - Regione (Francoforte)

Non devi fare nulla a mano: il file `vercel.json` del repository chiede già la regione `fra1` (Francoforte, Germania).

Dopo il primo deploy puoi verificarlo: progetto > **Settings** > **Functions** > **Function Regions**. Deve comparire Frankfurt (`fra1`).

---

## Parte 5 - Primo deploy

1. Torna alla schermata di importazione e clicca **Deploy**.
2. Aspetta 1-3 minuti. Vedrai i registri (log) scorrere.
3. Alla fine compare "Congratulations!" con un'immagine del sito.

Attenzione: la configurazione `vercel.json` e questa guida si trovano sul ramo di lavoro `chore/phase-0-foundations`, non ancora su `main`. Il primo deploy "di produzione" costruisce `main`: se fallisce perché `main` è ancora incompleto, non preoccuparti, si rifarà da solo dopo l'unione (merge) della Pull Request. Le anteprime del ramo di lavoro compaiono quando viene aperta la Pull Request.

---

## Parte 6 - Attivare la protezione di GitHub contro le chiavi segrete

Il repository è pubblico, quindi chiunque può leggerlo. Questa protezione impedisce di pubblicare per errore password o chiavi.

1. Apri <https://github.com/tonypis1/tripsolvy>.
2. Clicca **Settings** (se non la vedi, clicca i tre puntini **...** e poi **Settings**).
3. Nella barra a sinistra, nella sezione **Security** (o "Security and quality"), clicca **Advanced Security** (in alcune versioni si chiama **Code security**).
4. Se **Secret Protection** non è attivo, clicca **Enable** accanto a "Secret Protection".
5. Nella sezione "Secret Protection" clicca **Enable** accanto a **Push protection**.

Cosa dovresti vedere: accanto a "Push protection" compare "Enabled" (Attivo).

Se i nomi sono leggermente diversi, cerca le parole "Secret Protection" e "Push protection": GitHub cambia ogni tanto le etichette.

---

## Parte 7 - Controllo finale (con la Pull Request)

Questo controllo lo facciamo insieme quando la Pull Request è aperta.

1. Apri la Pull Request su GitHub. Dopo qualche minuto il bot **vercel** scrive un commento con il link **Preview**.
2. Apri il link e aggiungi `/it` alla fine. Devi vedere la pagina con scritto **"in arrivo"**.
3. Apri il link con `/api/health` alla fine. Devi vedere qualcosa come:
   `{"status":"ok","commit":"abc1234"}`
   Il valore di `commit` è lungo esattamente 7 caratteri e deve coincidere con i primi 7 caratteri dell'ultimo commit della Pull Request, come lo vedi su GitHub (il tuo sarà diverso da `abc1234`).
4. Se `/it` non si apre o `/api/health` dà errore, guarda "Se qualcosa va storto" qui sotto.

Se tutto corrisponde, la configurazione è completa.

---

## Se qualcosa va storto

**La costruzione (build) fallisce con "Invalid environment variables: NEXT_PUBLIC_SITE_URL"**
La variabile manca o non è un indirizzo valido. Vai in Settings > Environment Variables, controlla che esista, inizi con `https://` e sia attiva per Production e Preview. Poi in **Deployments** clicca i tre puntini sul deploy fallito e **Redeploy**. (Le modifiche alle variabili valgono solo per i deploy nuovi.)

**Il Framework Preset mostra "Other" invece di Next.js**
È normale: il ramo `main` è ancora quasi vuoto, quindi Vercel non riconosce Next.js. Seleziona **Next.js** a mano nel menu Framework Preset prima di fare Deploy.

**Errori su pnpm o "lockfile" nel log**
Controlla che `ENABLE_EXPERIMENTAL_COREPACK` valga `1`. Poi fai Redeploy. Se compare "Cannot find matching keyid", mandaci l'errore.

**`/api/health` mostra `"commit":"local"`**
Significa che le variabili di sistema non sono attive. Vai in Settings > Environment Variables, seleziona **Enable access to System Environment Variables** (vedi 3.3), salva e fai **Redeploy** (oppure fai un nuovo push sulla Pull Request). Poi ricontrolla `/api/health`.

**`/it` non si apre (errore 404 o 500) o l'anteprima non compare**
Controlla in **Deployments** che l'ultimo deploy sia "Ready". Se è fallito, apri i log e cerca la riga rossa: di solito è una variabile mancante (vedi la prima voce di questa sezione). Se il deploy è "Ready" ma la pagina dà errore, mandaci l'indirizzo e uno screenshot.

**Il repository `tripsolvy` non compare in Vercel**
Clicca **Adjust GitHub App Permissions** e consenti l'accesso a `tonypis1/tripsolvy`.

**Messaggio sul piano "Hobby" o sulle regioni**
Con Hobby si può usare una sola regione. Il file `vercel.json` ne indica una sola (`fra1`): non aggiungerne altre.

**L'anteprima chiede di fare login a Vercel**
È la protezione dei deploy (Deployment Protection) di Vercel: accedi con il tuo account Vercel e riprova.

**Non trovo un pulsante o un menu**
Fai uno screenshot e mandacelo: le schermate di Vercel e GitHub cambiano spesso.

---

## Fonti ufficiali usate per scrivere questa guida

- Variabili d'ambiente: <https://vercel.com/docs/environment-variables>
- Gestione variabili (percorso nel menu): <https://vercel.com/docs/environment-variables/managing-environment-variables>
- Variabili di sistema (`VERCEL_URL` senza `https://`, `VERCEL_GIT_COMMIT_SHA`): <https://vercel.com/docs/environment-variables/system-environment-variables>
- Regioni delle funzioni (`regions` in `vercel.json`, Hobby = una regione): <https://vercel.com/docs/functions/configuring-functions/region>
- Versioni di Node.js (26.x disponibile, `engines`): <https://vercel.com/docs/functions/runtimes/node-js/node-js-versions>
- Gestori di pacchetti (pnpm 12 supportato, scelta della versione): <https://vercel.com/docs/package-managers>
- Corepack e `ENABLE_EXPERIMENTAL_COREPACK`: <https://vercel.com/docs/builds/configure-a-build#corepack>
- Impostazioni di build e Framework Preset: <https://vercel.com/docs/builds/configure-a-build>
- Prezzi e piani: <https://vercel.com/docs/pricing>
- Piano Pro (20 dollari al mese, IVA esclusa, credito incluso, posti Viewer gratuiti): <https://vercel.com/docs/plans/pro-plan>
- Passare da Hobby a Pro (percorso **Settings** → **Billing** → **Upgrade**): <https://vercel.com/docs/plans/hobby>
- Pagina prezzi: <https://vercel.com/pricing>
- Termini di Vercel (uso corretto, piano Hobby): <https://vercel.com/legal/terms#fair-use>
- Push protection di GitHub: <https://docs.github.com/en/code-security/secret-scanning/enabling-secret-scanning-features/enabling-push-protection-for-your-repository>

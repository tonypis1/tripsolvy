# Guida: accendere la beta chiusa su `tripsolvy.com`

Questa guida accende l'app beta sul sito vero: login, Check con l'AI, pagamenti **di prova** e inviti.
Oggi l'app è accesa solo nelle anteprime (Preview). Su `tripsolvy.com` resta spenta finché non arrivi all'ultima parte.

Non serve saper programmare: segui i numeri e controlla che quello che vedi corrisponda a quello che è scritto. Fai una parte alla volta e scrivimi "fatto" alla fine di ognuna: controllo io prima di passare alla successiva.

Tempo stimato: 1 ora e mezza, divisibile in più giorni. Le parti da 1 a 5 non cambiano niente per i visitatori del sito.

**Cosa otterrai**

- Il login sul dominio vero (Clerk "Production").
- Le sei chiavi che l'app richiede in produzione, salvate su Vercel **solo per Production**.
- Il webhook Stripe di prova per `tripsolvy.com`.
- L'app accesa, con un primo invito di prova per te.

> **Regole che valgono per tutta la guida**
>
> - Le chiavi sono segreti. **Non incollarle mai in chat, in un'email, in un file del repository o in uno screenshot.** Le incolli solo su Vercel. Io non ho bisogno di vederle.
> - Ogni variabile di questa guida va **solo su Production**. Le anteprime tengono le loro chiavi, che restano come sono.
> - L'ordine conta: `BETA_APP_ENABLED` si aggiunge **per ultima** (Parte 6). Se la aggiungi prima, la produzione non si pubblica più finché non ci sono tutte le altre chiavi. Il sito attuale resterebbe online, ma ogni aggiornamento si fermerebbe con un errore che nomina la chiave mancante.
> - I pagamenti restano **di prova**: l'app rifiuta le chiavi Stripe live.

---

## Prima di iniziare: tre decisioni

Leggile e dimmi se vanno bene. Nessuna richiede di spendere adesso.

1. **Piano Vercel Hobby (decisione D36).** I Termini di Vercel limitano Hobby all'uso personale o non commerciale. Una beta con login e acquisti di prova ci si avvicina di più del solo sito con la lista d'attesa. Il rischio è che Vercel sospenda il progetto. La decisione D36 dice di passare a Pro (circa 20 dollari al mese) al primo cliente pagante o al primo avviso di Vercel. Puoi anche anticipare.
2. **Dati di persone vere.** In produzione i tester sono persone vere: Clerk tratta i loro account e Anthropic le loro foto e domande. Controlla che l'informativa privacy, già vista dal legale, li nomini entrambi. Se non è così, prima va aggiornata.
3. **Costi dell'AI.** Ogni Check costa qualche centesimo di vero denaro. La Parte 3 mette un limite di spesa mensile: arrivati al limite, l'app restituisce il credito all'utente e non si spende altro.

---

## Parte 1 - Clerk in produzione (login sul dominio vero)

Le chiavi di Clerk che usi nelle anteprime sono di "Development" e non vanno bene sul sito vero. Clerk chiede un'istanza **Production** legata a `tripsolvy.com`.

1. Apri <https://dashboard.clerk.com> ed entra nell'applicazione di TripSolvy.
2. In alto, accanto al nome dell'applicazione, c'è il selettore **Development / Production**. Scegli **Production** → **Create production instance**.
3. Quando Clerk chiede se copiare le impostazioni dalla Development, scegli di copiarle.
4. Come dominio scrivi `tripsolvy.com`.
5. Clerk mostra un elenco di **record DNS** da aggiungere, di solito 5 record di tipo `CNAME` (per esempio `clerk`, `accounts`, `clkmail` e due `_domainkey`). Lascia aperta la pagina.
6. In un'altra scheda apri il pannello DNS di Hostinger per `tripsolvy.com`, lo stesso della guida `dns-hostinger.it.md`.
7. Per ogni record mostrato da Clerk, **aggiungi** un record DNS con lo stesso tipo, nome e valore.
   - Sono solo aggiunte: **non cancellare e non modificare** i record che ci sono già, altrimenti sito ed email smettono di funzionare.
   - Se Hostinger aggiunge da solo `.tripsolvy.com` al nome, scrivi solo la prima parte (per esempio `clerk`).
8. Torna su Clerk e premi **Verify** (o **Check configuration**). Possono servire da qualche minuto ad alcune ore. Quando tutti i record sono verdi, vai avanti.
9. **Accesso con Google**, se lo usi: in Production Clerk non presta più le sue credenziali Google. In **Configure** → **SSO connections** → **Google**, Clerk spiega come creare le tue credenziali su Google Cloud e dove incollarle. Se preferisci rimandare, disattiva Google per ora: resta l'accesso con email.
10. **Paths:** in **Configure** → **Paths** controlla che le impostazioni siano uguali a quelle della Development (guida `clerk-setup.it.md`, Parte 2). Questa pagina non viene copiata.
11. In **Configure** → **API keys** (sempre su Production) trovi due chiavi:
    - **Publishable key**, che inizia con `pk_live_`;
    - **Secret key**, che inizia con `sk_live_`.

    Le salvi su Vercel nella Parte 5. Per ora lascia aperta la pagina, oppure torna a prenderle dopo.

**Cosa dovresti vedere:** in Clerk, nella pagina **Domains** dell'istanza Production, tutti i record con lo stato verde.

---

## Parte 2 - Un `COOKIE_SECRET` nuovo per la produzione

Deve essere **diverso** da quello delle anteprime. Il procedimento è lo stesso della guida `clerk-setup.it.md`, Parte 3a.

1. Apri **PowerShell**: menu Start → scrivi `PowerShell` → Invio.
2. Incolla questo comando e premi Invio:

   ```powershell
   $b = New-Object byte[] 32; [Security.Cryptography.RandomNumberGenerator]::Create().GetBytes($b); Set-Clipboard -Value (($b | ForEach-Object { $_.ToString("x2") }) -join "")
   ```

3. Non compare niente: è normale. La password è negli appunti. Non premere altri Ctrl+C prima di averla incollata.
4. Su Vercel: progetto **tripsolvy** → **Settings** → **Environment Variables** → **Add**.
   - **Key:** `COOKIE_SECRET`
   - **Value:** Ctrl+V
   - **Environments:** **solo Production**
   - **Sensitive:** sì
5. **Save**. Poi svuota gli appunti e chiudi PowerShell:

   ```powershell
   Set-Clipboard -Value " "
   ```

---

## Parte 3 - Anthropic: una chiave per la produzione, con limite di spesa

Le anteprime usano lo spazio `tripsolvy-preview` (guida `anthropic-setup.it.md`). Per la produzione ne crei uno separato: così vedi i costi veri a parte, e un errore nelle prove non consuma il budget della beta.

1. Apri <https://platform.claude.com> → **Settings** → **Workspaces** → **Create Workspace**.
2. Nome: `tripsolvy-production`. Conferma.
3. Imposta il **limite di spesa mensile** del workspace, come nella guida Anthropic (Parte 2): **Spend limits** → `tripsolvy-production` → **Monthly spend limit**.
   - Valore consigliato per iniziare: **50 dollari al mese**. Con il modello scelto per il Check (Haiku) bastano per qualche migliaio di Check. Resta sotto il tetto di 150 euro al mese per AI, Google e meteo (decisione D6).
   - La ricarica automatica (auto-reload) resta **spenta**.
4. Dentro `tripsolvy-production`, crea una chiave: **API keys** → **Create key**, con nome `vercel-production`.
5. Copiala e salvala subito su Vercel:
   - **Key:** `ANTHROPIC_API_KEY`
   - **Environments:** **solo Production**
   - **Sensitive:** sì

**Cosa dovresti vedere:** accanto a `tripsolvy-production` il limite mensile "$50".

---

## Parte 4 - Stripe di prova per `tripsolvy.com`

Usi la **stessa** chiave di test delle anteprime (`sk_test_…`), ma un **nuovo** webhook, che punta al dominio vero. Il codice di bypass non serve: `tripsolvy.com` non è protetto dal login di Vercel.

1. In Stripe, sempre in **modalità test**: **Sviluppatori** → **Webhook** → **Aggiungi endpoint**.
2. URL: `https://tripsolvy.com/api/stripe/webhook`
3. Eventi, gli stessi 8 dell'endpoint delle anteprime:
   - `checkout.session.completed`
   - `checkout.session.async_payment_succeeded`
   - `checkout.session.async_payment_failed`
   - `checkout.session.expired`
   - `invoice.paid`
   - `customer.subscription.deleted`
   - `charge.refunded`
   - `charge.dispute.created`
4. Salva e copia il **segreto di firma** (inizia con `whsec_`). È diverso da quello delle anteprime.
5. Su Vercel aggiungi due variabili, **solo Production**, entrambe Sensitive:
   - `STRIPE_WEBHOOK_SECRET`: il nuovo segreto `whsec_…`
   - `STRIPE_SECRET_KEY`: la chiave `sk_test_…` (la stessa delle anteprime)

Nota: Stripe ora manda gli eventi di prova a **due** indirizzi, le anteprime e il sito vero. Non è un problema: ognuno registra solo gli acquisti fatti da lui.

---

## Parte 5 - Le chiavi di Clerk su Vercel

Su Vercel aggiungi, **solo Production**:

| Key | Valore | Sensitive |
|---|---|---|
| `CLERK_SECRET_KEY` | la Secret key `sk_live_…` (Parte 1, passo 11) | sì |
| `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY` | la Publishable key `pk_live_…` | no: non è segreta |

**Controllo prima della Parte 6.** In **Environment Variables**, filtrando per **Production**, devono esserci queste sei righe:

- `COOKIE_SECRET`
- `CLERK_SECRET_KEY`
- `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY`
- `ANTHROPIC_API_KEY`
- `STRIPE_SECRET_KEY`
- `STRIPE_WEBHOOK_SECRET`

Scrivimi "fatto": controllo io che ci siano tutte, guardando solo i nomi.

---

## Parte 6 - Accendere l'app (con il mio controllo)

1. Su Vercel aggiungi, **solo Production**:
   - **Key:** `BETA_APP_ENABLED`
   - **Value:** `true` (minuscolo, senza virgolette)
   - Tipo normale, non serve Sensitive.
2. **Deployments** → l'ultimo deploy di **Production** → menu **⋯** → **Redeploy**.
3. Aspetta che diventi **Ready** (pochi minuti) e scrivimi.

Se il deploy fallisce, il sito attuale **resta online com'era**. L'errore dice quale chiave manca: aggiungila e rifai il Redeploy.

Io poi controllo:

- che la home e la lista d'attesa funzionino come prima;
- che `/it/app` porti al login;
- che `/it/sign-in` mostri il modulo di Clerk senza la scritta "Development mode".

---

## Parte 7 - Il tuo primo invito e la prova finale

In produzione nessuno ha ancora un invito: senza invito, chi entra vede "la beta è chiusa". Il primo invito lo creiamo per te.

1. Iscriviti alla lista d'attesa su `https://tripsolvy.com/it` con la tua email e conferma dal link nell'email. Se sei già iscritto e confermato, salta questo passo.
2. Dimmelo. Creiamo insieme l'invito con il comando `admin:invites` sul database di produzione. Il link appare **solo nel tuo terminale** e non viene mandato per email.
3. Apri il link, entra con il tuo account e fai:
   - un Check con una foto;
   - un acquisto di prova del Trip Pass con la carta `4242 4242 4242 4242`, scadenza 12/34, CVC 123;
   - una condivisione del verdetto, poi "Smetti di condividere".
4. Dopo ogni prova controllo io nel database che sia stata registrata.

Per gli altri tester il procedimento è lo stesso: si iscrivono alla lista, confermano, e tu mi dici a chi mandare l'invito.

---

## Se qualcosa va storto

**Il deploy di produzione fallisce dopo aver aggiunto `BETA_APP_ENABLED`.**
Manca una delle sei chiavi, e l'errore nel deploy dice quale. Il sito resta online com'era. Aggiungila oppure, per tornare indietro subito, cancella `BETA_APP_ENABLED` da Production e fai Redeploy.

**Il login dice "Development mode" o non si apre.**
Su Production ci sono le chiavi della Development (`pk_test_` / `sk_test_`) invece di quelle `pk_live_` / `sk_live_`, oppure i record DNS di Clerk non sono ancora verdi.

**L'acquisto di prova dice "Il pagamento non si è aperto".**
Scrivimi l'ora del tentativo. Controllo io i log, come abbiamo fatto sulla Preview.

**Voglio spegnere la beta.**
Cancella `BETA_APP_ENABLED` da Production e fai Redeploy. L'app torna a rispondere "pagina non trovata", il sito pubblico non cambia e i dati restano nel database.

---

## Riepilogo da spuntare

- [ ] Le tre decisioni iniziali confermate
- [ ] Clerk Production creato, record DNS verdi, Paths controllati
- [ ] `COOKIE_SECRET` nuovo su Production
- [ ] Workspace `tripsolvy-production` con limite di 50 dollari al mese e `ANTHROPIC_API_KEY` su Production
- [ ] Webhook Stripe per `tripsolvy.com`, con `STRIPE_WEBHOOK_SECRET` e `STRIPE_SECRET_KEY` su Production
- [ ] Chiavi Clerk `pk_live_` / `sk_live_` su Production
- [ ] Controllo delle sei chiavi fatto da Claude
- [ ] `BETA_APP_ENABLED=true` su Production e Redeploy
- [ ] Il tuo invito, un Check, un acquisto di prova e una condivisione riusciti

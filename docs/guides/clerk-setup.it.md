# Guida: configurare Clerk (accesso alla beta chiusa)

Clerk gestisce registrazione e accesso degli utenti della beta (codice via email e Google). In questa fase si configura **solo per le Preview** di Vercel: la produzione resta spenta finché non decidi tu.

Tempo: circa 20 minuti. Costo: il piano gratuito di Clerk basta per la beta (verifica i limiti correnti sulla pagina prezzi di Clerk prima di invitare molte persone).

## Cosa trovi di importante sui dati (Europa)

Ho letto l'accordo sul trattamento dati di Clerk (DPA: https://clerk.com/legal/dpa). In sintesi:

- Clerk è un'azienda statunitense e i dati sono ospitati soprattutto su Google Cloud e Cloudflare.
- **Il DPA non cita un'opzione per tenere i dati solo in Europa.** Non ho trovato nella documentazione una scelta di regione UE per le istanze Clerk.
- Per i trasferimenti verso gli USA, Clerk dichiara di aderire al Data Privacy Framework (DPF) e, dove il DPF non fosse valido, di applicare le Clausole Contrattuali Standard (SCC).
- Dati che finiscono in Clerk: email, nome e id utente. Nel nostro database salviamo solo l'id utente di Clerk.

Cosa significa per te: l'unico dato personale che esce dall'UE è l'identità di accesso. È una scelta da riportare nell'informativa privacy e da far vedere al legale prima del lancio pubblico (domanda per l'avvocato: «Il DPF e le SCC di Clerk bastano per la beta?»). Se serve un fornitore con dati solo UE, se ne riparla prima di aprire gli inviti.

## 1. Creare l'applicazione Clerk

1. Vai su https://dashboard.clerk.com e crea un account.
2. Crea una nuova applicazione e dalle il nome del prodotto.
3. Se la creazione dell'app ti chiede i metodi di accesso, scegli solo **Email** e **Google**. In ogni caso li ricontrolli al punto 2: codice via email, niente password, Google.
4. Usa l'istanza **Development** (chiavi che iniziano con `pk_test_` e `sk_test_`). Le chiavi di produzione non servono ora.

## 2. Indirizzi (pagine di accesso e ritorno dopo l'accesso)

**In breve: per le Preview non devi inserire nessun indirizzo in Clerk.** Qui sotto spiego perché e cosa controllare.

### Perché non serve inserire indirizzi

- Gli indirizzi delle nostre pagine sono già scritti nel codice, per ogni lingua:
  - accesso: `/it/sign-in` e `/en/sign-in`;
  - registrazione: `/it/sign-up` e `/en/sign-up`;
  - dopo l'accesso: `/it/app` e `/en/app`.
- Le pagine di Clerk sono due e hanno un solo campo ciascuna, mentre noi abbiamo due lingue. Per questo gli indirizzi li passiamo dal codice e non dal pannello.
- Chi apre `/it/app` senza aver fatto l'accesso viene mandato a `/it/sign-in` dal nostro sito, non da Clerk.
- Clerk dice di usare le **chiavi Development** sugli indirizzi Preview di Vercel (`…vercel.app`), ed è esattamente quello che facciamo.
- Con le chiavi Development l'accesso con Google usa credenziali condivise già pronte di Clerk: non devi configurare niente su Google.
- Non esiste un elenco di «indirizzi consentiti» da compilare per l'istanza Development.

### Passo per passo nel pannello Clerk (solo controllo)

1. Apri https://dashboard.clerk.com e scegli la tua applicazione.
2. In alto, vicino al nome dell'app, controlla che sia selezionata l'istanza **Development** e non **Production**.
3. Nel menu a sinistra apri **User & authentication**.
   - Nella sezione **Email**:
     - attiva **Email verification code**;
     - lascia spenta **Email verification link**.
   - Spegni **Password**.
4. Sempre nel menu a sinistra apri **SSO connections**.
   - Se Google non è già in elenco: **Add connection** → **For all users** → **Google**.
   - Lascia spento **Use custom credentials**: per la Development bastano quelle condivise di Clerk.
5. Apri la pagina **Paths**, se la trovi nel menu (indirizzo diretto: https://dashboard.clerk.com/~/paths). **Lascia tutto com'è**: le nostre pagine non usano queste impostazioni. Se un campo ti sembra in conflitto con questa guida, mandami una schermata.
6. Facoltativo, per provare subito: apri **Account Portal** e premi **Sign-in**. Si apre la pagina di prova di Clerk, all'indirizzo `https://…accounts.dev/sign-in`. È solo un test di Clerk: il nostro sito usa la propria pagina `/it/sign-in`.

I nomi dei menu sono quelli della documentazione Clerk di dicembre 2026. Se nel pannello vedi un nome leggermente diverso, cerca la voce più simile oppure mandami una schermata (mai le chiavi).

### Più avanti, per la produzione (non farlo ora)

Quando decideremo di aprire la beta su `tripsolvy.com` serviranno alcuni passi in più. Li prepariamo insieme in una guida separata:

- creare l'istanza **Production** di Clerk sul dominio `tripsolvy.com`, aggiungendo alcuni record DNS su Hostinger, solo aggiunte;
- creare credenziali Google proprie;
- reimpostare la pagina **Paths**, perché quelle impostazioni non passano dalla Development alla Production.

Le chiavi Production non funzionano sugli indirizzi `…vercel.app`. Per questo le Preview continueranno a usare le chiavi Development.

## 3. Variabili su Vercel (solo Preview)

Nel progetto Vercel vai su **Settings → Environment Variables** e aggiungi queste quattro variabili **spuntando solo "Preview"** (non Production):

| Nome                                | Valore                                                                       |
| ----------------------------------- | ---------------------------------------------------------------------------- |
| `CLERK_SECRET_KEY`                  | la chiave segreta (`sk_test_...`) dal pannello Clerk, sezione **API keys**   |
| `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY` | la chiave pubblicabile (`pk_test_...`), sempre da **API keys**               |
| `COOKIE_SECRET`                     | una stringa casuale lunga (es. generata con `openssl rand -hex 32`)          |
| `BETA_APP_ENABLED`                  | `true`                                                                       |

Regole importanti:

- **Non incollare mai le chiavi in chat, nel codice o in un documento.** Vanno solo nel pannello Vercel.
- La chiave segreta non va mai su Production in questa fase.
- Dopo aver salvato le variabili, rifai il deploy della Preview (**Redeploy**), perché le variabili si leggono alla costruzione.

## 4. Provare

1. Apri la Preview e vai su `/it/sign-in`: devi vedere il modulo di Clerk.
2. Accedi con la tua email (arriva un codice) o con Google.
3. Dopo l'accesso arrivi su `/it/app`. Senza accesso, `/it/app` ti rimanda a `/it/sign-in`.
4. Con `BETA_APP_ENABLED` non impostata (o `false`) le pagine `/en/app`, `/en/sign-in` e le loro versioni italiane rispondono «pagina non trovata»: è voluto.

Se qualcosa non va, dimmi cosa vedi (schermata o messaggio, mai le chiavi).

## Note tecniche (per chi sviluppa)

- In locale e nei test l'accesso di Clerk è sostituito da un modulo di prova (`AUTH_MODE=stub`), che esiste solo fuori da Vercel. Su Vercel la modalità di prova viene rifiutata dalla validazione delle variabili.
- Con `BETA_APP_ENABLED` diverso da `true`, Clerk non viene caricato affatto: il sito pubblico funziona anche senza chiavi.
- In produzione, con `BETA_APP_ENABLED=true`, il build fallisce se mancano `COOKIE_SECRET`, `CLERK_SECRET_KEY` o `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY`.
- Indirizzi: `path`, `signUpUrl`/`signInUrl` e `fallbackRedirectUrl` sono passati come proprietà a `<SignIn />`/`<SignUp />` per ogni lingua, e il proxy reindirizza da solo a `/{locale}/sign-in`. Per questo non servono `NEXT_PUBLIC_CLERK_SIGN_IN_URL` né le impostazioni Paths del pannello. Le chiavi Development sono quelle indicate da Clerk per gli indirizzi Preview dell'host (https://clerk.com/docs/guides/development/managing-environments). Google in Development usa credenziali condivise (https://clerk.com/docs/guides/configure/auth-strategies/social-connections/google).
- Riferimenti Clerk usati: quickstart Next.js (https://clerk.com/docs/nextjs/getting-started/quickstart), `clerkMiddleware` con next-intl (https://clerk.com/docs/reference/nextjs/clerk-middleware), pagina di accesso personalizzata (https://clerk.com/docs/nextjs/guides/development/custom-sign-in-or-up-page), `auth()` (https://clerk.com/docs/reference/nextjs/app-router/auth).

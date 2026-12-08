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
3. Nei metodi di accesso (**Sign-in options**) attiva:
   - **Email verification code** (codice via email, niente password);
   - **Google**.
   Disattiva la password e gli altri metodi.
4. Usa l'istanza **Development** (chiavi che iniziano con `pk_test_` e `sk_test_`). Le chiavi di produzione non servono ora.

## 2. Indirizzi consentiti (redirect)

In **Configure → Paths** (o **Domains**, a seconda della versione del pannello) imposta:

- Pagina di accesso: `/en/sign-in` e `/it/sign-in`
- Pagina di registrazione: `/en/sign-up` e `/it/sign-up`
- Dopo l'accesso: `/en/app` e `/it/app`

Se il pannello chiede gli indirizzi consentiti per il ritorno dopo l'accesso, aggiungi:

- l'indirizzo delle Preview di Vercel di questo progetto (`https://<nome-progetto>-*.vercel.app`, oppure l'indirizzo della singola Preview che stai provando);
- `https://tripsolvy.com` (serve più avanti, quando si accende la produzione; non attivarlo prima).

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
- Riferimenti Clerk usati: quickstart Next.js (https://clerk.com/docs/nextjs/getting-started/quickstart), `clerkMiddleware` con next-intl (https://clerk.com/docs/reference/nextjs/clerk-middleware), pagina di accesso personalizzata (https://clerk.com/docs/nextjs/guides/development/custom-sign-in-or-up-page), `auth()` (https://clerk.com/docs/reference/nextjs/app-router/auth).

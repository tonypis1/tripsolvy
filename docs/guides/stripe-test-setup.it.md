# Guida: Stripe in modalità test (beta, nessun addebito reale)

Questa guida ti accompagna nel collegare Stripe alla beta **solo in modalità test**: i tester "comprano" Trip Pass, Check Pack e Annuale con carte di prova, e nessuno paga davvero.
Non serve saper programmare: segui i numeri e controlla che quello che vedi corrisponda a quello che è scritto.

Tempo stimato: 25-30 minuti.

**Cosa otterrai**

- Un account Stripe con la **modalità test** attiva (sandbox).
- I tre prodotti della beta creati nell'account di test (li creiamo insieme con un comando).
- L'indirizzo del webhook impostato, così l'app sa quando un pagamento di prova è completato.
- Le chiavi di test salvate su Vercel **solo per l'ambiente Preview** e nel file `.env.local` del tuo computer.

**Cosa ti serve**

- Un indirizzo email per l'account Stripe.
- Nessuna carta: in modalità test non si paga nulla.

> Importante: le chiavi sono segreti. **Non incollarle mai in chat, in un'email, in un file del repository o in uno screenshot.** Le incolli solo in due posti: Vercel e il file `.env.local` (Parti 3 e 5). Io non ho bisogno di vederle.
>
> L'app **rifiuta le chiavi live**: accetta solo chiavi che iniziano con `sk_test_` o `rk_test_`. Se per errore usi una chiave live, l'app non parte e lo dice.

---

## Parte 1 - Account e modalità test

1. Apri <https://dashboard.stripe.com/register> e crea l'account (o accedi).
2. Non serve attivare i pagamenti reali né inserire dati bancari: per la beta resta tutto in test.
3. In alto, assicurati di essere in **modalità test** (interruttore **Test mode**, oppure una **sandbox**). Quando sei in test, la dashboard mostra una banda o un'etichetta "Test".

Cosa dovresti vedere: l'etichetta "Test mode" o il nome della sandbox in alto.

## Parte 2 - Il link ai Termini nel Checkout

Nella pagina di pagamento il tester deve spuntare una casella: accetta i Termini e rinuncia al recesso di 14 giorni, perché il servizio digitale parte subito. Il testo della casella lo mette l'app; Stripe chiede però che l'indirizzo dei Termini sia impostato nella dashboard.

4. Vai in **Settings** → **Public details** (dettagli pubblici dell'attività).
5. In **Terms of service**, scrivi l'indirizzo della pagina dei Termini, per esempio `https://tripsolvy.com/it/terms`.
6. Salva.

## Parte 3 - Le chiavi di test

7. Vai in **Developers** → **API keys** (sempre in modalità test).
8. Copia la **Secret key** (inizia con `sk_test_`).
9. Apri il file `.env.local` nella cartella del progetto sul tuo computer e aggiungi una riga:
   `STRIPE_SECRET_KEY=` seguito dalla chiave.
10. Su Vercel: progetto → **Settings** → **Environment Variables** → **Add**:
    - Name: `STRIPE_SECRET_KEY`
    - Value: la chiave
    - Environments: **solo Preview** (togli la spunta da Production e Development).
    - Sensitive: sì.

## Parte 4 - I prodotti (lo facciamo insieme)

11. Quando la chiave è nel tuo `.env.local`, dimmelo. Lanciamo insieme, dal tuo computer:

    ```powershell
    pnpm admin:stripe-setup
    ```

    Il comando crea i tre prodotti con i loro prezzi (IVA inclusa) e li ritrova la volta dopo, quindi lanciarlo due volte non crea doppioni. Stampa una riga per prodotto:
    - `trip_pass_499` 4,99 €
    - `check_pack_299` 2,99 €
    - `annual_3900` 39,00 € all'anno
12. Controlla in **Product catalog** che i tre prodotti ci siano, con quei prezzi.

## Parte 5 - Il webhook

Il webhook è l'indirizzo che Stripe chiama per dire all'app "questo pagamento di prova è andato a buon fine" (o è stato rimborsato).

13. Vai in **Developers** → **Webhooks** → **Add endpoint** (o **Add destination**).
14. Endpoint URL: l'indirizzo dell'anteprima Vercel seguito da `/api/stripe/webhook`. Per l'anteprima stabile del branch usa l'indirizzo che Vercel mostra nella PR.
15. Eventi da selezionare:
    - `checkout.session.completed`
    - `checkout.session.async_payment_succeeded`
    - `checkout.session.async_payment_failed`
    - `checkout.session.expired`
    - `charge.refunded`
    - `charge.dispute.created`
    - `invoice.paid`
    - `customer.subscription.deleted`
16. Salva, poi apri l'endpoint e copia il **Signing secret** (inizia con `whsec_`).
17. Su Vercel aggiungi `STRIPE_WEBHOOK_SECRET` con quel valore, **solo Preview**, Sensitive.
18. Fai un nuovo deploy dell'anteprima (Vercel → Deployments → **Redeploy**), così l'app legge le variabili nuove.

## Parte 6 - La prova

19. Apri l'anteprima, entra con un account invitato, vai in **Pass** e premi **Acquista** sul Check Pack.
20. Nella pagina di Stripe usa la carta di prova `4242 4242 4242 4242`, una data futura qualsiasi e un CVC qualsiasi. Spunta la casella dei Termini e paga.
21. Torni sulla pagina **Pass e acquisti**: dopo qualche secondo (ricarica) vedi "5 Check rimasti".
22. In Stripe, **Developers** → **Webhooks** → il tuo endpoint: l'evento `checkout.session.completed` risulta consegnato (risposta 200).

**Limiti della beta**, già nell'app: al massimo 3 acquisti di prova per persona, e un solo Trip Pass alla volta.

**Rimborsi di prova**: in Stripe apri il pagamento → **Refund**. L'app toglie l'acquisto da sola (anche se il rimborso arriva prima della conferma del pagamento).

## Se qualcosa non va

- **"Il pagamento non si è aperto"**: la chiave manca su Preview o i prodotti non esistono. Controlla la Parte 3 e la Parte 4.
- **Il pagamento riesce ma l'acquisto non compare**: il webhook non arriva. In Stripe guarda l'endpoint: se le consegne falliscono con 400, il signing secret su Vercel non corrisponde; con 503, `STRIPE_WEBHOOK_SECRET` manca; dopo averlo corretto, rifai il deploy.
- **Un evento "livemode"**: l'app lo rifiuta di proposito (400). Significa che un endpoint live sta chiamando l'anteprima: in beta non deve succedere.

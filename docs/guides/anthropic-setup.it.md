# Guida: chiave Anthropic con limite di spesa (solo anteprime)

Questa guida ti accompagna nel creare la chiave che permette al Check di usare l'AI di Anthropic, con un **tetto di spesa mensile** che Anthropic fa rispettare da sola.
Non serve saper programmare: segui i numeri e controlla che quello che vedi corrisponda a quello che è scritto.

Tempo stimato: 15-20 minuti.

**Cosa otterrai**

- Uno spazio separato ("workspace") chiamato `tripsolvy-preview`, con un limite di spesa mensile.
- Due chiavi dentro quello spazio: una per le anteprime su Vercel, una per la prova dell'AI che lancio io dal computer (l'eval).
- La chiave delle anteprime salvata su Vercel **solo per l'ambiente Preview**. La produzione resta senza chiave finché il beta è spento.

**Cosa ti serve**

- Un indirizzo email per l'account Anthropic.
- Una carta per comprare crediti prepagati (li compri tu, solo nella pagina di Anthropic).

> Importante: la chiave è un segreto. **Non incollarla mai in chat, in un'email, in un file del repository o in uno screenshot.** La incolli solo in due posti: Vercel e il file `.env.local` sul tuo computer (Parti 4 e 5). Io non ho bisogno di vederla.

---

## Parte 1 - Account e crediti

1. Apri <https://platform.claude.com> (l'indirizzo vecchio, console.anthropic.com, porta allo stesso posto).
2. Accedi o crea l'account. Se ti chiede il nome dell'organizzazione, scrivi `TripSolvy`.
3. Vai in **Settings** → **Billing**.
4. Compra crediti: **10 dollari bastano** per le prove di questo blocco e per l'eval (circa 2 euro).
   - I prezzi sono in dollari, IVA esclusa: l'IVA si aggiunge in base all'indirizzo di fatturazione. Controlla il totale sulla schermata di pagamento prima di confermare.
   - **Ricarica automatica (auto-reload): lasciala spenta.** Così, anche se qualcosa andasse storto, non si può spendere più del credito che hai comprato.

Cosa dovresti vedere: in **Billing** il saldo crediti (per esempio "$10.00").

## Parte 2 - Lo spazio separato con il limite di spesa

5. Vai in **Settings** → **Workspaces** → **Create Workspace**.
6. Nome: `tripsolvy-preview`. Conferma.
7. Imposta il limite di spesa mensile del workspace. La console ha due strade, a seconda della versione che vedi:
   - **Spend limits** (menu laterale, oppure <https://platform.claude.com/spending/spend-limits>) → sotto **Workspace limits** scegli `tripsolvy-preview` → **Set limit** accanto a **Monthly spend limit**;
   - oppure **Settings** → **Workspaces** → clic su `tripsolvy-preview` → **Spend limits** → **Change limit** sotto **Monthly limit**.
8. Valore consigliato: **30 dollari al mese**.
   - Perché 30: copre le prove sulle anteprime, l'eval di questo blocco e quella del blocco successivo, e resta lontano dal tetto complessivo di 150 euro al mese che abbiamo deciso per AI + Google + meteo (D6).
   - Cosa succede al limite: le richieste all'AI vengono rifiutate fino al mese successivo (o finché alzi il limite). L'app lo tratta come un errore dell'AI e **restituisce il credito all'utente**: nessuno paga per un Check non fatto.
   - Puoi alzarlo quando apriamo il beta (Blocco E): ne parliamo prima.

Cosa dovresti vedere: accanto a `tripsolvy-preview` il limite mensile "$30".

## Parte 3 - Le due chiavi

9. Vai in **Settings** → **API Keys** → **Create Key**.
10. Workspace: **`tripsolvy-preview`** (controllalo: è il passo più importante; una chiave nel workspace "Default" non ha il limite).
11. Nome: `vercel-preview`. Crea.
12. La chiave si vede **una volta sola** (inizia con `sk-ant-`). Copiala e passa subito alla Parte 4. Se la perdi, non è un problema: la cancelli e ne crei un'altra.
13. Più tardi, quando hai le foto per l'eval (guida `eval-photos.it.md`), ripeti i passi 9-12 con il nome `eval-locale` e vai alla Parte 5.

Perché due chiavi: se una finisce dove non deve, la cancelli senza fermare l'altra. E nella console vedi separatamente quanto ha speso l'anteprima e quanto l'eval.

## Parte 4 - Salvare la chiave su Vercel (solo Preview)

14. Apri <https://vercel.com> → progetto **tripsolvy** → **Settings** → **Environment Variables**.
15. **Add New** (o "Add Environment Variable"):
    - **Key:** `ANTHROPIC_API_KEY` (scritto esattamente così, tutto maiuscolo);
    - **Value:** incolla la chiave `vercel-preview`;
    - **Environments:** spunta **solo Preview**. Togli la spunta da **Production** e da **Development**;
    - se c'è l'interruttore **Sensitive**, accendilo (dopo il salvataggio nessuno, nemmeno tu, può più rileggere il valore: è normale).
16. **Save**.
17. La chiave vale solo per le anteprime create **dopo** il salvataggio. Dimmi "chiave salvata": io faccio ripartire l'anteprima e, dopo il tuo OK, controllo che il Check risponda (una prova costa meno di 10 centesimi).

Cosa dovresti vedere: nell'elenco una riga `ANTHROPIC_API_KEY` con scritto **Preview** e nient'altro.

## Parte 5 - La chiave per l'eval sul tuo computer

18. Apri Esplora file e vai in `C:\dev\tripsolvy`.
19. Se c'è già un file `.env.local`, aprilo con il Blocco note (tasto destro → **Apri con** → **Blocco note**). Se non c'è, crealo: nel Blocco note **File** → **Salva con nome**, cartella `C:\dev\tripsolvy`, nome `.env.local`, tipo **Tutti i file**.
20. Aggiungi una riga (senza spazi e senza virgolette):

    ```
    ANTHROPIC_API_KEY=incolla-qui-la-chiave-eval-locale
    ```

21. Salva e chiudi. Il file `.env.local` è escluso da git: non finisce mai nel repository.
22. Dimmi "chiave eval pronta". Non serve altro: lo script la legge da solo.

---

## Domande frequenti

- **Posso vedere quanto si spende?** Sì: nella console, **Usage** e **Cost**, filtrando per workspace e per chiave.
- **Che cosa succede in produzione?** Niente: la produzione non ha la chiave e il beta è spento. Prima di accendere il beta (Blocco E) ti guiderò a creare la chiave di produzione, con il suo limite.
- **Una chiave è finita in un posto sbagliato?** Console → **API Keys** → la chiave → **Delete**. Poi ne crei una nuova e la rimetti su Vercel (Parte 4).
- **Dove tratta i dati Anthropic?** Lo descriviamo nell'informativa privacy aggiornata (Blocco E). Le foto del Check non vengono salvate da noi se l'utente non lo chiede.

## Fonti (controllate il 2026-12-09)

- Workspace e limiti di spesa: <https://platform.claude.com/docs/en/manage-claude/workspaces>
- Gestione dei workspace nella console: <https://support.claude.com/en/articles/9796807-create-and-manage-workspaces-in-the-claude-console>
- Limiti e livelli di spesa: <https://platform.claude.com/docs/en/api/rate-limits>

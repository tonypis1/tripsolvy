# Guida: Google Cloud e chiave Places per "Now"

> **Non serve più (decisione D41, 9 dicembre 2026).** I termini di Google Maps Platform per chi ha la fatturazione nell'Unione Europea non permettono l'uso di Google Places che Now prevede. Now prende i posti da OpenStreetMap, che è gratuito e non richiede chiavi. Se hai già creato la chiave, puoi cancellarla da Google Cloud e togliere la variabile `GOOGLE_PLACES_API_KEY` da Vercel. La guida resta qui solo come riferimento.

"Now" (Blocco C) propone un posto vicino e aperto. I posti arrivano da **Google Places**: serve quindi un progetto Google Cloud con la fatturazione attiva, una chiave limitata alla sola Places API e dei **tetti** che impediscono di spendere troppo.
Non serve saper programmare: segui i numeri e controlla che quello che vedi corrisponda a quello che è scritto.

Tempo stimato: 30-40 minuti.

**Cosa otterrai**

- Un progetto Google Cloud chiamato `tripsolvy`, con la fatturazione collegata.
- La **Places API (New)** attivata, e nessun'altra API di Maps.
- Una chiave che funziona **solo** con la Places API (New).
- Due protezioni sui costi:
  - un **tetto giornaliero di richieste** (questo ferma davvero la spesa);
  - un **avviso di budget** via email (questo avvisa e basta: Google non blocca nulla quando il budget viene superato).
- La chiave salvata su Vercel **solo per l'ambiente Preview**.

**Cosa ti serve**

- Un account Google (meglio quello che usi per TripSolvy).
- Una carta per la fatturazione (la inserisci tu, solo nella pagina di Google).

> Importante: la chiave è un segreto. **Non incollarla mai in chat, in un'email, in un file del repository o in uno screenshot.** La incolli solo su Vercel (Parte 6). Io non ho bisogno di vederla.

---

## Parte 1 - Il progetto

1. Apri <https://console.cloud.google.com> e accedi.
2. Se è il primo accesso, accetta i Termini di Google Cloud e scegli **Italia** come paese.
3. In alto, accanto al logo, clicca sul selettore dei progetti → **Nuovo progetto** (New project).
4. Nome progetto: `tripsolvy`. Organizzazione: lascia "Nessuna organizzazione" se non ne hai una. **Crea**.
5. Aspetta la notifica e controlla che in alto ci sia scritto `tripsolvy` (se no, selezionalo).

## Parte 2 - La fatturazione

6. Menu ☰ → **Fatturazione** (Billing) → **Collega un account di fatturazione** / **Crea account**.
7. Compila i dati:
   - tipo di account: **Individuale** se fatturi a tuo nome, **Azienda** se hai una partita IVA per TripSolvy;
   - paese: Italia; valuta: **EUR**;
   - carta: la inserisci tu.
8. Google può proporti la **prova gratuita** con un credito iniziale: va bene accettarla, non cambia nulla nei passi successivi.
9. Controlla che il progetto `tripsolvy` sia collegato a questo account di fatturazione (**Fatturazione** → **Gestione account** → il progetto compare nell'elenco).

Nota sui termini: con un indirizzo di fatturazione in Italia valgono i **termini Google Maps Platform per lo Spazio economico europeo (SEE)**. Prima di scrivere il codice di Now li leggo io e controllo che permettano l'uso che abbiamo previsto (non salviamo nomi, orari o valutazioni, solo l'identificativo del posto). Se non lo permettono, mi fermo e te lo dico.

## Parte 3 - Attivare solo la Places API (New)

10. Menu ☰ → **API e servizi** → **Libreria** (Library).
11. Cerca **Places API (New)**. Attenzione: c'è anche una "Places API" senza "(New)", **quella vecchia: non attivarla**.
12. Apri **Places API (New)** → **Abilita** (Enable).
13. Se Google apre una procedura guidata di "Google Maps Platform" che crea da sola una chiave, va bene: la sistemiamo nella Parte 4.

## Parte 4 - La chiave limitata

14. Menu ☰ → **API e servizi** → **Credenziali** → **+ Crea credenziali** → **Chiave API**. (Se la procedura guidata ne ha già creata una, apri quella.)
15. Clicca sulla chiave per modificarla:
    - **Nome:** `vercel-preview-places`;
    - **Restrizioni dell'applicazione:** **Nessuna**. Perché: la chiave la usa solo il nostro server su Vercel, che non ha un indirizzo IP fisso; la chiave non arriva mai al telefono dell'utente. Il rischio è coperto dalla restrizione qui sotto e dal tetto giornaliero (Parte 5);
    - **Restrizioni API:** **Limita chiave** → spunta **solo Places API (New)**.
16. **Salva**. Le modifiche possono metterci qualche minuto ad attivarsi.
17. Clicca **Mostra chiave** e tienila pronta per la Parte 6 (puoi rivederla quando vuoi da questa pagina).

Cosa dovresti vedere: nella pagina Credenziali la chiave `vercel-preview-places` con un'icona verde e, alla voce API, "Places API (New)".

## Parte 5 - I tetti sui costi

### 5a. Il tetto giornaliero (ferma davvero la spesa)

18. Menu ☰ → **API e servizi** → **API e servizi abilitati** → **Places API (New)** → scheda **Quote e limiti di sistema** (Quotas & System Limits).
19. Nel filtro scrivi `per day` (al giorno). Vedrai una riga per ogni metodo. Ci servono due metodi:
    - quello della ricerca nei dintorni (**SearchNearby** / "Nearby Search");
    - quello dei dettagli di un posto (**GetPlace** / "Place Details"), usato quando l'utente chiede il nome di un posto nella cronologia.
20. Per ciascuno dei due: spunta la riga → **Modifica quota** (Edit quota) → **300** al giorno → **Invia**.
21. Lascia gli altri metodi come sono: non li usiamo.

Perché 300: durante il beta chiuso ogni "Now" fa una sola ricerca. 300 al giorno sono molte più di quelle che faranno i primi tester, e mettono un tetto alla spesa giornaliera anche nel caso peggiore. Il contatore riparte ogni giorno a mezzanotte, ora della California (le 9 del mattino in Italia). Quando il tetto viene raggiunto, Now risponde con un errore e **non scala il credito**.

### 5b. L'avviso di budget (avvisa, non blocca)

22. Menu ☰ → **Fatturazione** → **Budget e avvisi** (Budgets & alerts) → **Crea budget**.
23. Compila:
    - **Nome:** `tripsolvy-places-mensile`;
    - **Ambito:** progetto `tripsolvy`, tutti i servizi;
    - **Periodo:** mensile;
    - **Importo:** **50 EUR** (importo specificato);
    - **Soglie:** 50%, 90% e 100% della spesa effettiva;
    - **Notifiche:** email agli amministratori della fatturazione (cioè tu).
24. **Fine**.

Perché 50 euro: il tetto complessivo deciso è 150 euro al mese per AI + Google + meteo (D6), e l'app lo fa rispettare da sola. Questo avviso di Google è una seconda rete, indipendente dall'app.

## Parte 6 - Salvare la chiave su Vercel (solo Preview)

25. Apri <https://vercel.com> → progetto **tripsolvy** → **Settings** → **Environment Variables** → **Add New**:
    - **Key:** `GOOGLE_PLACES_API_KEY` (esattamente così);
    - **Value:** incolla la chiave `vercel-preview-places`;
    - **Environments:** **solo Preview**;
    - **Sensitive:** acceso, se c'è.
26. **Save**. Per ora l'app non la usa ancora: la userà il codice del Blocco C. Salvarla adesso ci evita un passaggio dopo.
27. Dimmi "chiave Google salvata".

---

## Domande frequenti

- **Quanto costa?** Google applica un prezzo per richiesta che dipende dai campi chiesti, con una quota gratuita mensile per ogni tipo di richiesta. Il prezzo esatto della nostra ricerca lo verifico io all'inizio del Blocco C e lo scrivo nel codice con la data; l'app lo conta nel tetto di 150 euro.
- **Dove vedo la spesa?** **Fatturazione** → **Report**, filtrando per il progetto `tripsolvy`.
- **La chiave è finita in un posto sbagliato?** **Credenziali** → la chiave → **Ruota chiave** (o **Elimina**), poi rimetti quella nuova su Vercel (Parte 6).
- **Serve una chiave di produzione?** Sì, ma più avanti (Blocco E): la creeremo con lo stesso schema.

## Fonti (controllate il 2026-12-09)

- Configurare la Places API (New): <https://developers.google.com/maps/documentation/places/web-service/get-api-key>
- Gestire i costi (tetti giornalieri e budget): <https://developers.google.com/maps/billing-and-pricing/manage-costs>
- Sicurezza delle chiavi: <https://developers.google.com/maps/api-security-best-practices>
- Monitoraggio e quote della Places API (New): <https://developers.google.com/maps/documentation/places/web-service/report-monitor>

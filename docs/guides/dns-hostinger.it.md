# Guida: collegare il dominio `tripsolvy.com` a Vercel (DNS su Hostinger)

Questa guida ti accompagna nel far aprire il sito all'indirizzo `https://tripsolvy.com`, invece di `tripsolvy.vercel.app`.
Non serve saper programmare: segui i numeri e controlla che quello che vedi corrisponda a quello che è scritto.

Tempo stimato: 20-30 minuti, più l'attesa perché i nuovi indirizzi si diffondano su internet (di solito pochi minuti, al massimo 24 ore).

**Cosa otterrai**

- `https://tripsolvy.com` che mostra il sito, con il lucchetto (HTTPS) attivo.
- `https://www.tripsolvy.com` che porta automaticamente a `https://tripsolvy.com`.
- La casella `infots@tripsolvy.com` che continua a funzionare come prima.

**Quando farla:** solo dopo l'ok del legale (passo 1 di `go-live-checklist.it.md`, fatto). Vercel Pro è rimandato (decisione D36): il dominio si collega anche con il piano Hobby. Collegare il dominio rende il sito pubblico su `tripsolvy.com`.

**Cosa ti serve**

- L'accesso al pannello **Hostinger** (hPanel) del dominio `tripsolvy.com`.
- L'accesso a **Vercel**, progetto `tripsolvy`.

> **Regola d'oro: in Hostinger si aggiunge, non si cancella.**
> Il dominio ha già dei record che fanno funzionare la posta (`infots@tripsolvy.com`).
> **Non cancellare e non modificare mai i record di tipo `MX`** (e nemmeno i record `TXT` che parlano di posta, per esempio quelli che iniziano con `v=spf1`, `v=DKIM1` o `v=DMARC1`).
> L'**unica eccezione** è descritta nel passo 3.3: i record che fanno aprire la pagina "in costruzione" di Hostinger.

> **Importante:** i valori dei record (soprattutto l'indirizzo numerico del record `A` e l'indirizzo del record `CNAME`) cambiano da progetto a progetto.
> In questa guida trovi dei valori "tipici" solo come esempio. **Copia sempre i valori dalla schermata di Vercel**, non da qui.
> In questa guida non c'è nessun segreto da inserire: i valori DNS sono pubblici.

---

## Prima di iniziare: quale indirizzo è quello "principale"?

Un sito può avere due indirizzi: quello "nudo" (`tripsolvy.com`, detto *apex*) e quello con `www` (`www.tripsolvy.com`). Uno dei due è il principale, l'altro rimanda al principale.

- **Cosa consiglia Vercel:** il principale è `www`, e `tripsolvy.com` rimanda a `www`. Il motivo è tecnico: con `www` Vercel può guidare meglio il traffico (più affidabilità e velocità).
- **Cosa scegliamo noi:** il principale è **`tripsolvy.com`** (senza `www`), e `www.tripsolvy.com` rimanda lì.
- **Perché scostarci dal consiglio:** tutto il resto del progetto usa già `tripsolvy.com`: l'indirizzo delle email (`infots@tripsolvy.com`), i testi legali e il valore `NEXT_PUBLIC_SITE_URL` che il sito usa per i link per i motori di ricerca. Vercel dice espressamente che usare l'indirizzo nudo come principale è supportato e funziona bene (con il record `A`); la differenza è piccola per un sito come il nostro.

Se un giorno vorremo seguire il consiglio di Vercel, basterà invertire il rimando e cambiare `NEXT_PUBLIC_SITE_URL`.

---

## Parte 1 - Aggiungere il dominio su Vercel

1. Apri <https://vercel.com>, accedi e scegli il progetto **tripsolvy** dalla dashboard.
2. Nella barra a sinistra clicca **Settings**, poi **Domains**.
3. Clicca **Add Existing**.
4. Scrivi `tripsolvy.com` e conferma.
5. Vercel ti propone di aggiungere anche la versione `www`: accetta (aggiungi `www.tripsolvy.com`).
6. Vercel ora mostra le due righe con l'avviso **Invalid Configuration** (o simile): è normale, mancano ancora i record su Hostinger. Sotto ogni dominio vedrai le istruzioni con **Type**, **Name** e **Value**.

Cosa dovresti vedere: due domini, `tripsolvy.com` e `www.tripsolvy.com`, ciascuno con un riquadro che indica il record DNS da inserire.

### Prendi nota dei due record

Dalla schermata di Vercel copia questi due valori in un blocco note. Non sono segreti: puoi anche incollarli nella chat con me, così li controllo.

| Dominio | Tipo | Nome | Valore |
| --- | --- | --- | --- |
| `tripsolvy.com` | `A` | `@` (oppure vuoto) | quello mostrato da Vercel, per esempio `76.76.21.21` o `216.198.79.1` |
| `www.tripsolvy.com` | `CNAME` | `www` | quello mostrato da Vercel, per esempio `d1d4fc829fe7bc7c.vercel-dns-017.com.` |

I valori nella colonna "Valore" sono **solo esempi** presi dalla documentazione di Vercel: il tuo può essere diverso. Vercel avverte che usare un valore copiato da un altro progetto o da una vecchia guida può lasciare il dominio in stato "Invalid Configuration".
Nel valore del `CNAME` c'è un **punto finale**: copialo anche quello, esattamente com'è.

---

## Parte 2 - Aprire la zona DNS su Hostinger

1. Apri <https://hpanel.hostinger.com> e accedi.
2. Nella barra a sinistra clicca **Domains** (Domini).
3. Clicca **Manage** (Gestisci) accanto a `tripsolvy.com`.
4. Nella barra a sinistra del dominio clicca **DNS / Nameservers**.
5. Si apre la scheda **DNS records** (Record DNS): sotto c'è l'elenco dei record esistenti, sopra il modulo **Manage DNS records** per aggiungerne.

Cosa dovresti vedere: un elenco con i record attuali, tra cui dei record `MX` (la posta) e probabilmente dei record `A` e `CNAME` (la pagina provvisoria di Hostinger).

**Prima di toccare qualsiasi cosa: fai uno screenshot dell'elenco completo** e conservalo. Se qualcosa va storto, con lo screenshot si ripristina tutto.

---

## Parte 3 - Inserire i record del sito

### 3.1 - Capire cosa c'è già

Oggi, se apri `https://tripsolvy.com`, Hostinger mostra una pagina del tipo "Parked Domain name on Hostinger DNS system" (dominio parcheggiato): è la pagina provvisoria. Quei record vanno sostituiti con quelli di Vercel.

Guarda l'elenco e cerca:

- un record di tipo **`A`** con nome **`@`** (cioè `tripsolvy.com`). Se c'è, probabilmente punta alla pagina "in costruzione" (parcheggio) di Hostinger;
- un record di tipo **`CNAME`** con nome **`www`**. Se c'è, probabilmente punta a `tripsolvy.com` o a un indirizzo di Hostinger.

Un dominio non può avere due record `A` sull'indirizzo nudo che puntano a posti diversi, né un `CNAME` insieme ad altri record sullo stesso nome: i vecchi record vanno **sostituiti**, non affiancati. Anche Vercel indica di togliere gli altri record `A` o `AAAA` dell'indirizzo nudo prima di aggiungere quello nuovo (modificare la riga esistente fa lo stesso effetto).

### 3.2 - Il record `A` per `tripsolvy.com`

1. Se esiste già un record `A` con nome `@` che punta a Hostinger: clicca l'icona **matita** (modifica) su quella riga. Cambia solo il valore (**Points to** / Value) con l'indirizzo copiato da Vercel e clicca **Update**.
2. Se non esiste, nel modulo **Manage DNS records** scegli:
   - **Type:** `A`
   - **Name:** `@` (se Hostinger non accetta `@`, lascia il campo vuoto o scrivi `tripsolvy.com`, come ti indica il modulo)
   - **Points to / Value:** l'indirizzo copiato da Vercel
   - **TTL:** lascia quello proposto (di solito 14400)
   e clicca **Add Record**.
3. Se esistono anche record **`AAAA`** con nome `@`, mandami lo screenshot prima di continuare: Vercel non supporta ancora IPv6 e un `AAAA` che punta altrove può far aprire il posto sbagliato.

### 3.3 - Il record `CNAME` per `www`

1. Se esiste già un record `CNAME` con nome `www`: clicca la **matita**, cambia il **Target** con il valore copiato da Vercel (compreso il punto finale) e clicca **Update**.
2. Se non esiste, nel modulo scegli:
   - **Type:** `CNAME`
   - **Name:** `www`
   - **Target:** il valore copiato da Vercel
   - **TTL:** lascia quello proposto
   e clicca **Add Record**.

> **Eccezione alla regola d'oro.** In questa parte sostituisci (con la matita) solo i record `A` per `@` e `CNAME` per `www` che fanno aprire la pagina provvisoria di Hostinger: sono quelli che devono puntare a Vercel.
> Non c'è bisogno di cancellare niente: modificare il valore basta.
> **Se hai un dubbio su un record, non toccarlo e mandami lo screenshot.**

### 3.4 - Controllo

Rileggi l'elenco: i record `MX` devono essere **identici** a quelli dello screenshot iniziale. Se manca o è cambiato un `MX`, fermati e scrivimi subito.

Cosa dovresti vedere: l'elenco di prima, con in più (o modificati) solo il record `A` per `@` e il `CNAME` per `www`.

---

## Parte 4 - Aspettare e controllare

1. Torna su Vercel: progetto **tripsolvy** → **Settings** → **Domains**. Ricarica la pagina ogni tanto.
2. Quando i record sono stati letti, i due domini passano da **Invalid Configuration** a uno stato valido (di solito con un segno di spunta verde). Vercel prepara da solo anche il certificato HTTPS.

Quanto ci vuole: Hostinger scrive "fino a 24 ore", ma per i record `A` e `CNAME` di solito bastano pochi minuti. Se dopo qualche ora vedi ancora "Invalid Configuration", guarda "Se qualcosa va storto".

### Controllo da PowerShell (facoltativo)

Apri **PowerShell** e scrivi:

```powershell
Resolve-DnsName tripsolvy.com -Type A
Resolve-DnsName www.tripsolvy.com -Type CNAME
```

Il primo deve mostrare l'indirizzo che hai copiato da Vercel; il secondo deve mostrare il valore del `CNAME`.
Se preferisci un sito web, apri <https://dns.google/> e cerca `tripsolvy.com` (tipo `A`) e `www.tripsolvy.com` (tipo `CNAME`), come suggerisce Vercel.

Cosa dovresti vedere: gli stessi valori che hai inserito. Se vedi ancora il vecchio valore di Hostinger, aspetta e ripeti più tardi: i vecchi valori restano in memoria per un po' (cache).

---

## Parte 5 - Far andare `www` su `tripsolvy.com`

1. Su Vercel: **Settings** → **Domains**.
2. Sulla riga `www.tripsolvy.com` clicca **Edit**.
3. Nel menu **Redirect to** scegli `tripsolvy.com` e salva.
4. Controlla che `tripsolvy.com` **non** abbia nessun rimando (deve essere lui il principale).

Cosa dovresti vedere: `www.tripsolvy.com` indicato come rimando verso `tripsolvy.com`.

Prova: apri `https://www.tripsolvy.com` nel browser. L'indirizzo deve cambiare in `https://tripsolvy.com` e mostrare il sito, con il lucchetto.

---

## Parte 6 - Dire al sito il suo nuovo indirizzo (NEXT_PUBLIC_SITE_URL) e rifare il deploy

Il sito usa `NEXT_PUBLIC_SITE_URL` per i link assoluti (mappa del sito, indirizzi canonici per i motori di ricerca). Va aggiornato **solo quando il dominio funziona** (Parte 4 e 5 riuscite).

1. In Vercel: progetto `tripsolvy` → **Settings** → **Environment Variables**.
2. Trova `NEXT_PUBLIC_SITE_URL`. Se compare una sola volta con **Production** e **Preview**, modificala:
   - clicca i tre puntini **⋯** → **Edit**;
   - togli la spunta da **Preview** (deve restare solo **Production**);
   - **Value:** `https://tripsolvy.com` (senza `/` finale);
   - salva.
3. Aggiungi una nuova variabile con lo stesso nome per le anteprime: **Key** `NEXT_PUBLIC_SITE_URL`, **Value** `https://tripsolvy.vercel.app`, **Environments** solo **Preview**. (Così le anteprime continuano a costruirsi.)
4. Vai in **Deployments**, apri il menu **⋯** dell'ultimo deploy di **Production** e scegli **Redeploy**. Le modifiche alle variabili valgono solo per i deploy nuovi.
5. Quando il deploy è **Ready**, apri `https://tripsolvy.com/api/health`: deve rispondere `{"status":"ok","commit":"…"}`.

Se la tabella delle variabili ti sembra diversa da questa descrizione, non indovinare: scrivimi cosa vedi.

Cosa dovresti vedere: il sito su `https://tripsolvy.com`, con la lingua giusta in base al browser, e `/api/health` che risponde "ok".

---

## Se qualcosa va storto

**Vercel mostra "Invalid Configuration" dopo parecchie ore**
Confronta, riga per riga, i valori su Hostinger con quelli su Vercel (maiuscole, punto finale del `CNAME`, nessuno spazio). Verifica che sull'indirizzo nudo non ci sia un altro record `A` con un indirizzo diverso. Poi su Vercel ricarica la pagina dei domini.

**Il sito mostra ancora la pagina "in costruzione" di Hostinger**
Il vecchio valore è ancora in memoria (cache) o il record `A`/`CNAME` non è stato sostituito. Controlla l'elenco su Hostinger e riprova dopo un'ora. Prova anche da un altro dispositivo con la rete mobile.

**Non ricevo più le email su `infots@tripsolvy.com`**
Non hai toccato altro che `A` e `CNAME`? Confronta i record `MX` con lo screenshot iniziale: devono essere uguali. Scrivimi subito, con lo screenshot.

**Hostinger non mi lascia aggiungere il record (dice che esiste già un conflitto)**
Vuol dire che c'è già un record dello stesso tipo/nome: modificalo con la matita invece di aggiungerne un secondo.

**Errore del browser sul certificato (HTTPS) subito dopo la configurazione**
Vercel crea il certificato appena trova i record giusti: aspetta qualche minuto e ricarica. Se dopo un'ora persiste, scrivimi.

**Non trovo un pulsante o un menu**
Fai uno screenshot e mandamelo: le schermate di Vercel e Hostinger cambiano spesso.

---

## Riepilogo da spuntare

- [ ] Parte 1 - `tripsolvy.com` e `www.tripsolvy.com` aggiunti su Vercel
- [ ] Parte 2 - Screenshot dell'elenco DNS di Hostinger conservato
- [ ] Parte 3 - Record `A` per `@` e `CNAME` per `www` impostati con i valori di Vercel; `MX` intatti
- [ ] Parte 4 - Vercel mostra entrambi i domini come configurati; HTTPS attivo
- [ ] Parte 5 - `www` rimanda a `tripsolvy.com`
- [ ] Parte 6 - `NEXT_PUBLIC_SITE_URL` (Production) = `https://tripsolvy.com`, redeploy fatto, `/api/health` ok

## Fonti ufficiali usate per scrivere questa guida

- Aggiungere un dominio su Vercel (percorso nel menu, record `A` e `CNAME`): <https://vercel.com/docs/domains/working-with-domains/add-a-domain>
- Rimandi tra `www` e dominio nudo (percorso **Edit** → **Redirect to**, consiglio di Vercel): <https://vercel.com/docs/domains/working-with-domains/deploying-and-redirecting>
- Problemi comuni sui domini (valori `A` che variano da progetto, `76.76.21.21` / `216.198.79.1`, tempi di diffusione, controlli con `dig`): <https://vercel.com/docs/domains/troubleshooting>
- Apex e sottodomini, `www` consigliato: <https://vercel.com/docs/domains/working-with-domains>
- Gestire i record DNS su Hostinger (percorso **Domains** → **DNS / Nameservers**, modulo, matita, "fino a 24 ore"): <https://www.hostinger.com/support/1583249-how-to-manage-dns-records-at-hostinger/>
- Controllo dei record DNS con un sito web (suggerito da Vercel): <https://dns.google/>

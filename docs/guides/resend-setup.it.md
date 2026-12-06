# Guida: verificare il dominio email su Resend (SPF, DKIM, DMARC su Hostinger)

Questa guida ti accompagna nel far sì che le email di conferma della lista d'attesa partano da `infots@tripsolvy.com` e arrivino nella posta in arrivo (non nello spam).
Non serve saper programmare: segui i numeri e controlla che quello che vedi corrisponda a quello che è scritto.

Tempo stimato: 20 minuti, più l'attesa per la verifica (di solito circa 15 minuti, a volte fino a 72 ore).

**Cosa otterrai**

- Il dominio `tripsolvy.com` su Resend con stato **Verified**.
- Un record **DMARC** che ci permette di vedere chi invia email a nome nostro, senza rischiare di bloccare quelle vere.
- La casella `infots@tripsolvy.com` di Hostinger che continua a funzionare come prima.

**Cosa ti serve**

- L'accesso a **Resend** (<https://resend.com>) e al pannello **Hostinger** (hPanel) del dominio.
- Aver già aggiunto il dominio su Resend (Parte 3a della guida della lista d'attesa). Se non l'hai fatto, o non sai se è fatto, parti dalla Parte 1.

> **Regola d'oro: in Hostinger si aggiunge, non si cancella.**
> **Non cancellare e non modificare i record `MX` esistenti** (sono quelli della tua casella di posta) e non toccare l'eventuale record `TXT` che inizia con `v=spf1` sul nome principale (`@`): di solito è lo SPF della posta di Hostinger.
> I record di Resend si **aggiungono**, con nomi diversi (`send` e `resend._domainkey`), quindi non c'è conflitto.

> **Importante:** copia i valori sempre dalla scheda **Records** di Resend. I valori di esempio in questa guida servono solo a capire che cosa stai guardando.
> Nessun valore di questa guida è segreto, ma non incollare mai in chat la chiave `RESEND_API_KEY`.

---

## Parte 1 - Guardare a che punto è il dominio su Resend

1. Apri <https://resend.com/domains> (oppure nel menu a sinistra clicca **Domains**).
2. Cerca `tripsolvy.com` nell'elenco.
3. Guarda lo stato accanto al nome:
   - **Verified**: è già tutto a posto. Passa alla Parte 3 (DMARC).
   - Qualsiasi altro stato (per esempio in attesa o fallito): clicca il dominio e apri la scheda **Records**. Vai alla Parte 2.
4. Se `tripsolvy.com` **non c'è** nell'elenco: clicca **Add Domain**, scrivi `tripsolvy.com`, scegli come regione **eu-west-1 (Ireland)** e lascia il Return-Path proposto (`send`, cioè `send.tripsolvy.com`). Poi vai alla Parte 2. La regione non si cambia dopo: per cambiarla bisogna cancellare il dominio e rifarlo.

Cosa dovresti vedere: la scheda **Records** con un elenco di record DNS, di solito tre (due di tipo `TXT` e uno di tipo `MX`).

Una nota sulla regione: scegliere eu-west-1 fa partire le email da server in Irlanda. Resend però conserva i dati dell'account, i registri (log) e le informazioni sulle email inviate **negli Stati Uniti**, qualunque sia la regione di invio. Lo diciamo con onestà anche nell'informativa privacy.

---

## Parte 2 - Aggiungere i record di Resend su Hostinger

I tre record dicono ai programmi di posta che le email partite da Resend sono davvero nostre.

### 2.1 - Apri la zona DNS su Hostinger

1. Apri <https://hpanel.hostinger.com> e accedi.
2. Clicca **Domains** (Domini) → **Manage** accanto a `tripsolvy.com` → **DNS / Nameservers** nella barra a sinistra.
3. **Fai uno screenshot dell'elenco dei record esistenti** e conservalo. Se qualcosa va storto, con lo screenshot si ripristina tutto.

### 2.2 - Aggiungi i tre record

Per ogni riga della scheda **Records** di Resend, nel modulo **Manage DNS records** di Hostinger scegli lo stesso **Type** e incolla **Name** e **Value** di Resend.

Come devono apparire (i valori lunghi li copi da Resend; quelli di esempio sono indicativi):

| Tipo | Name (su Hostinger) | Valore | Priorità |
| --- | --- | --- | --- |
| `MX` | `send` | quello di Resend (un indirizzo di Amazon SES per la regione scelta) | `10` |
| `TXT` | `send` | quello di Resend, per esempio `v=spf1 include:amazonses.com ~all` | - |
| `TXT` | `resend._domainkey` | quello di Resend (una stringa lunga che inizia con `p=`) | - |

Regole:

1. **Scrivi il nome senza il dominio.** Se Resend mostra `send.tripsolvy.com`, tu scrivi solo `send`; se mostra `resend._domainkey.tripsolvy.com`, scrivi solo `resend._domainkey`. Hostinger aggiunge da solo `.tripsolvy.com`.
2. **Il valore va copiato intero**, senza spazi in più prima o dopo. Se Hostinger lo richiede, tieni le virgolette come le mostra Resend; se Hostinger le aggiunge da solo, non raddoppiarle.
3. **Priorità dell'`MX`:** usa quella indicata da Resend (di solito `10`). Se `10` è già usata da un altro `MX` con lo stesso nome, usa `20` o `30`.
4. **TTL:** lascia quello proposto da Hostinger.
5. Clicca **Add Record** dopo ogni riga.

**Perché non c'è conflitto con la tua casella email.** Lo SPF di Resend sta sul nome `send` (cioè `send.tripsolvy.com`), mentre l'eventuale SPF della posta di Hostinger sta sul nome principale (`tripsolvy.com`), non su `send`. Sono due nomi diversi. **Non devono mai esistere due record SPF sullo stesso nome**: se un giorno ti fosse chiesto di "aggiungere un SPF" sul nome principale, scrivimi prima.

Cosa dovresti vedere: nell'elenco di Hostinger, accanto ai record di prima (invariati), tre record nuovi: `MX` e `TXT` con nome `send`, e `TXT` con nome `resend._domainkey`.

### 2.3 - Chiedi a Resend di verificare

1. Torna su Resend → **Domains** → `tripsolvy.com` → scheda **Records**.
2. Clicca il pulsante di verifica (**Verify DNS Records** o simile).
3. Aspetta. Resend scrive che la verifica spesso finisce entro circa 15 minuti; la diffusione dei record può richiedere fino a 72 ore.
4. Se dopo 72 ore lo stato non cambia, clicca **Restart verification** e riprova.

Cosa dovresti vedere: lo stato **Verified** accanto a `tripsolvy.com`, e i tre record con un segno di spunta verde.

Se vuoi controllare con uno strumento esterno che i record siano visibili a tutti, Resend suggerisce <https://dns.email>.

---

## Parte 3 - Aggiungere il record DMARC

Il DMARC dice ai programmi di posta cosa fare con le email che dicono di essere nostre ma non superano i controlli. Si parte con la politica più morbida, `p=none` ("osserva soltanto, non bloccare"), così non si rischia di perdere email vere. I rapporti arrivano sulla casella `infots@tripsolvy.com`.

**Prima di aggiungerlo, controlla se esiste già:** nell'elenco di Hostinger cerca un record `TXT` con nome `_dmarc`.

- **Se non esiste:** aggiungilo come descritto qui sotto.
- **Se esiste già** (può averlo messo Hostinger): **non aggiungere un secondo**, ce ne può essere uno solo. Fai uno screenshot e mandamelo: decidiamo insieme se modificarlo.

Per aggiungerlo, nel modulo **Manage DNS records** di Hostinger:

- **Type:** `TXT`
- **Name:** `_dmarc`
- **Value:** (incolla questa riga intera)

  ```text
  v=DMARC1; p=none; rua=mailto:infots@tripsolvy.com;
  ```

- **TTL:** lascia quello proposto.
- Clicca **Add Record**.

Cosa dovresti vedere: un nuovo record `TXT` con nome `_dmarc`.

**Cosa succede dopo.** Nei giorni successivi arriveranno sulla casella `infots@tripsolvy.com` dei messaggi con un allegato `.xml` (rapporti aggregati). Sono rapporti per macchine: non serve aprirli, ma tienili per eventuali controlli. Non rispondere e non spaventarti se sono tanti.

**Passare più avanti a una politica più severa (con calma, non adesso).** Resend consiglia questi passi:

1. Inizia con `p=none` (come sopra).
2. Prova: manda email da tutti i servizi che usano `tripsolvy.com` (per ora Resend e la casella Hostinger) e controlla che l'intestazione dell'email ricevuta dica `dmarc=pass`.
3. Quando passa ovunque, si può passare a `p=quarantine` (le email sospette vanno nello spam).
4. Solo quando siamo sicuri che tutte le email vere passano, si può passare a `p=reject`.

Mentre si stringe la politica si lascia sempre la parte `rua=...`, per accorgersi di eventuali problemi. **Il cambio lo facciamo insieme: non cambiare `p=none` da solo.**

---

## Parte 4 - Prova rapida di invio

Quando Resend mostra **Verified** e il sito di produzione ha le variabili impostate, la prova vera si fa con la lista d'attesa, nella "prova finale" della lista di controllo di lancio (`go-live-checklist.it.md`): iscrizione con un indirizzo vero, email in arrivo nella posta in arrivo, link di conferma funzionante.

---

## Se qualcosa va storto

**Resend continua a dire che i record non sono verificati**
Confronta, riga per riga, Name e Value su Hostinger con la scheda **Records** di Resend: di solito l'errore è un nome scritto per intero (`send.tripsolvy.com` invece di `send`) oppure uno spazio in più. Poi riprova la verifica.

**Hostinger non accetta il record (dice che esiste già)**
Esiste già un record con lo stesso tipo e nome (per esempio un `MX` con nome `send` o un `_dmarc`). Fai uno screenshot e mandamelo, non cancellare niente.

**Le email di conferma finiscono nello spam**
Controlla che Resend mostri **Verified** e che il record DMARC non sia `p=reject`. Se il problema resta, mandami l'intestazione completa dell'email (senza link con `token=`).

**Non ricevo più la posta su `infots@tripsolvy.com`**
Confronta i record `MX` con lo screenshot iniziale: quelli con nome `@` non devono essere cambiati. Scrivimi subito, con lo screenshot.

**Non trovo un pulsante o un menu**
Fai uno screenshot e mandamelo: le schermate di Resend e Hostinger cambiano spesso.

---

## Riepilogo da spuntare

- [ ] Parte 1 - Dominio `tripsolvy.com` presente su Resend, regione eu-west-1
- [ ] Parte 2 - I tre record (`MX` e `TXT` su `send`, `TXT` su `resend._domainkey`) aggiunti su Hostinger; screenshot iniziale conservato
- [ ] Parte 2.3 - Stato **Verified** su Resend
- [ ] Parte 3 - Record `TXT` `_dmarc` con `p=none` aggiunto (o già esistente e controllato con me)

## Fonti ufficiali usate per scrivere questa guida

- Aggiungere un dominio su Resend (regione, Return-Path `send`, verifica entro 15 minuti, fino a 72 ore, **Restart verification**, <https://dns.email>): <https://resend.com/docs/add-a-domain.md>
- Introduzione ai domini di Resend: <https://resend.com/docs/dashboard/domains/introduction>
- Regioni (dati dell'account e registri negli Stati Uniti qualunque sia la regione): <https://resend.com/docs/dashboard/domains/regions>
- DMARC (nome `_dmarc`, `p=none`, `rua`, passaggi verso `quarantine` e `reject`): <https://resend.com/docs/dashboard/domains/dmarc.md>
- Resend con Hostinger (nomi `send` e `resend._domainkey`, priorità `10`, nome senza il dominio): <https://resend.com/docs/knowledge-base/hostinger>
- Gestire i record DNS su Hostinger (**Domains** → **DNS / Nameservers**): <https://www.hostinger.com/support/1583249-how-to-manage-dns-records-at-hostinger/>

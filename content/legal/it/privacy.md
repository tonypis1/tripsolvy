# Informativa privacy

Ultimo aggiornamento: {lastUpdated}

Questa informativa spiega quali dati personali raccoglie {brand} su questo sito, perché, per quanto tempo e chi ci aiuta a trattarli. Per ora il sito presenta soltanto l'app e gestisce la lista d'attesa per la beta: non ci sono ancora account, pagamenti o funzioni dell'app. Quando arriveranno, aggiorneremo questa informativa prima che siano attivi.

## Chi è responsabile dei tuoi dati

{brand} è un servizio gestito da {controllerName}, titolare del trattamento descritto qui. Per qualsiasi domanda su questa informativa puoi scrivere al titolare a {contactEmail}.

{brand} non è ancora una società. Quando la società sarà costituita, diventerà lei il titolare del trattamento: aggiorneremo questa informativa e lo comunicheremo via email a tutte le persone iscritte alla lista d'attesa.

## Cosa raccogliamo e perché

### Quando ti iscrivi alla lista d'attesa

- **Cosa:** il tuo indirizzo email; la lingua della pagina da cui ti sei iscritto; se vuoi, la prossima città che pensi di visitare e con chi viaggi (solo se li scegli); la versione del testo di consenso che hai accettato; le date di iscrizione, di conferma e delle email che ti abbiamo inviato (con un contatore che limita quante te ne mandiamo); un'impronta (hash) del codice contenuto nei link che ti inviamo via email: il link di conferma smette di funzionare dopo 48 ore, mentre quello per lasciare la lista funziona finché sei iscritto.
- **Perché:** per verificare che l'indirizzo sia davvero tuo (doppia conferma), per invitarti alla beta e per avvisarti quando l'app sarà disponibile. Le due risposte facoltative ci aiutano a invitare un gruppo di tester vario. Non usiamo i tuoi dati per nient'altro e non li vendiamo mai.
- **Base giuridica:** il tuo consenso (art. 6, par. 1, lett. a) GDPR), che dai spuntando la casella del modulo. Puoi revocarlo in qualsiasi momento con il link presente in ogni email o scrivendo a {contactEmail}.

### Per proteggere il modulo dagli abusi

- **Cosa:** finché la tua iscrizione attende la conferma, conserviamo un hash con chiave segreta (HMAC) del tuo indirizzo IP, mai l'indirizzo IP in chiaro; lo cancelliamo appena confermi. Per limitare i tentativi ripetuti usiamo anche dei contatori di breve durata, legati a un hash del tuo indirizzo IP e del tuo indirizzo email, che scadono dopo circa 20 minuti.
- **Perché:** per bloccare iscrizioni automatiche o ripetute e mantenere il servizio sicuro.
- **Base giuridica:** il nostro legittimo interesse a mantenere sicuri il sito e la lista d'attesa (art. 6, par. 1, lett. f) GDPR).

### Hosting e log tecnici

- **Cosa:** come per ogni sito, il nostro fornitore di hosting tratta il tuo indirizzo IP, la pagina richiesta, data e ora e il tipo di browser per mostrarti la pagina, e conserva i log tecnici per un breve periodo.
- **Perché:** per mostrarti il sito, farlo funzionare e analizzare errori o attacchi.
- **Base giuridica:** il nostro legittimo interesse a gestire un sito sicuro e funzionante (art. 6, par. 1, lett. f) GDPR).

### Statistiche d'uso, solo se accetti

- **Cosa:** solo se accetti le statistiche nel banner dei cookie, contiamo le visite e alcune azioni con PostHog: home page vista, modulo della lista d'attesa inviato, iscrizione confermata, pulsanti cliccati, lingua cambiata, prezzi visti, domanda delle FAQ aperta. PostHog assegna al tuo browser un identificativo casuale e riceve l'indirizzo della pagina, il tipo di browser e di dispositivo e, come per qualsiasi richiesta web, il tuo indirizzo IP, da cui può ricavare una posizione approssimativa. Non inviamo mai la tua email né quello che scrivi nei moduli: il tracciamento automatico dei clic e la registrazione delle sessioni sono disattivati, e il codice del link di conferma viene tolto dagli indirizzi delle pagine prima di qualsiasi invio.
- **Perché:** per capire quali pagine sono utili a chi visita il sito e migliorarlo.
- **Base giuridica:** il tuo consenso (art. 6, par. 1, lett. a) GDPR e art. 122 del Codice privacy). Senza consenso lo strumento di statistica non viene nemmeno caricato. Puoi cambiare scelta in qualsiasi momento da "Impostazioni cookie", in fondo a ogni pagina.

### Quando ci scrivi

- **Cosa:** il tuo indirizzo email, il contenuto del messaggio e la nostra risposta.
- **Perché:** per risponderti.
- **Base giuridica:** il nostro legittimo interesse a rispondere a chi ci contatta (art. 6, par. 1, lett. f) GDPR).

Per navigare sul sito non devi darci alcun dato personale. Senza un indirizzo email, però, non possiamo iscriverti alla lista d'attesa.

## Per quanto tempo li conserviamo

- **Iscrizioni non confermate:** cancellate in automatico 7 giorni dopo l'iscrizione.
- **Hash dell'indirizzo IP:** cancellato quando confermi, oppure insieme all'iscrizione non confermata dopo 7 giorni.
- **Iscrizioni confermate:** conservate finché non lasci la lista o fino alla fine della selezione dei tester della beta, se avviene prima.
- **Quando lasci la lista:** cancelliamo il tuo indirizzo email e le tue risposte. Conserviamo solo un'impronta non reversibile (hash SHA-256) dell'indirizzo, per non scriverti più, a meno che l'indirizzo non venga iscritto di nuovo. Se ti iscrivi di nuovo e confermi, l'impronta viene eliminata.
- **Contatori contro gli abusi:** circa 20 minuti.
- **Statistiche d'uso:** fino a 12 mesi.
- **Log tecnici:** per il breve periodo stabilito dal fornitore di hosting.
- **Email che ci invii:** per il tempo necessario a gestire la tua richiesta.

## Chi tratta i dati per nostro conto

Usiamo questi fornitori (responsabili del trattamento), ciascuno vincolato da un accordo sul trattamento dei dati:

| Fornitore                     | Cosa fa per noi                                       | Dove si trovano i dati                                                                                                                           |
| ----------------------------- | ----------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------ |
| Vercel Inc.                   | Ospita il sito ed esegue il suo codice lato server    | Il codice lato server gira a Francoforte (Germania); Vercel è una società statunitense e può trattare alcuni dati, come i log, negli Stati Uniti |
| Neon (Databricks, Inc.)       | Database che conserva la lista d'attesa               | Francoforte (Germania, AWS eu-central-1)                                                                                                         |
| Resend (Plus Five Five, Inc.) | Invia le email di conferma e della lista d'attesa     | Le email partono dall'Irlanda (eu-west-1); Resend conserva i dati dell'account e i log delle email negli Stati Uniti                             |
| Upstash, Inc.                 | Conserva i contatori di breve durata contro gli abusi | Regione UE                                                                                                                                       |
| PostHog, Inc.                 | Statistiche d'uso, solo dopo il tuo consenso          | PostHog EU Cloud, Francoforte (Germania)                                                                                                         |
| Hostinger International Ltd.  | Ospita la nostra casella {contactEmail}               | Data center nell'UE (Francia o Germania)                                                                                                         |

## Trasferimenti fuori dall'Unione europea

Diversi nostri fornitori sono società statunitensi: Vercel, Resend, Neon (Databricks), Upstash e PostHog. Due di loro conservano una parte dei tuoi dati negli Stati Uniti: Vercel (per esempio i log tecnici) e Resend (dati dell'account e log delle email). Gli altri conservano i tuoi dati in regioni UE ma, in quanto società statunitensi, possono accedervi da fuori dall'UE, per esempio per assistenza o manutenzione. Questi trasferimenti ed eventuali accessi sono coperti dalle Clausole contrattuali standard della Commissione europea e, se il fornitore è certificato, dall'EU-U.S. Data Privacy Framework. Puoi chiederci maggiori informazioni su queste garanzie a {contactEmail}.

## I tuoi diritti

Hai diritto di:

- accedere ai tuoi dati e riceverne una copia;
- correggere i dati inesatti;
- ottenere la cancellazione dei dati;
- limitare il modo in cui li usiamo;
- riceverli in un formato portabile;
- opporti ai trattamenti basati sul nostro legittimo interesse;
- revocare il consenso in qualsiasi momento, senza effetti su quanto fatto prima.

Per esercitare questi diritti scrivi a {contactEmail}. Ti risponderemo entro un mese. Ogni email della lista d'attesa contiene anche un link che ti permette di cancellare i tuoi dati.

Se ritieni che trattiamo i tuoi dati in modo illecito, puoi presentare reclamo al Garante per la protezione dei dati personali ([www.garanteprivacy.it](https://www.garanteprivacy.it)) o all'autorità del Paese UE in cui vivi o lavori.

## Nessuna decisione automatizzata

Non prendiamo decisioni che ti riguardano basate unicamente su trattamenti automatizzati e non facciamo profilazione.

## Modifiche a questa informativa

Se questa informativa cambia, aggiorneremo la data in alto. Se la modifica è importante, per esempio un nuovo titolare o un nuovo uso dei tuoi dati, lo comunicheremo anche via email a tutte le persone iscritte alla lista d'attesa.

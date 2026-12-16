# Cookie policy

Ultimo aggiornamento: {lastUpdated}

Questa pagina elenca tutti i cookie e tutti gli elementi salvati nel browser che {brand} usa su questo sito e nell'app, a cosa servono e quanto durano. Completa l'[informativa privacy](/it/privacy).

## Due tipi, e scegli tu

- **Necessari:** servono a far funzionare il sito e l'app, a tenerli sicuri e a ricordare le tue scelte. Sono sempre attivi e non richiedono consenso.
- **Statistiche:** contano le visite e alcune azioni, per aiutarci a migliorare il servizio. Vengono impostati solo se accetti le statistiche nel banner dei cookie; prima di allora lo strumento di statistica non viene nemmeno caricato.

Rifiutare è facile quanto accettare, e puoi cambiare idea in qualsiasi momento da "Impostazioni cookie", in fondo alle pagine del sito. Non usiamo cookie pubblicitari o di profilazione, né cookie di social network.

## Necessari

| Nome          | Tipo   | A cosa serve                                                                                                                                                    | Durata |
| ------------- | ------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------ |
| `NEXT_LOCALE` | Cookie | Ricorda la lingua che hai scelto (italiano o inglese). Viene impostato quando cambi lingua o quando apri una pagina in una lingua diversa da quella del browser | 1 anno |
| `ts_consent`  | Cookie | Ricorda la tua scelta sui cookie (statistiche sì o no) e quando l'hai fatta, così non te lo chiediamo a ogni pagina                                             | 6 mesi |

## Necessari nell'app beta

Vengono impostati solo se apri un invito o usi l'app.

| Nome                            | Tipo              | A cosa serve                                                                                                                                                                                                           | Durata                                                         |
| ------------------------------- | ----------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------- |
| `ts_invite`                     | Cookie            | Ricorda l'invito che hai aperto, per collegarlo al tuo account quando ti registri. È firmato, quindi non può essere alterato                                                                                           | 30 giorni                                                      |
| `ts_anon`                       | Cookie            | Riconosce la tua sessione quando provi l'app senza account. Contiene un identificativo casuale e firmato                                                                                                               | 30 giorni                                                      |
| `ts-offline-v1`, `ts-static-v1` | Cache del browser | Conservano una copia delle pagine "sei offline" e dei file fissi dell'app (codice, icone, immagini), così si apre più in fretta e ti avvisa se manca la connessione. Non contengono mai i tuoi dati o i tuoi risultati | Finché una nuova versione non li sostituisce o non li cancelli |

## Necessari per l'accesso e la sicurezza

Vengono impostati da Clerk, il fornitore che gestisce gli accessi, e dal suo fornitore Cloudflare, solo quando apri le pagine di accesso e registrazione o l'app. `<id>` indica un codice che identifica la nostra app.

| Nome                                                  | Tipo                                       | A cosa serve                                                                                     | Durata                                                                          |
| ----------------------------------------------------- | ------------------------------------------ | ------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------- |
| `__client`                                            | Cookie, sul nostro sottodominio di accesso | Riconosce il tuo browser e mantiene attivo l'accesso                                             | Fino a 400 giorni                                                               |
| `__client_uat`, `__client_uat_<id>`                   | Cookie                                     | Dicono all'app quando è cambiato l'ultima volta il tuo stato di accesso                          | Fino a 400 giorni                                                               |
| `__session`, `__session_<id>`                         | Cookie                                     | Dimostrano che hai fatto l'accesso. Impostati solo dopo l'accesso                                | Il codice che contengono dura 60 secondi e si rinnova finché l'accesso è attivo |
| `__refresh_<id>`                                      | Cookie                                     | Rinnova l'accesso senza chiederti un nuovo codice. Impostato solo dopo l'accesso                 | Finché non esci o l'accesso non scade                                           |
| `__clerk_environment`                                 | Local storage                              | Conserva una copia delle impostazioni di accesso, così la pagina si apre più in fretta           | Finché non lo cancelli                                                          |
| `__clerk_protect_pid`, `__clerk_protect_st:<dominio>` | Local storage                              | Aiutano a distinguere le persone dai programmi automatici e a proteggere gli account dagli abusi | Finché non li cancelli                                                          |
| `__cf_bm`                                             | Cookie, sul nostro sottodominio di accesso | Impostato da Cloudflare per riconoscere il traffico automatico                                   | 30 minuti                                                                       |
| `_cfuvid`                                             | Cookie, sul nostro sottodominio di accesso | Impostato da Cloudflare per applicare limiti al numero di richieste                              | Fino alla chiusura del browser                                                  |

Il pagamento di prova si apre su una pagina di Stripe, che usa i propri cookie secondo la sua [cookie policy](https://stripe.com/cookies-policy/legal).

## Preferenze

| Nome              | Tipo          | A cosa serve                                                                                                                                                                                                                                                                      | Durata                                                       |
| ----------------- | ------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------ |
| `ts_theme`        | Local storage | Ricorda se hai scelto il tema chiaro o scuro. Viene salvato solo se scegli un tema, resta nel tuo browser e non ci viene mai inviato                                                                                                                                              | Finché non lo cancelli o torni al tema di sistema            |
| `ts_now_defaults` | Local storage | Nell'app beta, ricorda le tue ultime scelte di Now (cosa ti va, budget, energia, compagnia, tempo libero e se cerchi dalla tua posizione o da un centro città), così la ricerca successiva è a un tocco. Usato solo se provi Now senza account; non contiene mai la tua posizione | Finché non lo cancelli (ignorato dopo 72 ore senza ricerche) |

## Statistiche, solo con il tuo consenso

Impostati da PostHog (PostHog EU Cloud, Francoforte) sul nostro dominio dopo che hai accettato le statistiche. `<key>` indica la chiave del nostro progetto PostHog.

| Nome                                                   | Tipo                   | A cosa serve                                                                                                                                       | Durata                                  |
| ------------------------------------------------------ | ---------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------- |
| `ph_<key>_posthog`                                     | Cookie e local storage | Un identificativo casuale del tuo browser e della visita in corso, per contare le visite senza sapere chi sei                                      | 1 anno, o fino alla revoca del consenso |
| `ph_<key>_window_id`, `ph_<key>_primary_window_exists` | Session storage        | Distinguono le visite in schede diverse del browser                                                                                                | Fino alla chiusura della scheda         |
| `__ph_opt_in_out_<key>`                                | Local storage          | Registra nello strumento di statistica la tua ultima scelta (consenso revocato o di nuovo accettato), così dopo una revoca non viene inviato nulla | Finché non lo cancelli                  |

Se revochi il consenso, le statistiche si fermano subito, non viene inviato più nulla e i cookie e i dati di PostHog elencati sopra vengono cancellati dal tuo browser, tranne quello che registra la tua scelta e i dati in session storage, che spariscono alla chiusura della scheda. Puoi anche cancellare in qualsiasi momento cookie e dati dei siti dalle impostazioni del browser.

## Domande

Scrivi a {contactEmail}.

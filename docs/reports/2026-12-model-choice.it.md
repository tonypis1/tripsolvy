# Scelta del modello AI per Now (10 dicembre 2026)

## In breve

Abbiamo provato Now con due modelli di Claude su 30 situazioni inventate: cinque città, italiano e inglese, famiglie con passeggino, pioggia, budget basso, posti che chiudono presto, sera tardi. I posti sono inventati, quindi non è un test sui posti veri: misura se l'AI sceglie bene tra i posti che le diamo.

| Modello | Punteggio | Situazioni superate | Errori | Costo ogni 100 richieste | Tempo tipico | Tempo nei casi lenti |
|---|---|---|---|---|---|---|
| Opus 5.5 | 148 su 150 | 30 su 30 | 0 | 1,11 € | 5,0 s | 6,2 s |
| Haiku 5.5 | 146 su 150 | 30 su 30 | 0 | 0,03 € | 3,0 s | 6,1 s |

Costo reale della prova: 0,34 € (Opus 0,33 €, Haiku 0,01 €), meno della stima di 1,10 €.

**Nessun modello si è inventato un posto.** Il controllo che scarta i posti fuori dalla lista non è mai dovuto intervenire.

## Come si danno i punti (massimo 5 per situazione)

- 2 punti se la proposta principale è tra quelle giuste;
- 1 punto se il piano B è diverso e anche lui giusto;
- 1 punto se il motivo nomina il vincolo chiave (bambini, pioggia, budget, orario di chiusura);
- 1 punto se il motivo è nella lingua giusta;
- un posto inventato fa fallire la situazione.

## Dove hanno perso punti

**Opus (2 punti):** un piano B non tra quelli giusti (Barcellona, tapas); un motivo che non cita l'orario di chiusura (Amsterdam).

**Haiku (4 punti):**
- un motivo che non cita il budget (Roma, aperitivo);
- un motivo che non cita l'orario di chiusura (Barcellona);
- un piano B non tra quelli giusti (Lisbona, cena tardi);
- **un motivo in inglese invece che in italiano** (Roma, sera tardi). È l'unico errore che un utente noterebbe davvero. Il controllo della lingua è semplice e può sbagliare sulle frasi corte, ma lo tengo d'occhio.

Le liste delle risposte giuste le ho scritte io: qualche punto perso può dipendere dal mio giudizio più che dal modello.

## Esempi (stessa situazione: pranzo a Roma, famiglia con passeggino, pioggia)

- **Opus:** Pizzeria Forno Lento, «un pranzo seduti al coperto va bene per una famiglia in un sabato di pioggia, e resta aperta altre tre ore».
- **Haiku:** Trattoria del Cortile Finto, «un ristorante a 5 minuti a piedi, al coperto, adatto a una famiglia con passeggino a pranzo».

Entrambe le risposte sono buone. Le frasi di Opus sono un po' più curate.

## La mia raccomandazione: Haiku 5.5

- La qualità è quasi uguale: 146 contro 148 punti, 30 su 30 situazioni superate per entrambi.
- Costa circa 37 volte meno: 0,03 € contro 1,11 € ogni 100 richieste. Con 50 utenti in beta la spesa di Now resta sotto 1 €, anche con molto uso.
- Risponde più in fretta nel caso tipico: 3 secondi contro 5. Per un «cosa faccio adesso» conta.
- È la stessa scelta fatta per Check (D40): un solo modello rende più semplici costi e controlli.

Per l'errore di lingua: nella beta guardo le risposte vere. Se capita ancora, rinforzo la regola della lingua nelle istruzioni oppure passo Now a Opus, che resta comunque economico.

La decisione è tua. Quando scegli, la registro in DECISIONS e aggiorno la configurazione.

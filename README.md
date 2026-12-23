# Wooltech, bozza di studio

> **Anteprima non ufficiale.** Rifacimento sperimentale fatto da zero, a scopo dimostrativo e per revisione interna. Non è il sito di Wooltech, non lo sostituisce e non è collegato a quello in produzione, wooltech.it.

**Anteprima:** <https://gleon-ttp.github.io/wool/>

## Che cos'è

Una proposta di landing page per Wooltech, che si occupa di modellazione 3D e progettazione stampi. Al centro c'è un oggetto 3D, da scegliere fra tre, che si può ruotare, sezionare e smontare. Scorrendo la pagina diventa nuvola di punti, reticolo, superfici e infine stampo.

Struttura, grafica e codice sono nuovi. Anche testi, palette e caratteri sono nuovi. Dal sito attuale vengono il nome, gli argomenti trattati e le immagini dei lavori.

## Proprietà dei contenuti

Nome, marchio e foto dei lavori restano di proprietà del legittimo titolare. In particolare, le immagini in `assets/lavori/` sono ritagli di schermate del sito attuale, usate solo per valutare la bozza. La loro presenza in questo repository pubblico non concede alcuna licenza d'uso.

Prima di un'eventuale pubblicazione servono l'approvazione del titolare, i file originali delle immagini e una verifica di questi punti:

- tutti i testi, comprese le descrizioni dei processi e i nomi dati ai lavori, sono stati scritti per la bozza e vanno confermati;
- mancano, di proposito, contatti, dati societari e informativa privacy: il form di richiesta è dimostrativo, non invia e non salva nulla (prima di collegarlo serve anche l’informativa).

## Avvio in locale

Non c'è nulla da compilare. Basta un server statico, perché i moduli JavaScript non si caricano aprendo il file direttamente:

```sh
python3 -m http.server 8000
```

Poi apri <http://localhost:8000>.

## Com'è fatto

| Percorso | Contenuto |
| --- | --- |
| `index.html`, `css/style.css` | Pagina e stile |
| `pubblica.sh`, `versione.txt` | Da lanciare prima di ogni pubblicazione: dà ai file un indirizzo nuovo, così i browser non mostrano la versione vecchia |
| `js/objects.js` | I tre oggetti: pezzi, posizioni e testi |
| `js/sdf.js`, `js/shapes.js` | Forme dei tre oggetti e cavità degli stampi, come funzioni di distanza |
| `js/shade.js` | Ombre di contatto dei materiali |
| `js/intro.js` | Apertura: il nome in 3D che si sbriciola e si ricompone (contorni di Archivo, licenza OFL) |
| `js/name.js` | Nome in testata che perde i puntini quando lo si tocca |
| `js/mould.js` | Portastampo: piastre, colonne, estrattori, raccordi |
| `js/source.js`, `js/worker.js`, `js/mesher.js` | Calcolo dei triangoli nel browser, su tre thread separati |
| `js/stage.js` | Scena 3D, materiali, tagli e animazioni |
| `js/main.js` | Scorrimento, trascinamento e controlli |
| `vendor/three/` | Three.js 0.186.0, ridotto alle classi usate (licenza MIT) |
| `assets/fonts/` | Monaspace Krypton per titoli e comandi, Uncut Sans per i testi, Archivo solo per il nome (licenza SIL OFL) |

All'apertura ci si avvicina al nome in 3D, che si sbriciola in puntini; compare la scelta e i puntini si ricompongono in testata. Si gira una giostra di tre oggetti e si sceglie quello davanti: volante sportivo, volante a razze doppie o schiuma di un sedile da corsa. Il resto della pagina usa l'oggetto scelto. Chi arriva con un link a una sezione (per esempio `#ispezione`) salta l'apertura.

Non sono file CAD ma modelli dimostrativi. I volanti sono ispirati a lavori di Wooltech; lo schiumato riprende la tipologia dei sedili da corsa, senza copiare un modello o un marchio. Le cavità degli stampi si ottengono sottraendo il pezzo ai due blocchi. Non sono progetti di stampo reali.

Comandi: trascina per ruotare, disegna un arco attorno al centro per sterzare, tocca due volte per raddrizzare. Con il visualizzatore selezionato, le frecce ruotano, `+`/`-` cambiano lo zoom e `0` raddrizza. A schermo intero funzionano anche rotella e pizzico; `Esc` chiude.

## Indicizzazione

La pagina contiene `noindex, nofollow`. `robots.txt` lascia passare i motori di ricerca di proposito: se la scansione fosse vietata, non leggerebbero il `noindex` e potrebbero elencare comunque l'indirizzo. Su GitHub Pages, in una sottocartella come `/wool/`, `robots.txt` viene ignorato e conta solo il meta tag.

`noindex` non rende privata la pagina: chi ha il link la vede, e il repository è pubblico.

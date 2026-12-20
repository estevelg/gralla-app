# Handoff: estat de la web i coses pendents

Resum per continuar en una conversa nova. Actualitza'l quan canviï l'estat.

**Estat a 20-12-2026** (el 23-11 estava publicat a estevelopez.com/gralla-app, verificat byte a byte; la
nadala nova i la icona encara s'han de pujar amb `./crea-zip.sh`).

**Publicació**
- GitHub Pages (`main`): https://estevelg.github.io/gralla-app/
- 100webspace: https://www.estevelopez.com/gralla-app/ (amb el formulari de contacte en PHP).
- Sense el Mac, Claude genera el ZIP (`./crea-zip.sh <destí>`), l'envia i l'Esteve el puja i l'extreu
  sobreescrivint. El ZIP no porta `contacte-config.php`, i el del servidor es manté.
- L'entorn al núvol «Esteve» permet `estevelopez.com`, per comprovar la web publicada amb `curl` i `cmp`
  contra els fitxers del repositori.
- Claude **no** té accés al Chrome de l'Esteve des del núvol.

**Repertori (19 cançons)**
- Amb 2 veus: Polca d'ours, Ball de gegants de l'Empordà, El Gegant del Pi, Roseta de Gironella, Cercavila: El
  circ, Cercavila: Vermut Barcelona, Gener, L'Ailalà (Mi-la-la), L'hereu Riera
  (arr. Jordi Mestres, ball pla en 3/8; la repetició sona 5 vegades).
- Nadales (`tipus: nadala`, `icona: 🎄`): El noi de la Mare (2 veus, ♩ = 84, tempo posat per nosaltres). La 2a
  veu té Sol4 en lloc dels Fa♯4 originals (compassos 11 i 15, fora del registre); no hi ha el «D.C.» de
  l'original (el reproductor només suporta «D.C. al Fine»).
  Fum, fum, fum! (1a veu, arr. Daniel Carbonell, ♩ = 100 posat per nosaltres, 2/4 amb un compàs de 3/4,
  repetició amb caselles 1a i 2a).
  Adeste Fideles (2 veus, Do major, 4/4 amb anacrusi, «Moderato» = ♩ 96 posat per nosaltres; repetició del
  compàs 9 al 20). A la 2a veu els dos Fa♯4 originals (compassos 5 i 11) són La4.
  Pastorets de la muntanya (2 veus, arr. Marcel Casellas, 6/8 amb anacrusi de 2/8, ♩ = 120 tal com diu la
  partitura; sense el timbal). A la 2a veu, Fa♯4 → La4 (compassos 8, 12, 21 i 25) i Mi4 → Sol4 (21 i 25).
  El Trineu (Jingle Bells) (1 veu, adap. Andreu Cano, sense el piano, ♩ = 120 posat per nosaltres).
- D'una veu: La presó del rei de França, Febrer, No volem ser, Passi-ho bé, Bella ciao.
- **Pendents de revisar per l'Esteve:**
  - Adeste Fideles: escaneig dolent. Segur: la 1a veu. Més dubtós: la 2a, sobretot el compàs 19 (Sol5 amb
    punt) i el 6 (les dues corxeres finals).
  - Fum, fum, fum!: escaneig de molt baixa resolució; compassos 8 i 17 (les dues semicorxeres, transcrites
    Do-Do), 12 (Mi-Fa) i les alteracions (tots els Do♯).
  - Gener: la 2a veu, sobretot els compassos 20-22, perquè l'escaneig era de baixa resolució.
  - L'Ailalà: la 2a veu, compassos 11-14.
  - La presó del rei de França: el començament de les caselles 1a i 2a.
  - `tipus` només a 7 cançons; el fa servir el cercador.

**Darrers canvis d'interfície (fase 1 del pla, feta)**
- Ordinador:
  - barra lateral amb la llista i el cercador;
  - el requadre de benvinguda, alineat amb la primera cançó;
  - l'etiqueta BETA, que reposa sobre la línia de base del títol.
- Mòbil vertical:
  - la llista i la cançó són dues vistes («← Cançons»);
  - la partitura té zoom amb A−/A+;
  - la barra del reproductor es plega quan toca dalt de la pantalla i «Opcions» la torna a obrir;
  - ♩ = 120 va al costat de la velocitat.
- Mòbil apaisat (alçada ≤ 500 px): sense capçalera, barra d'una fila i les opcions en un panell flotant.
- Opcions avançades (transposar): només amb una cançó oberta.
- Vista dinàmica (`js/dinamica.js`, botó «Vista dinàmica» / «Dinàmica» a la barra): gralla gran amb els canvis de
  forats en vermell, nota següent, pols en nota repetida i ◀ ▶ nota a nota. Es recorda (`gralla-dinamica`).
- Tret expressament: exercicis, nivell de dificultat, carregar un MusicXML propi, filtres per tipus i
  l'atribució a la gralla Bessó.

**Idees pendents (no demanades encara)**
- Fase 2 del pla (`docs/pla-ampliacio.md`) quan arribin colles: `colles.json`, versions per colla, pàgina
  `#/colla/<id>` i `valida.py`.
- Comentaris del codi que encara citen la gralla Bessó (`js/fingerings.js`, `js/fingering-svg.js`): l'Esteve
  no ha dit si els vol treure.
- El formulari de contacte no s'ha provat enviant un missatge real (`contacte-estat.php` encara no existeix al
  servidor; es crea amb el primer missatge).

# CLAUDE.md — SwingLab

Dit bestand is de volledige overdracht van het SwingLab-project. Het is geschreven door Claude (claude.ai, projectgesprek "SwingLab"), dat de app van versie 1 tot en met **versie 100** samen met Victor heeft gebouwd. Lees dit bestand helemaal voor je iets aanpast. Het beschrijft wat de app is, hoe ze in elkaar zit, hoe Victor wil werken, welke fouten al eens gemaakt zijn en wat nog openstaat.

Alles hieronder klopt voor versie 101. Controleer details altijd in de code zelf: de code is de waarheid, dit bestand is de kaart.

---

## 1. Wat is SwingLab?

SwingLab is een **gratis racket-swingtrainer** voor **padel** (standaard), **tennis** en **pickleball**. Je **telefoon is je racket**: je houdt hem vast als een racket en zwaait. De bewegingssensoren (gyroscoop en versnellingsmeter) meten je slag. Een **laptop of computer** toont het spel als **groot scherm**, eventueel doorgestuurd naar een tv via HDMI of AirPlay.

- Het is een gratis alternatief voor de betalende app **ShadowSwing** (Hackem Software). **Neem niets over van ShadowSwing**: geen naam, logo, geluiden, teksten of code.
- Het app-icoon (een S met een tennisbal) is van Victor en is het SwingLab-logo.
- Het **Linkworx-logo** (sponsor) is door Victor aangeleverd en staat op het shirt van de spelers.
- Victor test op een **iPhone** (Safari en "Zet op beginscherm"). Smart-tv's worden niet meer ondersteund (hun browsers zijn te traag).
- De app draait als **statische website op GitHub Pages**: `https://victor-vandenbroucke.github.io/SwingLab/`. Er is geen eigen server. Accounts en gegevens staan in **Supabase**. De verbinding telefoon ↔ laptop loopt rechtstreeks via **PeerJS (WebRTC)**.

### Wat kan de app?

- **Trainen zonder laptop**: alleen met de telefoon, je hoort elke goede slag (modus Kracht of Controle).
- **Spelen met laptop/computer**: de laptop toont een 3D-stadion met spelers, publiek, bal en scorebord. De telefoon koppelt met een **code van 4 cijfers**.
  - **Training**: trainingen per sport (slagen vanaf achter, volleys, bandeja en smash, spelen met het glas, korte ballen, opslag, mix van alles).
  - **Wedstrijd**: officiële spelregels per sport, tot **4 telefoons** op één scherm, ontbrekende spelers worden bots (makkelijk, normaal of moeilijk).
  - **Ranking**: wedstrijden tegen een **AI op je eigen niveau**, met **SwingPoints (SP)** en divisies van Brons tot Legende.
- **Jouw speler**: een 3D-karakter (man of vrouw, licht of donker) dat je aanpast: huid, kapsel, haarkleur, baard, shirt, broek, schoenen, extra's (zweetband, pet, bril, oorbellen, kroon) en je **racket** (vorm en kleuren per sport).
- **Winkel**: met **winkelpunten** koop je kleding, kapsels en racketonderdelen.
- **Accounts** (Supabase): inloggen, profielfoto, vrienden, groepen, uitdagingen, klassement, **live meekijken** bij een vriend die speelt (groen bolletje), en een **beheerderspaneel** voor Victor.

---

## 2. Hoe Victor wil werken (heel belangrijk)

- **Antwoord altijd in het Nederlands.** Kort, direct en eenvoudig. Victor is geen programmeur: leg dingen uit in gewone woorden.
- **Bij Supabase, Netlify, GitHub of andere diensten**: leg stap voor stap uit, met de **menu's, knoppen en wat hij moet invullen of zien**. Bijvoorbeeld: "Ga naar **SQL Editor**, klik **+ New query**, plak het script en klik **Run**. Je moet 'Success. No rows returned' zien."
- **Wees eerlijk over wat getest is.** Zeg duidelijk wat je getest hebt, hoe (bijvoorbeeld met een nagebootste iPhone of een lokale database), en wat je **niet** kon testen (een echte iPhone, echte sensoren, een echt schoolnetwerk, het echte Supabase-project).
- **Elke wijziging testen** voor je ze oplevert. Zie hoofdstuk 12.
- **Versienummer ophogen bij elke levering** (zie hoofdstuk 12.3).
- **Levering**: tot nu toe kreeg Victor bij elke versie een **volledige zip met alle bestanden**, met het versienummer in de naam (bijvoorbeeld `SwingLab-versie-100.zip`). Hij uploadt die via GitHub (vaak op zijn iPhone). Nu je rechtstreeks in de repository werkt, vraag je hem één keer of hij liever rechtstreeks commits wil, of nog steeds een zip.
- **`config.js` nooit aanpassen of overschrijven.** Dat bestand bevat het Supabase-adres en de publieke anon-sleutel. Victor beheert het zelf. Gebruik in de app **alleen de anon-sleutel**, nooit de service_role-sleutel.
- **`omweg.js` moet in elke versie al ingevuld zijn** met het adres van de omweg (zie hoofdstuk 9). Victor wil dat niet zelf moeten invullen.
- **Meldingen voor spelers**: kort, sportief, in gewone taal. **Nooit** namen van diensten (Supabase, Cloudflare, Netlify, PeerJS) of bestandsnamen (`supabase.sql`, `config.js`) in wat een speler te zien krijgt. Zeg wat hij moet doen ("Log uit en opnieuw in", "Controleer je internet").
- **Teksten in de app**: kort, hooguit één korte zin per uitleg. Langere uitleg als korte puntjes.
- **Het blijft een spel, geen echte simulator.** Victor wil dat het raken van de bal heel makkelijk is: de kleinste zwaai in de buurt van de bal moet al genoeg zijn, en de bal moet over het net gaan.
- **Geen emoji in de interface.** Gebruik lijn-iconen (eigen SVG in Lucide-stijl, ingebouwd zodat ze offline werken).
- **Supabase-script alleen laten uitvoeren als het echt nodig is.** Victor gebruikt het **gratis** abonnement en de geheugenmeter van Supabase stond op "severe". Elke volledige uitvoering van het script geeft een piek. Zeg bij elke levering expliciet of hij het script opnieuw moet uitvoeren of niet.

---

## 3. Bestanden in de repository

| Bestand | Wat het is |
|---|---|
| `index.html` | **De telefoon-app.** Alle HTML, CSS en JavaScript in één bestand (meer dan 4.000 regels). |
| `play.html` | **Het grote scherm** (laptop/computer): 3D-stadion, spelregels, bots, scorebord, ontvangst van de slagen. Eén groot bestand (meer dan 5.000 regels). |
| `tv.html` | Alleen nog een **doorverwijzing naar `play.html`** (oude links). Niet meer in bewerken. |
| `sw.js` | Service worker (offline cache). Cachenaam `swinglab-vNN`, moet bij elke versie mee omhoog. |
| `manifest.webmanifest` | Webapp-manifest (naam, iconen, `theme_color`). |
| `config.js` | **Van Victor, niet aanraken.** `window.SWINGLAB_SUPABASE = { url: 'https://…supabase.co', anonKey: '…' }`. |
| `omweg.js` | Omweg voor netwerken die Supabase blokkeren (schoolwifi). Definieert `window.SWINGLAB_OMWEG` en `window.omwegFetch`. Zie hoofdstuk 9. |
| `supabase.sql` | Het volledige databasescript. **Veilig om meerdere keren uit te voeren.** Zie hoofdstuk 8. |
| `supabase.js`, `591.supabase.js` | De Supabase-bibliotheek (supabase-js, lokaal meegeleverd). |
| `peerjs.min.js` | PeerJS **1.5.5** (lokaal meegeleverd). |
| `three.min.js` | three.js **0.150.1**. |
| `three-extra.js` | GLTF-laders voor three.js. |
| `speler-man-licht.glb`, `speler-man-donker.glb`, `speler-vrouw-licht.glb`, `speler-vrouw-donker.glb` | De 3D-spelers (elk ongeveer 2 MB). Uit MakeHuman-data via ara3d (CC0, code MIT). |
| `haar-m-*.glb`, `haar-v-*.glb`, `baard-m-*.glb` | Losse kapsels en baarden. Worden alleen geladen als ze gekozen zijn, en vastgezet op het skelet van de speler. |
| `linkworx-wit.png`, `linkworx-kleur.png` | Sponsorlogo: wit voor donkere shirts, in kleur voor lichte. |
| `icon-192.png`, `icon-512.png`, `apple-touch-icon.png`, `favicon-32.png` | Iconen. |

Kapsels: `haar-m-short03`, `haar-m-buzz`, `haar-m-afro01`, `haar-m-mohawk`, `haar-m-cornrows`, `haar-v-bob01`, `haar-v-long01`, `haar-v-braid01`, `haar-v-box_braids`, `haar-v-afro01`. Baarden: `baard-m-goatee`, `baard-m-short_beard`, `baard-m-full_beard`. (Stoppels is geschrapt: dat zit in de huidtextuur.)

**Let op bij `play.html`:** in de werkomgeving van claude.ai heette het werkbestand van het grote scherm `tv.html`, en bij het inpakken werd het gekopieerd naar `play.html`, terwijl `tv.html` in de zip de doorverwijzing werd. In de repository is **`play.html` het echte grote scherm**. Bewerk dus `play.html`, en laat `tv.html` een doorverwijzing.

Een losse **veldenviewer** (stadions, karakterstudio) bestond als apart gepubliceerd artefact op claude.ai. Die zit niet in de repository.

---

## 4. Hoe telefoon en groot scherm samenwerken

### 4.1 Koppelen

1. `play.html` maakt een PeerJS-peer met id `swinglab-<code>` (een willekeurige code van 4 cijfers) en toont de code groot.
2. De telefoon (`index.html`, knop **Speel met laptop/computer**) toont een cijferklavier. De speler tikt de code in, de telefoon maakt een anonieme peer en verbindt met `peer.connect('swinglab-' + code, { serialization: 'json' })`.
3. De verbinding is een **betrouwbaar en geordend** datakanaal (PeerJS-standaard). Alle berichten zijn JSON-objecten met een veld `type`.
4. Testopties: `window.SWINGLAB_PEER_OPTS` wordt overal in `new Peer(…)` meegegeven. Zo kun je in tests een lokale PeerJS-server gebruiken (`{ host: '127.0.0.1', port: 9000, path: '/', secure: false }`). In productie is dat leeg (publieke PeerJS-server).

### 4.2 Berichten (de belangrijkste)

Van **telefoon → scherm**:
- `hello`: sport, hand, niveau, training, modus, bots, lengte.
- `config`: hetzelfde, plus `av` (het uiterlijk van de speler), `first` (voornaam voor op het shirt), `opp` (de AI-tegenstander bij ranking, met `div` en `lvl`).
- `swing`: een slag. Velden: `speed` (km/u), `dir` (`fh`/`bh`), `lag` (ms tussen de piek en het versturen), `lift` (hoek omhoog), `az` (richting), `spin` (`topspin`, `slice`, `lob`, `vlak`), **`tp`** (tijdstip van de piek op de klok van de telefoon).
- `o`: de stand van het racket (voor het 3D-racket). **20 keer per seconde**, en wordt **overgeslagen** als de verbinding druk is (`bufferedAmount > 512`). Slagen worden nooit overgeslagen.
- `toss`: de opslag: de bal opgooien.
- `ping` / `clock`: het gelijkzetten van de klokken (zie 4.3).

Van **scherm → telefoon**:
- `result`: het oordeel over een slag (bijvoorbeeld "Perfect", "In het net").
- `serveTurn`: jij moet serveren (`second` bij een tweede opslag).
- `tossNow`: de bal gaat nu omhoog (de telefoon trilt en toont "Nu slaan!").
- `matchEnd`: einde van de wedstrijd (`won`, `ranked`, `oppDiv`, `st`).
- `step`: de stap van het scherm.
- `pong`: het antwoord op een `ping`.

### 4.3 Vertraging en het gelijkzetten van de klokken (versie 98)

Victor merkte dat de bal soms seconden na de slag vertrok. Er waren drie oorzaken:

1. **De racketstanden (`o`) verstopten het geordende kanaal.** Ze werden 66 keer per seconde gestuurd, en een slag moest in de wachtrij wachten. → Nu 20 per seconde, en overgeslagen bij een drukke verbinding (`tvBusy()` in `index.html`). Op het scherm glijdt het 3D-racket vloeiend tussen de standen (`liveOf()`).
2. **Haperende beelden op de laptop.** Een bericht wordt pas verwerkt als het huidige beeld klaar is. → Twee keer een beeld van meer dan 250 ms binnen 6 seconden zet het 3D meteen lichter (`perf3.spikes`, `lighter3D()`). De shaders worden vooraf gecompileerd (`G3.r.compile`).
3. **De bal vertrok vanaf de aankomst van het bericht.** → Nu stuurt de telefoon **het tijdstip van de slag** mee (`tp`). Om de 2 seconden zetten telefoon en scherm hun klokken gelijk (`ping` → `pong` → `clock { off, rtt }`, de snelste meting telt). Het scherm rekent het echte slagmoment uit (`swingTvTime()`) en laat de bal **vanaf dat moment** vertrekken. Een bericht dat 600 ms te laat aankomt, levert dus geen hangende bal meer op.

**Meetpaneel**: druk op het grote scherm op de toets **D** (of open `play.html?debug=1`). Rechtsonder zie je de beelden per seconde, het traagste beeld, hoe laat slagen gemiddeld binnenkomen en de netwerktijd heen en terug. Vraag Victor om een foto daarvan als hij nog vertraging meldt.

### 4.4 Meekijken

`play.html?kijk=CODE` opent een kijkscherm: het spelende scherm stuurt zijn canvas (`#cv`) als videostroom (`captureStream`, maximaal 3 kijkers). In de telefoon-app zien vrienden een **pinkend groen bolletje** (op de tab Profiel en naast "Vrienden") als iemand live speelt, met de knop **Kijk naar zijn spel**. Dat loopt via de tabel `rooms`: de spelende telefoon meldt zich elke 30 seconden, vrienden kijken elke 20 seconden (alleen als de app in beeld is), meldingen ouder dan 2 minuten tellen niet meer, en de database ruimt na 10 minuten op.

---

## 5. De slag: detectie op de telefoon

In `index.html`:

- **Snelheid van de racketkop** (`strokeSpeed`): de draaisnelheid van de gyroscoop (alles behalve draaien rond het handvat) × de hefboom (onderarm + virtueel racket). Straal per sport: padel **1,03 m**, tennis **1,23 m**, pickleball **0,95 m** (`SPORTS[sp].radius`, en `racket` voor de virtuele racketlengte).
- **Armbeweging**: telt alleen mee tijdens een echte draai (`om > 300 °/s`). **Belangrijk**: in versie 53 werd de armbeweging bij elke meting opgeteld. Daardoor kwam de snelheid nooit op 0, herkende de app de wachthouding niet meer en telde er geen enkele slag. Dat was een zware fout: houd de rustwaarde altijd op 0.
- **Drempels**: een slag start vanaf `ONSET_KMH = 9`. De telefoon moet minstens `0,75 m/s` bewegen (`L < 0.75` → geen slag). Lager mag niet: dan telt een polsflik of ronddraaien als slag. Er is een test (`test_speedrule`) die controleert dat draaien en flikken **niet** tellen en een slag en smash **wel**.
- **Maximum**: `MAX_KMH = 230`. Het scherm weigert slagen boven 230 km/u.
- **Effect** (`spin`): sterk omhoog = lob, licht omhoog = topspin, omlaag = slice, anders vlak.
- **Opslag (versie 86)**: als het jouw opslag is, beweeg je de telefoon kort **omhoog** (versnelling langs de lange as > 6 m/s², object `TOSS` in `index.html`). Dan stuurt de telefoon `toss`. Er is **geen knop** meer op het scherm (Victor wilde niets op het scherm moeten doen). Het scherm gooit de bal bovendien zelf op na 1,5 s als er niets gebeurt. Dit is **niet op een echte iPhone getest**: als Victor zegt dat het niet goed werkt, pas de drempel aan.

---

## 6. Het grote scherm (`play.html`)

### 6.1 Spel en raken

- **Tijdsvensters** (heel ruim, het blijft een spel): `WIN_PERFECT = 200`, `WIN_GOOD = 620`, `LATE_FINAL = 1200` ms. `winFor(b) = winG() × 3.6`, `winPFor(b) = winP() × 2.6`.
- **Net buiten het venster** (`< winFor + 500 ms`): er wordt **toch** geslagen, zodat de bal nooit seconden blijft doorvliegen.
- **Minimale kracht** (`ballSpeed`): elke slag krijgt minstens de kracht van een rustige rallyslag (tennis 60, padel 45, pickleball 48 km/u).
- **Richthulp bij elke slag** (`volleyAssist`): zou de bal in het net of uit gaan, dan zoekt de app een baan die wél in valt. Test: zwaaien van 12, 20 en 35 km/u vallen 8 op 8 in, in elke sport.
- **De lijn is altijd in** (de straal van de bal telt mee, `BALL_R()`), bij opslag en rally.
- **Opslag**: de bal wordt automatisch opgegooid (tennis) of stuitert (padel, pickleball). Een slag rond het juiste moment gaat met richthulp in het diagonale vak (`serveSpeed`, `humanServe`). Te vroeg of te laat: geen fout, gewoon opnieuw opgooien.
- **Spelregels** (versie 30, volgens Tennis Vlaanderen en Padel Vlaanderen):
  - **Tennis**: 15-30-40, gelijk en voordeel, sets tot 6 met tie-break bij 6-6. Kort (tot 4), lang (2 sets + beslissende tie-break tot 10). Tweede opslag, dubbele fout, let.
  - **Padel**: zoals tennis. Bij 40-40 keuze tussen **gouden punt, voordeel of star point**. Opslag onderhands na stuit. Fout als de bal na de stuit het gaas raakt (glas mag).
  - **Pickleball**: alleen de serverende ploeg scoort, games tot 11 met 2 verschil, servernummers 1 en 2, side-out, kitchen, twee-stuitsregel.
- **Banen**: altijd **willekeurig** (40 locaties), ook **Wimbledon** (gras, witte dresscode, alleen in beeld) en **Roland Garros** (gravel). Alles is gratis. Er is geen keuzemenu meer voor de baan.

### 6.2 3D

- three.js 0.150.1, stadion met tribunes, instanced publiek, ledpanelen met het SwingLab-logo, scorebord, coaches, een trainer met ballenmand bij trainingen, slijtage op de baan.
- **Prestaties**: `lighter3D(stap)` maakt het beeld in stappen lichter (pixelratio, schaduwen, publiek). Een software-renderer krijgt meteen een lichter beeld.
- **Spelers** (`PLAYERS3D`: `m_licht`, `m_donker`, `v_licht`, `v_donker`): skelet en animaties (Idle, Walk, Run, Cheer), een sportieve klaarhouding (licht gebogen knieën, veren op de voorvoeten), ademhaling, IK voor de slagarm, een racket in de hand (pols maximaal 55°).
- **Op het shirt** (`paintDecals`):
  - man: Linkworx boven de borstkas, het SwingLab-logo aan de andere kant en de **voornaam** op de bovenrug;
  - vrouw: Linkworx groot op de buik, SwingLab op de borst en de voornaam op de rug;
  - het **witte** Linkworx-logo op zwarte, camouflage-, gouden, regenboog- en andere donkere shirts.
- **Haarkleur** (`tintHair`, `lightHairMap`): de haartextuur wordt eerst lichtgrijs gemaakt, anders werkt geen enkele kleur op donker haar. Dit was een bug die veel spelers meldden.
- **Solo-venster** (`play.html?solo=1&sport=…`): het 3D-voorbeeld in de editor van de telefoon (een iframe). Het ontvangt `swinglab-av` (uiterlijk) en `swinglab-focus` (`head`, `feet` of `body`): de camera **zoomt vloeiend** in op het hoofd (haar, haarkleur, baard, extra) of de schoenen.
- **Portretten** (`?solo=1&portrait=1`): worden niet meer als profielfoto gebruikt (Victor vond het niet mooi).

### 6.3 Uiterlijk

- **Codescherm**: een groot codevak, gecentreerd, **zonder gloed** (Victor wilde dat niets licht geeft).
- **Liquid glass** op het grote scherm: rustig donker glas, zachte randen, geen harde witte reflecties.
- **Trainingsinfo** (versie 92): één net glazen kader **linksboven** (naam van de training, punten, ballen, combo), in dezelfde stijl en op dezelfde plek als het wedstrijdscorebord.

---

## 7. De telefoon-app (`index.html`)

### 7.1 Schermen

- **Inlogscherm** (`#authGate`): verschijnt als eerste als `config.js` ingevuld is en er op dit toestel nog nooit ingelogd werd. Inloggen, "Wachtwoord vergeten?", en een aparte pagina **Account aanmaken** (voornaam, achternaam, e-mail, wachtwoord). Na het aanmaken wordt de knop groen met "Bekijk je inbox voor de verificatie", en de app probeert op de achtergrond in te loggen, zodat je na het bevestigen niet opnieuw hoeft in te loggen. Er is ook een knop **Verbinding testen** (`netTest()`): die test of de app rechtstreeks en via de omweg bij het account raakt, in gewone woorden.
- **Tabs**: **Vandaag**, **Voortgang**, **Instellingen**, **Profiel**. De tabbalk is **Liquid Glass** (een pilletje in de sportkleur, een vloeiende druppel, schuiven met de vinger, krimpen bij scrollen).
- **Vandaag**: sportkeuze (padel, tennis, pickleball), dagdoel-ring, kaarten Competitie en Jouw speler, de knop **Speel met laptop/computer**, Start training.
- **Voortgang** en **Instellingen**: groepen met kaarten. De handleiding staat in korte puntjes (12 blokjes).
- **Profiel**: foto of initialen, rang (divisie met voortgangsbalk), naam en vriendcode, gecentreerd onder elkaar. Daaronder Klassement, Uitdagingen, Vrienden, Club of groep, Profiel bewerken, en onderaan de knoppen **Beheer: alle accounts** (alleen voor de beheerder), **Uitloggen** en **Account verwijderen**.
- **Jouw speler** (editor): de kop met "Jouw speler", je punten (kort, bijvoorbeeld "5,1m") en een knop **Klaar** (bewaart en sluit). De kop staat stil en alleen het deel eronder scrolt (`.sheet-scroll`), zonder kader achter de titel. Onderdelen als **kleurloze symbolen** in deze volgorde: wie, huid, haar, haarkleur, baard, shirt, broek, schoenen, racket, extra. Kleding is gegroepeerd in **Kleuren, Patronen, Speciaal, Divisie**. Bij racket: genummerde blokjes (1. Vorm, 2. Framekleur, 3. Bladkleur, 4. Grip en Snaren) onder elkaar.
- **Speel met laptop/computer**: code invullen (rustig cijferklavier), keuzes (Kies je spel, Training of Wedstrijd, de training of het niveau van de bots, en **Meer opties** ingeklapt voor de rest), wachthouding, spelen.
- **Tijdens het spelen** (versie 93-97): de telefoon toont **alleen het vlak van je eigen racket** (`racketFaceSVG(sport)`), realistisch getekend met diepte, in de vorm en kleuren uit de editor. Geen tekst. Onderaan een grote knop **Houd ingedrukt om te stoppen** (met ronde hoeken, ook tijdens het indrukken). Als de ronde of wedstrijd klaar is (`#tvplay.is-done`), komt de info terug: punten, een korte zin en **Volgende ronde** of **Nieuwe wedstrijd**. De trainingskeuze staat 2 per 2. Het racket blijft gelijk met de telefoon als het scherm draait (`alignRacket()`).

### 7.2 Uiterlijk en stijl

- **Lettertype**: de systeemletter voor tekst, **Archivo** voor titels en getallen. (Plus Jakarta Sans en Barlow Condensed zijn geprobeerd en op Victors vraag weer weg.)
- **Sportkleuren**: padel **#2f7bff** (blauw), tennis **#ff8a2a** (oranje), pickleball **#2fbf5b** (groen). Tweede accentkleur: padel cyaan, tennis goud, pickleball mint (`--acc2`).
- **Glas**: CSS-variabelen `--lg2-tint`, `--lg2-fill`, `--lg2-rand`, `--lg2-rim`. In het donkere thema neemt het glas de achtergrondkleur over en gloeit een keuze in de sportkleur (geen grijze vlek op donkerblauw).
- **Achtergrond**: `.bgfx` met drie grote kleurvlekken die langzaam rondzweven, **zonder `filter: blur`** (die vervaging maakte menu's 1,5 s traag). Met "minder beweging" staan ze stil.
- **Statusbalk** (rond het Dynamic Island): `setTopColor()` zet `--topc`, `--topk` en `--topband`, en vult `<meta name="theme-color">` (`#themeLight` en `#themeDark`). **De basiskleur van elke laag die het hele scherm bedekt (`html`, `.bgfx`, `.train`, `.tvp`) moet exact `--topband` zijn**, anders ziet Victor een harde rand onder de statusbalk. Dat is vele keren fout gegaan: controleer het na elke stijlwijziging in licht en donker thema.
- **Eigen keuzemenu's** (`ddEnhance()`): elke `<select>` krijgt een eigen knop en glazen menu. Het originele menu krijgt `display:none`, anders opent op iPhone soms toch het menu van Apple (bijvoorbeeld bij een tik op het label). Het menu legt **geen onzichtbare laag over het hele scherm** (dat verkleurde de statusbalk).
- **Vensters** (`.backdrop`): zolang een venster open is, ligt het scherm eronder vast (`position: fixed`) en scrolt alleen het venster. Na het sluiten sta je op dezelfde plek.
- **Niet inzoomen**: `user-scalable=no`, `touch-action: manipulation`, gebaren geblokkeerd, invulvelden minstens 16 px (anders zoomt iOS in).
- **Trekken om te herladen**: een bal van je sport die meedraait en tolt (`.ptr`). Hij is pas zichtbaar als je echt trekt (anders verkleurt de statusbalk).
- **"Herstel typen/plak" van iOS**: tijdens het spelen worden alle tekstvelden vergrendeld, verliezen ze de focus, en wordt de herstelgeschiedenis gewist (`wisHerstel()`). Autocorrectie staat overal uit.
- **Getallen**: punten onder 10.000 volledig ("9.850"), daarboven kort: 10k, 12,5k, 2,3m, 60mld, 1bln (`fmtPts()`), altijd naar beneden afgerond.
- **Draaien**: **er is géén eigen draai-vergrendeling meer** (versie 90). Een eerdere poging om de app altijd rechtop te houden gaf bugs. `lockPortrait`, `unlockPortrait` en `holdPortrait` bestaan alleen nog als lege functies. **Voeg dit niet opnieuw toe.** Alleen het racketvlak tijdens het spelen draait terug (`alignRacket`).

### 7.3 Punten en ranking

- **Winkelpunten** (`coins`): training 10 per goede slag, wedstrijd 10 per goede slag + 500 bij winst of 150 bij verlies. Maximaal 300 goede slagen per toekenning.
- **SwingPoints** (`swing_points`): alleen bij **ranking**. Winst **+25** (of **+30** tegen een sterkere AI), verlies **−12**, nooit onder 0. Geen winkelpunten bij ranking.
- **Divisies en titels** (zelfde schema in app en database):

| Divisie | SP | Titel |
|---|---|---|
| Brons | 0 – 299 | Rookie |
| Zilver | 300 – 699 | Clubspeler |
| Goud | 700 – 1.199 | Competitiespeler |
| Platina | 1.200 – 1.799 | Master |
| Diamant | 1.800 – 2.499 | All-Star |
| Pro | 2.500 – 3.499 | Pro Tour |
| Legende | 3.500+ | SwingLab Legende |

- De AI-tegenstander speelt op het niveau van je divisie, soms één divisie hoger (`aiOpponent()`).
- **De ranglijst toont alleen echte spelers met een account**, gesorteerd op SwingPoints. Ze wordt rechtstreeks uit `profiles` gelezen (de vroegere view `ranglijst` gaf een fout en is weg).
- **Ingelogd** bepaalt de server de punten, SP en items (`award_match`, `buy_item`). De app spiegelt wat de server terugstuurt (`serverMirror()`). Zonder account werkt alles lokaal (`localStorage`, sleutel `swinglab.v1`).

### 7.4 Live gegevens zonder herladen (zuinig)

Victor wil dat de app aanvoelt als een live website, maar de database niet belast:
- `liveRefresh()`: haalt je profiel op als je de tab **Profiel** opent, **hooguit één keer per minuut**.
- `cloudRefresh()`: statistieken en vrienden, hooguit één keer per minuut.
- Na een wedstrijd of aankoop werkt de server-functie meteen bij.
- Instellingen naar het account: **alleen bij een echte wijziging, gebundeld na 4 s**, zonder punten en items (`cloudPushSettings`).
- Elke stap van het synchroniseren heeft een **tijdslimiet van 15 s** (`cloudStep`). Lukt het niet, dan toont het profiel een rode melding in gewone taal, en tikken probeert opnieuw.

---

## 8. Supabase

### 8.1 Algemeen

- Een **eigen Supabase-project** voor SwingLab (los van de padel-app van Victor). Het **gratis** abonnement.
- `supabase.sql` is **idempotent**: je kunt het meerdere keren uitvoeren zonder dat er iets kapotgaat of verdubbelt. Victor plakt het volledige bestand in **SQL Editor → + New query → Run**.
- **Nieuwe SQL voeg je toe als een nieuw blok vóór de regel `-- ---------- 7. Jezelf beheerder maken`**, met een kop als `--  VERSIE NN: …`. Schrijf altijd `create or replace`, `if not exists`, `drop … if exists` en `on conflict do update`, zodat het blijft werken als het script opnieuw loopt.
- **Test SQL eerst lokaal** (zie hoofdstuk 12) en voer het script minstens **twee keer** na elkaar uit zonder fouten.

### 8.2 Tabellen

- **`profiles`**: één rij per account. Belangrijke kolommen: `id`, `username`, `display_name`, `first_name`, `last_name`, `friend_code`, `settings` (jsonb, met onder meer `avatar`), `settings_updated_at`, **`coins`** (bigint, winkelpunten), **`swing_points`** (bigint), **`division`**, **`title`**, **`unlocked_items`** (text[]), **`equipped_gear`** (jsonb), `avatar_version`, `is_admin`, `last_award_at`, `updated_at`. Plus oudere of leesbare kolommen: `points` (= coins), `unlocked` (= unlocked_items), `gender`, `skin`, `hair`, `beard`, `hair_color`, `shirt`, `shorts`, `shoes`, `extra`, `racket`, `avatar`, `division_padel/tennis/pickleball`, `rank_points_*`.
- **`spelers_overzicht`**: een gewone tabel (geen view) die twee kanten op synchroniseert met `profiles`, zodat Victor in het dashboard (Table Editor) punten, divisies, kleding en vrijgespeelde items kan aanpassen. Kolommen onder meer `speler`, `punten`, `coins`, `swing_points`, `divisie` (tekst Brons … Legende), `titel`, kleding, `vrijgespeeld`, `beheerder`.
- **`shop_items`** (`id`, `price`): **de prijslijst van de winkel staat op de server.** Een id ziet eruit als `hair:afro`, `shirt:goud`, `hairCol:blauw`, `rkshape:padel:diamant`, `rkcol:neon`. **Elk betaald item uit de editor moet hier staan**, anders weigert de server de aankoop ("Onbekend item"). Dat is gebeurd met blauw en roze haar (versie 94). Voeg je een betaald item toe aan de app, voeg het dan **ook** toe aan `shop_items` in `supabase.sql`, en zeg Victor dat hij het script moet uitvoeren.
- **`rooms`** (`code`, `host`, `sport`, `open`, `created_at`): wie er live speelt (voor het groene bolletje).
- **`invites`**, **`friendships`**, **`groups`**, **`group_members`**, **`scores`**, **`challenges`**, **`device_stats`**: vrienden, groepen, klassement, uitdagingen, statistieken per toestel.
- **Storage-bucket `avatars`**: publiek, maximaal 100 KB, alleen afbeeldingen. Elke speler alleen in zijn eigen map (`{user_id}/avatar.jpg`). De app verkleint een foto tot 150×150 JPEG (kwaliteit 0,75, ongeveer 10 KB), uploadt met `upsert: true` en `cacheControl: 604800`, en verhoogt `avatar_version` (de URL krijgt `?v=`). Zonder foto toont de app initialen in een glazen bolletje.

### 8.3 Beveiliging (anti-cheat)

- **Trigger `profiles_guard`**: een gewone speler kan via de app of console **niet** zelf `coins`, `swing_points`, `division`, `unlocked_items`, `title` of `is_admin` veranderen. Dat kan alleen via de veilige functies hieronder (die zetten `swinglab.rpc = '1'`), door de beheerder, of in het dashboard (`auth.uid()` is daar leeg). Wijzigt iemand in het dashboard de oude kolommen `points`, `unlocked` of `division`, dan worden die netjes naar de echte kolommen overgenomen.
- **Trigger `zz_points_cap`**: punten en SP liggen altijd tussen **0** en **1.000.000.000.000** (duizend miljard).
- **Veilige functies (RPC, `security definer`)**:
  - `award_match(p_mode, p_good, p_won, p_stronger)`: kent punten of SP toe en berekent divisie, titel en divisie-items. Minstens 10 s tussen twee toekenningen.
  - `buy_item(p_item)`: controleert de prijs in `shop_items`, trekt die af en voegt het item toe.
  - `admin_update_profile(p_id, p)`, `admin_delete_profile(p_id)`: alleen voor de beheerder.
  - `admin_email_of(p_id)`: geeft het e-mailadres van een speler, **alleen aan een beheerder**. De app stuurt er een gewone herstelmail mee (`resetPasswordForEmail`), via de knop **Herstelmail sturen** in het beheerderspaneel.
  - `delete_my_account()`: verwijdert je eigen account (de app wist eerst je profielfoto).
- **Wachtwoorden zijn nergens zichtbaar** (Supabase bewaart ze onomkeerbaar versleuteld). Victor vroeg dit meerdere keren. Bouw **nooit** iets dat wachtwoorden opslaat of toont. De herstelmail is het antwoord.
- **Beheerder worden**: `update public.profiles set is_admin = true where id = (select id from auth.users where email = '…');` in de SQL Editor.

### 8.4 Zuinig (geheugenmeter op het gratis abonnement)

Versie 77 bracht de meter van "severe" naar "warning":
- indexen (`swing_points`, `friendships`, `rooms`, `invites`);
- `spelers_overzicht` alleen bijwerken als er iets verandert dat erin staat (trigger `overzicht_sync_upd` met een `when`-voorwaarde);
- automatisch opruimen: `rooms` na 10 minuten, `invites` na 1 dag;
- in de app: alleen de nodige kolommen ophalen (nooit `select('*')` waar het niet hoeft), zuinig bewaren en hooguit één keer per minuut vernieuwen.

Houd deze lijn aan: **geen zware achtergrondsync, geen realtime-abonnementen, geen polling sneller dan nodig.**

---

## 9. De omweg voor de schoolwifi

Het schoolwifi van Victor blokkeert alles op `*.supabase.co`. Op school kan hij dan niet inloggen.

### 9.1 Hoe het werkt

- `omweg.js` definieert `window.omwegFetch(invoer, opties)`. De Supabase-client gebruikt die als `global.fetch` (in `sbInit()` in `index.html`).
- Eerst **rechtstreeks** naar Supabase, met een limiet van 7 s. Komt er een netwerkfout, een time-out of een **blokkeerpagina** (een antwoord in `text/html`), dan stuurt ze hetzelfde verzoek via de omweg en onthoudt ze dat voor de sessie (`sessionStorage`, sleutel `omweg-via`). Antwoordt de omweg met 404, dan gaat ze terug naar rechtstreeks.
- Niet op `localhost`. Alleen verzoeken naar het eigen Supabase-adres (uit `config.js`) gaan eventueel via de omweg.
- De service worker haalt `omweg.js` en `config.js` **altijd vers** op, en verzoeken naar `*.supabase.co`, `*.workers.dev` en `*.netlify.app` nooit uit de cache.
- **Realtime** (websockets) gaat niet via de omweg. SwingLab gebruikt geen realtime, alleen periodiek ophalen. Houd dat zo.

### 9.2 Huidige keuze: een eigen Netlify-site alleen voor SwingLab (versie 101)

- **Geen Cloudflare** meer. Victor heeft een Cloudflare Worker `swinglab-omweg` gemaakt (`https://swinglab-omweg.victor-vandenbroucke18.workers.dev`), maar die wordt niet meer gebruikt.
- **Niet via de padel-app.** In versie 100 liep de omweg via de Netlify-site van de padel-app (`padel-interclub.netlify.app/swinglab`). Victor wil dat niet: "die 2 hebben niks met elkaar te maken". **Raak `padel-interclub.netlify.app` nooit aan voor SwingLab.**
- Sinds **versie 101** heeft SwingLab een **eigen Netlify-site `swinglab-omweg.netlify.app`**. In `omweg.js` staat:
  ```js
  window.SWINGLAB_OMWEG = "https://swinglab-omweg.netlify.app";
  ```
  **Laat dit in elke versie zo ingevuld staan.** (Krijgt Victor op Netlify een andere sitenaam, pas dan alleen deze regel aan.)
- Het Netlify-pakket (`Netlify-SwingLab-omweg.zip`) bevat:
  - `_redirects` met één regel: `/*  https://twtjgrbenioaslfousmu.supabase.co/:splat  200`
  - een kleine `index.html` (startpagina met een knop naar SwingLab). Een bestaand bestand gaat op Netlify voor op een doorschakeling, dus `/` toont die pagina en al de rest gaat naar Supabase.
- Victor zet het zo op: **app.netlify.com → Add new site (of Add new project) → Deploy manually**, de map slepen, daarna **Site configuration → Change site name → `swinglab-omweg`**.

### 9.3 Status: NOG NIET AFGEROND

- **Het Supabase-adres van SwingLab** is `https://twtjgrbenioaslfousmu.supabase.co`.
- App-kant: versie 101 (omweg.js wijst naar `swinglab-omweg.netlify.app`). Getest met een nagebootst netwerk: geblokkeerd → `swinglab-omweg.netlify.app/auth/v1/...` en `/rest/v1/...`.
- Nog na te vragen bij Victor: staat de site op Netlify, heet ze echt `swinglab-omweg`, en slagen de tests?
- De tests:
  1. `https://swinglab-omweg.netlify.app/rest/v1/` → een korte melding van Supabase (bijvoorbeeld "No API key found"), **geen webpagina**.
  2. `https://swinglab-omweg.netlify.app/` → de kleine SwingLab-pagina.
  3. Thuis of op 4G: SwingLab werkt gewoon (rechtstreeks).
  4. Omweg nabootsen: in de console `sessionStorage.setItem("omweg-via","omweg")` en herladen → de verzoeken gaan naar `swinglab-omweg.netlify.app`, en de app werkt.
  5. Op het schoolwifi: inloggen werkt. Op het inlogscherm geeft **Verbinding testen** "Omweg bereikbaar".
- Blokkeert de school ook Netlify, dan is er geen omweg via de app mogelijk: dan **mobiele data** gebruiken. **Bouw geen omzeiling van een schoolblokkade zelf** (proxy, VPN of iets dergelijks). Een eigen doorschakeling naar het eigen Supabase-project via een eigen site, zoals hierboven, is wat Victor koos.

---

## 10. Belangrijke lessen (fouten die al gemaakt zijn)

1. **Nooit een stuk CSS vervangen "tot het einde van een blok".** In versie 63 verdween zo alle stijl van het inlogscherm, het profiel, het beheerderspaneel en de vrienden. Voeg nieuwe CSS **onderaan** toe (vóór de laatste `</style>`), of vervang een exact, uniek stuk. Controleer daarna of deze stukken nog bestaan: `.gate{`, `#view-profile .pf-head{`, `.pf-actions{`, `.bgfx{`, `.dd-panel{`, `.tbb.live`, `.rkface`, `.ad-top{`.
2. **De statusbalk**: elke laag over het hele scherm moet als basiskleur `--topband` hebben. Geen `filter: blur` op grote lagen, en geen onzichtbare lagen bovenaan.
3. **Draai-vergrendeling niet opnieuw invoeren** (gaf bugs, op vraag van Victor verwijderd in versie 90).
4. **De snelheid in rust moet 0 zijn** (zie hoofdstuk 5), anders werkt geen enkele slag.
5. **Elk betaald item in `shop_items`**, anders faalt de aankoop.
6. **Met `outerHTML` verliest een element zijn plaats.** Het profiel bleef op "Bezig met synchroniseren…" hangen doordat de profielfoto zijn `id` kwijtraakte. Gebruik `replaceWith` en zet het `id` terug.
7. **Het originele `<select>` van iPhone** moet echt uit (`display:none`), anders opent het soms toch.
8. **Witte tekst op wit en zwarte tekst op zwart** mogen nergens voorkomen. Controleer in licht én donker thema.
9. **Testscripts die op layout klikken** breken als de layout verandert (bijvoorbeeld het tempo dat naar "Meer opties" verhuisde). Pas de test aan, niet de app.
10. **Commentaar aan het einde van een JavaScript-regel** (`// …`) kan de rest van de regel uitschakelen als die later aangevuld wordt. Gebruik `/* … */` of zet het commentaar op een eigen regel.
11. **Een kop met een vaste achtergrond** in een glazen venster gaf een lelijk kader. De kop staat nu stil en alleen het deel eronder scrolt.
12. **Na een wijziging aan de app**: sluit de app op de iPhone helemaal af en open ze opnieuw (de service worker en het cachenummer). Zeg dat ook aan Victor als hij "het is niet veranderd" meldt.

---

## 11. Wat nog openstaat

- **De Netlify-omweg afronden** (hoofdstuk 9.3): eigen site `swinglab-omweg` laten opzetten en testen.
- **De opslag met een beweging** op een echte iPhone controleren, en de drempel aanpassen als nodig.
- **De vertraging bij het raken** controleren met het meetpaneel (toets D) op Victors echte laptop en wifi. Komt het nog voor, vraag een foto van het paneel: zo zie je of het aan de laptop (traag beeld) of aan het netwerk ligt.
- **Het raken**: Victor vond het meerdere keren nog te moeilijk. Is dat nog zo, verruim dan de vensters verder (`winFor`), maar breek de detectie op de telefoon niet (draaien en flikken mogen geen slag zijn).
- **Niet echt getest**: online spelen en meekijken op echte netwerken, de RLS-regels in het echte Supabase-project, de herstelmail, het groene bolletje tussen twee echte accounts, de glasstijl en de statusbalk op Victors iPhone.
- **Niet gedaan**: een App Store-versie, Android-specifieke tests, echte tennisanimaties (Mixamo).

---

## 12. Werkwijze: testen en opleveren

### 12.1 Testen

Tot nu toe werd elke wijziging zo getest (bouw dit gerust na met jouw tools):

- **Syntaxcontrole**: de inline `<script>` uit `index.html` en `play.html` halen en controleren met Node (`new Function(code)`), en `node --check sw.js`.
- **Headless Chromium met Playwright**:
  - een lokale webserver in de map (`python3 -m http.server 8000`);
  - schermafbeeldingen op een iPhone-formaat (390×844, `device_scale_factor` 2 of 3), in **licht en donker thema**;
  - nagebootste Supabase-antwoorden met `context.route(...)`;
  - een nagebootste statusbalk bovenaan om de naadloze overgang te controleren;
  - voor 3D: `--use-gl=angle --use-angle=swiftshader --enable-unsafe-swiftshader` en `window.__keep3d = true`, `window.SWINGLAB_VIEWER_NOTOUR = true`.
- **Testhaken in de code**: `window.__tv` in `play.html` (bijvoorbeeld `onData`, `players()`, `startCountdown()`, `startMatch()`, `MS()`, `R()`, `shotChoicesOf()`, `assistOf()`, `hitNow()`, `lateHit()`, `frameProbe()`, `modelsReady()`, `decalDebug()`) en `window.__swinglab` in `index.html` (bijvoorbeeld `speedFor`, `sendTest`, `rkSVG`, `liveState`). Ze zijn alleen voor tests.
- **Een lokale PeerJS-server** (npm-pakket `peer`, versie 1, op `127.0.0.1:9000`) om koppelen, het gelijkzetten van de klokken en meekijken van begin tot einde te testen, met `window.SWINGLAB_PEER_OPTS`.
- **SQL op een lokale PostgreSQL 16** met een kleine nabootsing van Supabase (`auth.uid()` via een instelling, schema's `auth` en `storage`). Het script twee keer uitvoeren, valsspelen proberen, aankopen en toekenningen testen.
- **Belangrijke controles na elke wijziging**: het inlogscherm verschijnt (met `config.js`), een training zonder laptop werkt, een training met laptop geeft "Perfect" bij de eerste bal, een wedstrijd met 4 telefoons loopt uit (een 5e wordt geweigerd: "Dit scherm zit vol: er spelen al 4 spelers."), zachte slagen vallen in, de keuzemenu's openen, en de statusbalk is naadloos.

### 12.2 Wat je Victor na elke levering zegt

Kort en duidelijk:
- wat er veranderd is (per onderwerp, in gewone taal);
- welke bestanden hij moet uploaden;
- **of hij `supabase.sql` opnieuw moet uitvoeren of niet**;
- wat getest is en wat niet;
- eventueel: sluit de app helemaal af en open ze opnieuw.

### 12.3 Versienummer ophogen

Bij elke levering:
- in `index.html` staat het versienummer **twee keer** als `SwingLab versie NN` → beide ophogen;
- in `sw.js` de cachenaam `swinglab-vNN` → ophogen (anders blijven telefoons de oude versie gebruiken).

De laatste opgeleverde versie is **101** (de volgende is dus 102).

---

## 13. Snelle woordenlijst

- **Groot scherm**: `play.html` op de laptop of computer.
- **Telefoon**: `index.html`, de app die als racket dient.
- **Wachthouding**: racket op navelhoogte, recht naar het scherm. De telefoon moet stil zijn voor er een bal komt.
- **SP**: SwingPoints (ranking). **Winkelpunten**: `coins`.
- **Omweg**: de doorschakeling via Netlify voor netwerken die Supabase blokkeren.
- **Liquid glass**: de glazen stijl (doorschijnend, vervaagd, zachte glansrand) van kaarten, tabbalk, knoppen en vensters.

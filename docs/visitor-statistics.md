# Dagelijkse bezoekersmeting

De Atlas meet dagelijks bezoeken via het door Eva opgegeven
account `https://ecmw.goatcounter.com/`. Eva heeft publicatie en controle van de
eerste meting op 9 september 2026 expliciet goedgekeurd. Bij de start was het
dashboard privé en stond alleen Sessions aan. Eva heeft daarna expliciet
gevraagd het bezoekentotaal ook op de Atlas te tonen als sociaal bewijs; daarvoor
is destijds de openbare teller aangezet terwijl het dashboard privé bleef.
Op 6 november 2026 heeft Eva gevraagd het bezoekentotaal weer van de site te
verwijderen. De Atlas haalt dit totaal niet meer op en toont het nergens.
Op 22 november 2026 is ook het openbaar opvragen van tellerstanden uitgezet.
Een verse aanvraag zonder aanmelding kreeg HTTP 403. De dagreeks blijft beschikbaar in het ingelogde dashboard.
De tijdzone staat op Nederland. De eerste live ontvangst is op 9 september 2026
bevestigd in het privé dashboard na publicatie via pull request #77.
Sinds de domeinwisseling op 22 november 2026 is ook de productiepagina op
`aionderwijsatlas.nl` toegestaan. Het telpad blijft gelijk zodat de dagreeks
doorloopt. Tussen de omschakeling en het herstel werden bezoeken op het nieuwe
domein gemist. Dat tijdvak is achteraf niet uit deze meting te reconstrueren.
Eerdere bezoekersaantallen worden hiermee niet teruggehaald.

## Wat Eva krijgt

Een privé dashboard met **gemeten bezoeken per dag**, met de Nederlandse
tijdzone (de account-UI noemt deze `Netherlands: Europe/Brussels (CEST, CET)`).
De telling werkt na publicatie onafhankelijk van de laptop.
Gebruik de trend om het bereik van de Atlas te volgen; het getal is geen exact
aantal unieke mensen. GoatCounter herkent herhaalde bezoeken aan hetzelfde pad
binnen een sessie van ongeveer acht uur. Dezelfde persoon kan later opnieuw
meetellen; mensen met vergelijkbare browserkenmerken achter hetzelfde netwerk
kunnen samenvallen. Privacyinstellingen, blokkades en bots beïnvloeden de telling.
Gebruik de vaste Atlas-pagina voor de historische bezoekreeks. Hetzelfde
privédashboard toont de gebeurtenissen rond zoeken en gebruik apart.

## Doorlopende meting van het gebruik

De meting van herkomst, laadtijd en gebruik begon op 22 november 2026 als
proef van vier weken, oorspronkelijk gepland tot en met 19 december 2026.
Sinds 16 december 2026 loopt de meting door zonder vaste einddatum. De nieuwe
zoekcategorieën leveren pas vanaf de publicatie op die datum gegevens op.
Eerdere zoekvragen zijn hieruit niet terug te halen.

| Vraag | Vaste gebeurtenisnamen in GoatCounter | Wat ze meten |
| --- | --- | --- |
| Hoe komen bezoekers binnen? | `herkomst-zoekmachine`, `herkomst-sociaal`, `herkomst-overig`, `herkomst-onbekend` | De browser herkent enkele zoekmachines en sociale netwerken. Overige externe verwijzers vormen samen één groep. Een ontbrekende of onleesbare verwijzer is onbekend en kan ook direct bezoek, een gedeelde link of een privacyinstelling betekenen. Een herkenbare interne verwijzer telt niet als instroom. |
| Hoe lang duurt laden? | `laadtijd-tot-2s`, `laadtijd-2-tot-5s`, `laadtijd-boven-5s` | Tijd tot het begin van de browsergebeurtenis `load` van een werkend, zichtbaar document: tot en met 2 seconden, meer dan 2 tot en met 5, of meer dan 5. De initiële presentatie van afzonderlijke kaartjes of de optioneel geladen paperlijst kan hiervan afwijken. |
| Welke bronnen openen mensen? | `gebruik-lesmateriaal-open`, `gebruik-subsidie-open`, `gebruik-paper-open` | Activeren van een officiële lesmateriaalbron, een officiële subsidie- of callbron, of een DOI in de paperlijst. De Atlas kan niet zien of een externe site laadt, iemand een publicatie leest, les geeft of een aanvraag indient. |
| Welk materiaal kiezen mensen? | `materiaal-<openbare Atlas-code>`, met de officiële Atlas-titel van het materiaal | Een klik op een externe bron van geverifieerd openbaar les- of werkmateriaal. Een vermelding bekijken, in een vergelijking opnemen of een kaart openklappen telt niet als bronkeuze. |
| Gebruiken mensen de bibliografie? | `gebruik-literatuurlijst` | De browser heeft na een menselijke actie het downloaden van een niet-lege RIS-selectie gestart. Opslaan en importeren op het eigen apparaat blijven buiten beeld. |
| Loopt zoeken vast? | `gebruik-zoeken-zonder-resultaat` | Een uitgevoerde zoekterm of toegepaste filterselectie levert nul catalogusresultaten. Dit omvat ook een rechtstreeks gedeelde selectie. Zoeksuggesties, een lege paperselectie en alleen het veranderen van de sorteervolgorde tellen niet als zoekopdracht. |

Instroom en laadtijd vereisen een zichtbare nieuwe navigatie en ondersteunde
Navigation Timing. Herladen, terug/vooruit en activering van een vooraf geladen
pagina leveren geen nieuwe herkomst- of snelheidsmeting op. Blokkades, een
onbekende verwijzer en trage pagina's die bezoekers voortijdig sluiten beperken
de dekking. Elk signaal telt hoogstens één keer per document, ook bij meerdere
klikken of het opnieuw tekenen van de resultaten. Een nieuw document heeft
een nieuwe telling; GoatCounter kan terugkerende sessies zelf samenvoegen.
Een gebeurtenis is een gebruikssignaal en geen maat voor aantallen personen,
een individuele route, leerresultaat of maatschappelijke impact.

Open in het privédashboard de dagweergave voor
[materiaalkeuzes](https://ecmw.goatcounter.com/?group=day&filter=is%3Aevent%20in%3Apath%20at%3Astart%20materiaal-),
[gebruik](https://ecmw.goatcounter.com/?group=day&filter=is%3Aevent%20in%3Apath%20at%3Astart%20gebruik-),
[routes](https://ecmw.goatcounter.com/?group=day&filter=is%3Aevent%20in%3Apath%20at%3Astart%20route-),
[herkomst](https://ecmw.goatcounter.com/?group=day&filter=is%3Aevent%20in%3Apath%20at%3Astart%20herkomst-) of
[laadtijd](https://ecmw.goatcounter.com/?group=day&filter=is%3Aevent%20in%3Apath%20at%3Astart%20laadtijd-). Kies
voor de bezoektrend uitsluitend het vaste paginapad
`/ai-onderwijs-atlas-nederland/`. Lees elke categorie apart: één bezoek kan
meerdere verschillende signalen opleveren. Het onbewerkte totaal van
pagina's en gebeurtenissen is daardoor geen noemer voor bezoekerspercentages.

Bij **materiaalkeuzes** staat iedere openbare titel onder één vaste materiaalcode,
gedeeld door de catalogus, de detailkaart en de statische lesgids. Twee verschillende
materialen kiezen levert twee materiaalrijen op. Herhaald klikken op hetzelfde
materiaal in één geopend document telt één keer. De overkoepelende gebruiksrij
voor lesmateriaal telt eveneens hoogstens één keer per document, ongeacht hoeveel
materialen iemand koos. Kijk welke titels in de gekozen periode het vaakst een
bronklik kregen. De positie in de lijst en het aantal plekken waar een materiaal
zichtbaar is, kunnen dat beïnvloeden.

Bij een filter zonder treffers kan GoatCounter de gewone pagina's tonen. Lees
uitsluitend gebeurtenisrijen waarvan de code met de gekozen groep begint. Ontbreken
die, dan is er voor die groep in die periode geen waargenomen signaal.

## Bezoek aan materiaalpagina’s en delen via LinkedIn en WhatsApp

Vanaf de publicatie van 11 december 2026 tellen ook de vaste pagina’s van openbaar les- en werkmateriaal onder `/aanbod/<id>/` mee op het vertrouwde Atlas-pad. Ook eerder gedeelde links tellen vanaf deze publicatie mee. Een stijging over de invoeringsdatum kan deels door de ruimere meting komen.

Open op een materiaalpagina **Deel dit materiaal** en kopieer de link voor LinkedIn of WhatsApp. Vanaf een interactieve materiaalkaart staat de keuze bij **Deellinks voor LinkedIn en WhatsApp**. De parameter is steeds `?via=linkedin` of `?via=whatsapp`. De pagina blijft bereikbaar op het gewone adres. De meting en deellinks voor deze materiaalpagina’s hebben geen vaste einddatum.

In het privédashboard vindt de beheerder drie overzichten:

- [Openingen van materiaalpagina’s](https://ecmw.goatcounter.com/?group=day&filter=is%3Aevent%20in%3Apath%20at%3Astart%20materiaalbezoek-). `materiaalbezoek-<id>` telt een nieuwe zichtbare navigatie, ook bij een gewone link.
- [LinkedIn](https://ecmw.goatcounter.com/?group=day&filter=is%3Aevent%20in%3Apath%20at%3Astart%20deel-linkedin-) en [WhatsApp](https://ecmw.goatcounter.com/?group=day&filter=is%3Aevent%20in%3Apath%20at%3Astart%20deel-whatsapp-). `deel-<kanaal>-open-<id>` telt een opening. De kanaalnaam in de gedeelde link is leidend. Ontbreekt deze, dan kan de browser het kanaal soms herkennen aan de verwijzende website. Een doorgestuurde link houdt zijn oorspronkelijke kanaalnaam.
- In dezelfde kanaaloverzichten telt `deel-<kanaal>-bron-<id>` de eerste bewuste klik op een officiële bron van dat materiaal vanuit hetzelfde geopende document. Herladen, teruggaan en een voorbeeldkaart in een bericht leveren geen extra kanaalopening op. Het dashboard toont bronkeuzes. Lezen, downloaden bij de maker of gebruik in een les vraagt ander bewijs.

Elke gebeurtenis gebruikt alleen een vaste categorie en de al openbare materiaalcode. Tel de kanaalrijen en de materiaalopeningen niet op bij het vaste pad voor de bezoektrend. Een opening kan in alle drie terugkomen. Voor leerlingbladen die aan leerlingen worden uitgedeeld is geen meting toegevoegd.

## De vaste link voor een LinkedIn-update

Deel [de Atlas-updatelink](https://aionderwijsatlas.nl/?via=linkedin-update)
in de update. In het [privéoverzicht voor deze link](https://ecmw.goatcounter.com/?group=day&filter=is%3Aevent%20in%3Apath%20at%3Astart%20linkedin-update-)
staan twee vaste gebeurtenissen.

- `linkedin-update-bezoek` telt het openen van de link op de zichtbare startpagina
  bij een nieuwe navigatie. Een herlading, directe dieplink, terug/vooruit of
  vooraf geladen pagina levert geen campagneopening op. Er moet precies één
  `via`-waarde zijn die overeenkomt met `linkedin-update`. Overige parameters
  worden genegeerd en de privacyuitsluiting `atlas-no-count` blijft leidend.
- `linkedin-update-vervolgstap` telt hoogstens één bewuste handeling in datzelfde
  geopende document. Dat kan de officiële bron van lesmateriaal of een subsidie
  zijn, een DOI in de paperlijst, een gestarte RIS-download of de link naar de
  lesgids. Navigatie tussen Atlas-schermen binnen dat document mag voorafgaan
  aan de keuze. Bij een nieuw document eindigt de koppeling.

Deze twee signalen hebben geen vaste einddatum. Beide verzenden
alleen hun vaste code en omschrijving. De campagne gebruikt geen cookies,
browseropslag, bron- of materiaaltitel, zoekterm, URL, referrer of extra
bezoekerskenmerk. Het openen van een doorgestuurde link telt ook. De cijfers
zeggen iets over het gebruik van deze link en een eerste vervolgstap.
Het platform van herkomst en het bereik van het bericht blijven onbekend.


GoatCounter is momenteel gratis voor redelijk openbaar gebruik, waaronder
persoonlijke websites en kleine/middelgrote bedrijven. De Atlas lijkt binnen die
omschrijving te passen; de voorwaarden van de aanbieder blijven van toepassing.

## Inrichting en uitrolcontrole

1. Het bestaande account is [ecmw.goatcounter.com](https://ecmw.goatcounter.com/).
   Alleen de Atlas krijgt de koppeling. Het sitedomein is `ecmw.github.io`.
   Een wachtwoord of API-token is niet nodig voor het tellen en hoort niet in
   de repository of chat. Inloggen gebeurt door Eva in de browser.
2. De accountinstellingen zijn op 9 september 2026 gecontroleerd en opgeslagen:
   tijdzone Nederland, dashboard alleen voor ingelogde gebruikers. **Allow adding
   visitor counts on your website** is op 22 november 2026 uitgezet.
   Op 16 december 2026 is het privédashboard opnieuw gecontroleerd.
   Onder **Data collection** stonden **Sessions**, **Referrer**, **User-Agent**
   en **Size** aan. **Individual pageviews**, **Country**, **Region** en
   **Language** stonden uit. De Atlas stuurt geen verwijzend adres of
   schermformaat mee. GoatCounter leidt uit de browserkenmerken totalen per
   browser en besturingssysteem af. Sessions gebruikt tijdelijk
   IP-adres en browserkenmerken voor ontdubbeling. **Your site** staat op
   `https://ecmw.github.io`, omdat GoatCounter het gemeten Atlas-pad zelf toevoegt.
   Bevestiging van het accountadres gebeurt via de e-mail van GoatCounter.
3. De accountnaam `ecmw` staat bij `atlas-goatcounter-site` in `index.html`.
   Het account is door Eva opgegeven en in de ingelogde account-UI gecontroleerd.
4. Voer de generator, datavalidatie, strikte quality gate, regressietests en
   `git diff --check` uit. Publiceer pas na Eva's expliciete goedkeuring.
5. Controleer de release en bezoekershandelingen met `?atlas-no-count=1` of
   gesimuleerde meetverzoeken. Het privédashboard kan later ontvangst van
   werkelijke bezoekers bevestigen. Stuur daarvoor geen proefgebeurtenissen in.
6. Bekijk [de grafiek per dag](https://ecmw.goatcounter.com/?group=day).
   Een dagelijkse e-mail is een optionele accountinstelling; de koppeling
   activeert geen e-mails of Codex-taak.

## Technische afbakening

`analytics.js` gebruikt de gedocumenteerde browser-GET naar `/count`. Het vaste
pad `/ai-onderwijs-atlas-nederland/` bundelt de Atlas, de lesgids met sectoroverzichten,
de vaste materiaalpagina’s en de keuzegids AI en toetsing.
Het gewone bezoek stuurt `p`, de vaste Atlas-titel in `t`, een lege `r` en
`rnd`. Gebeurtenissen gebruiken `e=1`, een lege `r` en `rnd`. Bij
algemene signalen zijn `p` en `t` vaste Nederlandse categorieën. Bij een
gekozen lesmateriaalbron bevat `p` de openbare materiaalcode met
`materiaal-` ervoor en `t` de bijbehorende openbare titel uit de catalogus.
De permanente materiaal- en kanaaltellers gebruiken eveneens de openbare materiaalcode.
Voor zoekinteresse en keuzes zijn alleen vooraf vastgelegde codes en labels toegestaan.
Andere record-ID's en titels, echte URL's, ingevoerde tekst, filtercombinaties,
opgeslagen profielvoorkeuren, exacte tijdmetingen en schermformaten worden nooit
meegestuurd. De verwijzer wordt alleen lokaal
omgezet in een categorie. De integratie gebruikt geen cookies of browseropslag;
een tijdelijke verzameling vaste namen in het geheugen voorkomt dubbeltellingen. `credentials:
'omit'` en `referrerPolicy: 'no-referrer'` sluiten cookies en de Referer-header uit.
De willekeurige `rnd` voorkomt caching en is geen blijvend bezoekerskenmerk.

De standaard externe `count.js` wordt niet geladen: die kan `location.search`
als campagnegegevens meesturen, ook bij een vast ingesteld paginapad.
Er is geen externe script-afhankelijkheid voor het starten van de Atlas.
De website haalt geen openbaar bezoekentotaal op.
Een mislukt telverzoek wordt opgevangen. De beschikbaarheidsmonitor meldt
laad- of integriteitsfouten in het optionele analyticsbestand als waarschuwing;
die mogen geen automatische terugzetting van een werkende Atlas veroorzaken.
De controles vóór publicatie blijven ook dit JavaScriptbestand strikt valideren.
Tests simuleren de verzoeken lokaal;
er worden geen fictieve bezoeken naar een echte teller gestuurd.

De startdocumenten, de lesgids met de vijf sectoroverzichten, de vaste materiaalpagina’s en de keuzegids AI en toetsing mogen op het eigen domein en het oorspronkelijke GitHub Pages-projectpad tellen, ook met `index.html`. Bezoeken aan sectoroverzichten gebruiken hetzelfde vaste telpad als de lesgids.
Het startdocument vereist een werkende Atlas, de lesgids zijn directorymarkering en een materiaalpagina een gepubliceerde materiaalcode die bij het pad past. Do Not Track, Global Privacy Control,
`navigator.webdriver`, verborgen documenten, prerendering en iframes zijn uitgesloten. Eigen bezoeken
kunnen per opening worden overgeslagen met `?atlas-no-count=1` vóór de hash.
Blokkering van alle bots is niet gegarandeerd.

Stoppen kan door de accountnaam weer leeg te maken en de gecontroleerde versie
te publiceren. De aanbieder beheert de statistieken; ze worden niet openbaar
in de Atlas of repository opgeslagen. Een sitecode is openbaar en beschermt
niet tegen kunstmatig ingestuurde tellingen.

## Primaire bronnen

GoatCounter-inrichting gecontroleerd op 9 september 2026. Pixelparameters,
gebeurtenissen en Navigation Timing geraadpleegd voor de pilot op 22 november 2026.

- [Dienst en gratis gebruik](https://www.goatcounter.com/)
- [Sessies en telwijze](https://www.goatcounter.com/help/sessions)
- [Pixel en stabiele parameters](https://www.goatcounter.com/help/pixel)
- [GoatCounter-gebeurtenissen](https://www.goatcounter.com/help/events)
- [Navigation Timing van het W3C](https://www.w3.org/TR/navigation-timing-2/)
- [Privacybeleid](https://www.goatcounter.com/help/privacy)
- [Instellingen in de broncode](https://github.com/arp242/goatcounter/blob/main/settings.go)
- [Standaard meetscript](https://github.com/arp242/goatcounter/blob/main/public/count.js)

De accountinstellingen zijn bevestigd in de werkelijke account-UI en de
publicatie is goedgekeurd. E-mailbevestiging is een accountactie voor Eva.
De eerste live meting is bevestigd na een bezoek aan de gepubliceerde Atlas;
het bezoekentotaal wordt sinds 6 november 2026 niet meer op de Atlas getoond. Bij latere wijzigingen
blijft een live controle nodig: een geslaagde lokale test bewijst geen ontvangst.
Ontwikkelbroncode bewijst geen specifieke productieconfiguratie.

## Zoekinteresse en keuzes

De hoofdzoekbalk en het veld **Lesvraag, titel of maker** in de lesgids
gebruiken dezelfde vaste thema’s en begrippen. Een zoekopdracht telt hier
pas als iemand zelf tekst invoert en de zoekopdracht bevestigt. In de lesgids
kan dat via **Naar de resultaten** of door het formulier te versturen.
Alleen typen, een suggestie aanklikken, een gedeelde link openen of een
filter kiezen telt hier niet als tekstzoekopdracht. Bij nul treffers verdwijnt
de resultatenknop in de lesgids. Een bezoeker die dan de vraag verandert
zonder die met Enter te bevestigen, levert geen signaal voor die eerste vraag.
De bredere telling van zoekselecties staat hieronder.

De browser herkent in de eerste 512 tekens hoogstens één thema en één
bijbehorend begrip. Bij meerdere treffers geldt de volgorde van de vaste
lijst in `analytics.js`. Zo kunnen ‘toetsing’ en ‘toetsen’ beide onder
`zoekvraag-toetsen` vallen. De codes zijn dus geen letterlijke zoekwoorden.
De oorspronkelijke vraag en opgeslagen profielvoorkeuren blijven buiten de meting.
Bij een onbekend thema kan de browser vanaf 17 december 2026 één woord
uit de aanvullende lijst herkennen. Eerdere tellingen zijn niet uit te splitsen.
Open de volgende overzichten in het privédashboard en kies steeds hetzelfde
datumbereik.

| Overzicht | Code | Betekenis |
|---|---|---|
| [Zoekthema’s](https://ecmw.goatcounter.com/?group=day&filter=is%3Aevent%20in%3Apath%20at%3Astart%20zoekthema-) | `zoekthema-<code>` | Een herkend thema. Onder `overig` vallen zoekopdrachten waarvoor de Atlas geen vast thema herkent. |
| [Herkende begrippen](https://ecmw.goatcounter.com/?group=day&filter=is%3Aevent%20in%3Apath%20at%3Astart%20zoekvraag-) | `zoekvraag-<code>` | Een begrip uit de vaste lijst. De code bevat geen ingevoerde vraag. |
| [Overig zonder treffers](https://ecmw.goatcounter.com/?group=day&filter=is%3Aevent%20in%3Apath%20at%3Astart%20zoekwoord-leeg-) | `zoekwoord-leeg-<woord>` | Een herkend onderwijswoord in een vraag zonder treffers. |
| [Overig met treffers](https://ecmw.goatcounter.com/?group=day&filter=is%3Aevent%20in%3Apath%20at%3Astart%20zoekwoord-treffers-) | `zoekwoord-treffers-<woord>` | Een herkend onderwijswoord in een vraag met minstens één treffer. |
| [Overig met directe route](https://ecmw.goatcounter.com/?group=day&filter=is%3Aevent%20in%3Apath%20at%3Astart%20zoekwoord-direct-) | `zoekwoord-direct-<woord>` | De vraag leidde rechtstreeks naar een andere pagina of voorziening. |
| [Zonder resultaat](https://ecmw.goatcounter.com/?group=day&filter=is%3Aevent%20in%3Apath%20at%3Astart%20zoekleeg-) | `zoekleeg-<code>` | Een zoekopdracht binnen dit thema leverde geen treffer op. |
| [Met resultaat](https://ecmw.goatcounter.com/?group=day&filter=is%3Aevent%20in%3Apath%20at%3Astart%20zoektreffer-) | `zoektreffer-<code>` | Er was minstens één treffer binnen dit thema. Of die bruikbaar was, blijft onbekend. |
| [Directe routes](https://ecmw.goatcounter.com/?group=day&filter=is%3Aevent%20in%3Apath%20at%3Astart%20zoekroute-) | `zoekroute-<code>` | De Atlas verwees bij dit thema rechtstreeks naar een andere pagina of voorziening. |
| [Gekozen doelgroepen](https://ecmw.goatcounter.com/?group=day&filter=is%3Aevent%20in%3Apath%20at%3Astart%20zoekdoelgroep-) | `zoekdoelgroep-<code>` | Voor welke doelgroep iemand aanbod kiest. |
| [Gekozen sectoren](https://ecmw.goatcounter.com/?group=day&filter=is%3Aevent%20in%3Apath%20at%3Astart%20zoeksector-) | `zoeksector-<code>` | Voor welke onderwijssector iemand aanbod kiest. |
| [Genoemde doelgroepen](https://ecmw.goatcounter.com/?group=day&filter=is%3Aevent%20in%3Apath%20at%3Astart%20zoektekstdoelgroep-) | `zoektekstdoelgroep-<code>` | Eén herkenbare doelgroep in de vraag, bijvoorbeeld docenten. |
| [Genoemde niveaus](https://ecmw.goatcounter.com/?group=day&filter=is%3Aevent%20in%3Apath%20at%3Astart%20zoektekstsector-) | `zoektekstsector-<code>` | Eén herkenbaar onderwijsniveau in de vraag. |
| [Gekozen onderwerpen](https://ecmw.goatcounter.com/?group=day&filter=is%3Aevent%20in%3Apath%20at%3Astart%20zoekfilterthema-) | `zoekfilterthema-<code>` | Welk onderwerp iemand aanvinkt. |
| [Soorten aanbod](https://ecmw.goatcounter.com/?group=day&filter=is%3Aevent%20in%3Apath%20at%3Astart%20zoektype-) | `zoektype-<code>` | Welke aanbodsoort iemand kiest, zoals lesmateriaal of training. |
| [Scholingsvormen](https://ecmw.goatcounter.com/?group=day&filter=is%3Aevent%20in%3Apath%20at%3Astart%20zoekscholing-) | `zoekscholing-<code>` | Bijvoorbeeld zelfstudie of een training met begeleider. |

De Atlas verzendt elke code hoogstens één keer per geladen document.
Iemand kan binnen hetzelfde thema eerst niets vinden en daarna wel.
Beide uitkomsten kunnen dan meetellen. Eén zoekopdracht kan ook in
verschillende overzichten voorkomen. Tel de rijen daarom niet op om
het aantal zoekopdrachten of bezoekers te bepalen. Bereken hieruit ook
geen succespercentage. Een niet afgeronde zoekactie, bijvoorbeeld bij een
mislukte opvraag van de paperlijst, kan zonder uitkomst blijven.

Alleen vooraf vastgelegde keuzes tellen mee. Bij meerdere herkende doelgroepen
in één tekst blijft de vermelding van de doelgroep buiten de telling. Hetzelfde
geldt voor het niveau. De indeling kan een onderwerp missen of verkeerd duiden.
Doelgroep en sector tellen afzonderlijk mee wanneer iemand die zelf kiest.
In de lesgids gaat dit om de onderwijssector en de keuze voor klas of team
onder **Wie gaat ermee werken?** De Atlas maakt geen combinatie van thema,
begrip, doelgroep en sector. Wie aanbod voor
docenten zoekt, kan dat voor een collega doen. De cijfers geven dus
geen uitsluitsel over beroep, identiteit of werkplek.

### Welk woord valt op binnen ‘overig’?

Alleen als de gewone themalijst niets herkent, zoekt de browser het eerste
volledige woord uit `otherWords` in [analytics.js](../analytics.js) in de volgorde
waarin de bezoeker de woorden heeft ingevuld. De extra telling geldt alleen
voor maximaal 512 tekens met letters, spaties en eventueel een vraagteken
of uitroepteken aan het eind. De lijst maakt geen onderscheid tussen
hoofdletters en kleine letters. Er is geen extra telling bij cijfers,
e-mailadressen, webadressen, een onbekend woord zonder lijsttreffer of een
ontbrekende uitkomst. Alleen de vaste woordcode en de uitkomst tellen mee.

Bijvoorbeeld, als ‘toetsmatrijs voor burgerschap’ geen treffers geeft, telt
`zoekwoord-leeg-toetsmatrijs` naast `zoekthema-overig` en `zoekleeg-overig`.
Dat zegt niets over het resultaat voor ‘toetsmatrijs’ op zichzelf. Tel de
cijfers niet bij elkaar op. Een lege filter kan andere rijen tonen. Controleer
daarom het exacte voorvoegsel van iedere rij. Gebruik voor de evaluatie
alleen totalen in het privédashboard. Toets een vermoeden met een zelfbedacht
voorbeeld. Breid de woordenlijst alleen handmatig uit met openbare vakwoorden.
Importeer geen bezoekersvragen, namen of lijsten uit een statistiekdienst.

## Zoekselecties en lesmateriaal

Vergelijk de tellers binnen hetzelfde datumbereik. Elke teller neemt per geladen document hoogstens eenmaal toe.

| Vraag | Basis | Uitkomst |
|---|---|---|
| Levert zoeken iets op? | `route-zoekselectie` telt een uitgevoerde selectie op de zoekpagina met een zoekterm of actief filter. Ook een gedeelde selectie telt. | `route-zoekselectie-met-resultaat` telt minstens één treffer. `gebruik-zoeken-zonder-resultaat` telt nul treffers. Een bezoeker die de selectie wijzigt kan in hetzelfde document beide uitkomsten bereiken. |
| Kiezen lezers materiaal uit de lesgids? | `route-lesgids-bekeken` telt de geopende statische lesgids. | `route-lesgids-bron-gekozen` telt het activeren van een geverifieerde externe materiaallink in die gids. De opdracht zelf is ook op de pagina te gebruiken. |
| Wat gebeurt er op de detailpagina van een lesmateriaal? | `route-materiaaldetail-bekeken` telt een beschikbaar publiek materiaal met een eigen officiële externe bron, ook bij rechtstreeks openen. | `route-materiaaldetail-bron-gekozen` telt de keuze voor een eigen bron. `route-materiaaldetail-terug-zonder-bron` telt het gebruik van de teruglink in dezelfde tab vóór een eigen bronkeuze op die detailweergave. In één document kunnen meerdere materialen worden bekeken, met verschillende uitkomsten. |

Bronkeuze omvat activeren met het toetsenbord, een gewone klik of een middelklik. Gerelateerde kaarten tellen niet mee bij de eigen bronkeuze van een detailpagina. Sluiten van een tab, de terugknop van de browser en vertrek via andere links leveren geen terugkeersignaal. De tellers bevatten alleen de vaste categorienaam. Ze registreren geen stappen per persoon, zoektekst, materiaalcode of titel. De afzonderlijke ranglijst van gekozen materialen heeft een eigen telwijze.

## Keuzegids AI en toetsing

Filter Search Console op het exacte adres `https://aionderwijsatlas.nl/thema/ai-en-toetsing/` voor de vertoningen en klikken uit Google. Gebruik in GoatCounter de gebeurtenistotalen voor dezelfde periode.

| Vraag | Telling |
|---|---|
| Hoe vaak werd de gids geopend? | `gids-toetsing-open` telt nieuwe navigaties naar de gids. Herladen en teruggaan leveren geen nieuwe opening op. |
| Hoe vaak is vanuit de gids een Atlas-kaart gekozen? | Tel `gids-toetsing-kaart-waaier`, `gids-toetsing-kaart-toolkit` en `gids-toetsing-kaart-visie` bij elkaar op. Per opening telt alleen de eerste kaart. Deel deze som door de gidsopeningen voor het aandeel met een kaartkeuze. |
| Hoe vaak koos iemand rechtstreeks voor de website van een maker? | `gids-toetsing-bron` telt hoogstens één rechtstreekse bronkeuze per opening. Dezelfde opening kan ook een kaartkeuze opleveren. Houd de twee uitkomsten apart. |
| Wat levert de gedeelde LinkedIn-link op? | Deel het gidsadres met `?via=linkedin`. Vergelijk `gids-toetsing-linkedin-open` met `gids-toetsing-linkedin-keuze`. De tweede telt hoogstens één keuze voor een kaart of maker per opening van deze link. Een doorgestuurde kopie van dezelfde link blijft meetellen. |

De kaart- en LinkedIn-tellers starten bij de publicatie van deze aanvulling op 14 december 2026. De telling betreft openingen van de pagina. Binnen de pagina springen, doorklikken vanuit een afzonderlijke Atlas-kaart en daadwerkelijk gebruik in een les zijn hieruit niet af te leiden. De tellers bevatten alleen vaste categorieën.

# AI & Onderwijs Atlas Nederland

De AI & Onderwijs Atlas Nederland is een gratis, open en brongebaseerde wegwijzer voor bestaand aanbod rond AI in het onderwijs. Bezoekers kunnen een zoekterm combineren met een vakgebied, onderwijssector, thema, soort aanbod of doelgroep. [Bekijk lesmaterialen voor biologie in het voortgezet onderwijs](https://aionderwijsatlas.nl/#zoeken?vak=Biologie&sector=VO&type=materials).

- [Publieke Atlas](https://aionderwijsatlas.nl/)
- [Aanbod van A tot Z](https://aionderwijsatlas.nl/aanbod/) geeft elke publieke vermelding een eigen webadres. De beschrijving, aanbieder en officiële bronnen zijn leesbaar zonder JavaScript. De [JSON-catalogus](https://aionderwijsatlas.nl/aanbod/index.json) bevat dezelfde vermeldingen voor geautomatiseerd gebruik.
- [Hulp bij AI-vragen](https://aionderwijsatlas.nl/#praktijkgids) leidt per vraag naar lesmateriaal, keuzehulpen en bronnen voor schoolteams en onderzoekers. De [lesgids](https://aionderwijsatlas.nl/lesmateriaal/) laat docenten zelf een vak, leerdoel of activiteit invullen.
- [Open promotieplaatsen](https://aionderwijsatlas.nl/#promotieplaatsen) staan op volgorde van sluitingsdatum. Filter op land en onderwerp en deel de selectie met een collega.
- [Bijdragen en broncode](https://github.com/ECMW/ai-onderwijs-atlas-nederland)

## Uitgangspunten

- uitsluitend bestaand aanbod met een vastgelegde bron wordt publiek getoond;
- interne redactiesignalen en bronloze concepten horen niet in de publieke catalogus;
- filters binnen een groep werken als OR, verschillende groepen als AND;
- meerdere rollen, zoals Docent en Onderzoeker, kunnen gecombineerd worden;
- zoek- en filterstaat staat in de URL en is deelbaar;
- de startpagina helpt bij lesvoorbereiding, toetsontwerp, AI-afspraken, scholing, financiering en onderzoek of promoveren. De sectorkeuze werkt door in het aanbod en de filters.
- [Maak een toetsafspraak](https://ecmw.github.io/ai-onderwijs-atlas-nederland/#toetsafspraak) levert bij een eigen leerdoel een kopieerbare opdrachttekst op. Docenten kunnen de AI-hulp, inlevervorm en beoordeling afstemmen op hun opdracht.
- Met de [Teamproef met AI](https://ecmw.github.io/ai-onderwijs-atlas-nederland/#teamproef) kunnen onderwijsteams één les uitproberen en de reacties van de klas meenemen in hun volgende besluit. De proefkaart is te kopiëren, af te drukken en op uitdrukkelijke keuze in de eigen browser te bewaren.
- een vraag als “Een les over AI geven voor groep 7” combineert lesmateriaal en AI-geletterdheid met de zoekterm “groep 7”. De gekozen filters zijn zichtbaar en afzonderlijk te verwijderen;
- elk zoekresultaat heeft een knop **Delen via e-mail**, die een e-mailconcept opent met de titel, aanbieder en directe Atlas-link;
- bronknoppen benoemen de bestemming, bijvoorbeeld **Bekijk training** of **Bekijk materiaal**;
- op de detailpagina kopieert **Kopieer bronvermelding** de titel, aanbieder, eventuele publicatiedatum, officiële bronnen en Atlas-link; bij geblokkeerd klembord verschijnt selecteerbare tekst;
- **Overlegblad** bij de zoekresultaten maakt een afdrukbaar overzicht van alle matches, inclusief volledige zoekcriteria, sortering en bronlinks; via de afdrukdialoog kan het ook als PDF worden opgeslagen;
- met **Kies voor vergelijking of overleg** zet u twee of meer vermeldingen naast elkaar. De vergelijking kan gelijke kenmerken verbergen en is deelbaar met collega's. [Bekijk twee lessen voor het vo](https://ecmw.github.io/ai-onderwijs-atlas-nederland/#vergelijken?item=codeerschool-behind-the-chat-nl&item=mediawijs-edubox-artificiele-intelligentie).
- in [Mijn profiel](https://aionderwijsatlas.nl/#mijn-atlas) kunt u uw rol, sector of vak bewaren voor uw volgende bezoek in dezelfde browser. **Doorzoek de hele Atlas** opent het volledige aanbod. U kunt uw voorkeuren zelf wijzigen of wissen;
- er zijn geen cookies, externe autocomplete of eigen backend nodig;
- GoatCounter telt bezoeken en vaste categorieën voor zoekinteresse en resultaten.
  Bij ‘overig’ kan één herkenbaar woord uit een vaste onderwijswoordenlijst
  samen met de uitkomst meetellen. De browser deelt geen vrije tekst of opgeslagen profiel. Bewust gekozen doelgroepen,
  sectoren, thema’s, aanbodsoorten en scholingsvormen tellen afzonderlijk mee.
  De website toont geen openbaar bezoekentotaal.
  Het uitgebreide dashboard is privé en de koppeling kan worden uitgeschakeld.

Een vermelding is geen goedkeuring, kwaliteitsbeoordeling of aanbeveling. De Atlas
presenteert vaste feitelijke velden. Kosten, toegang en commerciële aard zijn
afzonderlijke gegevens; onbekende informatie wordt niet ingevuld op basis van de
naam, rechtsvorm of prijs van een aanbieder.

### Uitgelicht op de startpagina

Vanaf maandag 23 november 2026 toont de startpagina elke veertien dagen één activiteit. De wissel valt op maandag om 00.00 uur Nederlandse tijd en werkt ook zonder nieuwe publicatie. Vanaf de tweede editie brengt **Vorige keer** bezoekers rechtstreeks naar de vorige activiteit.

De activiteiten staan in `SPOTLIGHT_TOPICS` in `catalog.js`. De volgorde herhaalt zich na de laatste activiteit. Leg voor een onderbouwde redactionele keuze de startdatum en onderwerpcode vast in `SPOTLIGHT_SELECTIONS`. De tests controleren dat twee opeenvolgende edities verschillende onderwerpen hebben. Met een lege onderwerpenlijst vervalt het blok. De [dagelijkse beheerinstructie](docs/daily-maintenance.md#uitgelicht-om-de-twee-weken) beschrijft de afweging.

## Nieuwe bijdragen

Via **Nieuwe bijdragen** ziet een bezoeker wat recent aan de Atlas is toegevoegd.
**Nieuw in de Atlas** gebruikt de eerste geldige toevoegdatum in de
wijzigingsgeschiedenis. **Recent gepubliceerd** gebruikt de vastgelegde
publicatiedatum bij de aanbieder. Een latere broncontrole maakt bestaand aanbod
niet opnieuw nieuw; ontbrekende datums blijven als onbekend herkenbaar.

## Techniek en data

De website is statische HTML, CSS en vanilla JavaScript. Er is geen applicatieserver nodig. De canonieke bron is `data/records.json`; de publieke browserprojectie staat in `data/data-v2.js` als `window.ATLAS_RECORDS`.

Het datamodel en de toegestane enums staan in [docs/data-model.md](docs/data-model.md). De publieke export bevat alleen records met een officiele bron en een bevestigde verificatiestatus.

## Kennis- en bronnenbibliotheek

Naast de directe aanbodbronnen onderhoudt de repository een permanente,
claimgerichte [kennis- en bronnenbibliotheek](sources/README.md). Deze index
onderscheidt bindend recht, beleid, niet-bindende guidance, vrijwillige
standaarden en wetenschappelijk bewijs, inclusief beperkingen, controledatum en
status. `sources/claim-links.json` maakt belangrijke onderbouwing, tegenbewijs en
evidence gaps controleerbaar zonder de publieke catalogus met verwijzingen te
overladen. Het operationele `data/sources.json` blijft uitsluitend bestemd voor
bronmonitoring en ontdekking.

## Dagelijks onderhoud

De sectie [Papers over AI en onderwijs](https://aionderwijsatlas.nl/#papers) toont de publicatiedatum, auteurs en DOI. De actuele selectie en de laatste geslaagde controle per tijdschrift staan in dezelfde publieke editie. De ochtendronde van het bestaande brononderhoud vraagt om 06.17 UTC een verversing aan via GitHub Pages. Daarvoor hoeft er geen computer van een beheerder aan te staan.

Voor [Computers & Education](https://www.sciencedirect.com/journal/computers-and-education) levert OpenAlex de kandidaten van de afgelopen 60 dagen. De Atlas controleert de tijdschriftidentiteit en vraagt de titels en auteurs op bij Crossref. Een precieze online publicatiedatum van de uitgever gaat voor. Als die ontbreekt, staat bij het artikel dat de datum van [OpenAlex](https://help.openalex.org/data/works/attributes/#publication_date) komt. Deze kan op de DOI-registratie zijn gebaseerd. Een maand of jaartal volstaat niet. De Atlas koppelt een paper aan een publieke kaart als de officiële DOI-link overeenkomt.

De verversing gebruikt `scripts/paper_sources.py` en `scripts/update_papers.py`. De ingecheckte `data/papers.json` is de starteditie. Gewone publicaties nemen de meest recente gecontroleerde editie per tijdschrift over. Als een bron onbereikbaar is, blijven de laatste geslaagde resultaten en hun oorspronkelijke controledatum beschikbaar. GitHub controleert de checksum van de gepubliceerde selectie. De optie `refresh_papers` in de bestaande Pages-workflow kan dezelfde verversing op aanvraag uitvoeren.

Bezoekersmeting staat los van brononderhoud. De inrichting, telwijze,
privacyinstellingen en activatiestappen staan in
[dagelijkse bezoekersmeting](docs/visitor-statistics.md). De telling werkt op de
publieke Atlas onafhankelijk van de laptop.

De Atlas heeft verschillende onderhoudsroutes:

- de bestaande GitHub-workflow controleert geregistreerde bronnen driemaal per dag om 06:17, 11:17 en 16:17 UTC en bewaart signalen en bewijs in het rapport bij de run. Deze controle werkt ook met de laptop uit;
- de aanvullende cloudverkenning controleert begrensd concrete officiële detailpagina's. Alleen complete, bronbewezen nieuwe aanvullingen gaan door dezelfde strikte toelating als inzendingen via het GitHub-formulier; overige vondsten blijven ter beoordeling;
- de gemachtigde Atlas-actualisator onderzoekt gemelde gebruiksproblemen, controleert wijzigingen in bestaand aanbod en vult concrete leemten aan. Alleen eigen, volledig geverifieerde pull requests kunnen na de verplichte controles worden samengevoegd. De eigenaar krijgt een gerichte vraag zodra voor de afhandeling een eigen besluit nodig is;
- aanvullingen via het GitHub-formulier worden onmiddellijk getoetst aan de strikte bron- en publicatieregels. Alleen volledig toegelaten aanvullingen mogen via een eigen bot-PR automatisch worden verwerkt; twijfelgevallen blijven buiten de publieke Atlas.

De dagelijkse actualisator stopt zonder merge bij een dirty worktree, conflicten,
mislukte checks, onduidelijke bronnen, mogelijke doublures of andere materiële
onzekerheid. De GitHub-inzendingen gebruiken een aparte route met onveranderlijke
kandidaatcommits, twee geslaagde controles van dezelfde commit en een laatste
bronhercontrole vóór samenvoegen. Gewijzigde inzendingen worden niet stilzwijgend
doorgezet; een gewijzigde hoofdbranch vereist een nieuwe kandidaat en controles.
Correcties, feedback, willekeurige externe PR's en signaalvoorstellen vallen niet
onder deze automatische toelating. Zie:

- [dagelijkse onderhoudsarchitectuur](docs/daily-maintenance.md);
- [voorbeeld van het dagrapport](docs/example-daily-report.md);
- [bronbeleid](docs/source-policy.md);
- [redactioneel beleid](docs/editorial-policy.md).

## Huisstijl

De Atlas gebruikt de herbruikbare huisstijl **Strand**: Aptos, olijfgroen, beige, grijs en blauwgrijs. De tokens staan in `brand.css` en kunnen ook voor `www.evawillems.nl` worden gebruikt. Zie [docs/brand-guide.md](docs/brand-guide.md).

## Lokaal openen en testen

Open `index.html` rechtstreeks of start een eenvoudige lokale webserver. Voer voor een inhoudelijke wijziging uit:

```text
python scripts/validate_sources.py
python scripts/validate_data.py
python scripts/generate_data.py
python scripts/quality_gate.py --strict
python -m unittest discover tests -v
```

De onderhoudstests gebruiken lokale fixtures en zijn niet afhankelijk van live websites. De dagelijkse workflow kan in GitHub handmatig worden gestart via **Actions > Daily Atlas maintenance review > Run workflow**.

Voer `generate_data.py` ook uit na wijzigingen aan JavaScript of CSS: dit koppelt
de browsercacheversie van ieder geladen bestand aan de inhoud. Commit de
gegenereerde data en `index.html` samen. Publicatie valideert de vastgelegde
bestanden en maakt ze niet opnieuw aan.

De generator zet `metadata.updated` op de werkelijke generatiedatum in Nederlands
formaat. Dit is de datum bij **Bijgewerkt** in de footer. De `lastVerified`-datum
van ieder bronrecord blijft onaangetast. Een controle zonder nieuwe generatie,
een browserbezoek of het opnieuw uitrollen van dezelfde editie verschuift deze
datum niet. De dagelijkse actualisator moet de generator bij echte wijzigingen
uitvoeren en de resulterende metadata meenemen in de PR.

GitHub Pages gebruikt **GitHub Actions** als publicatiebron. Alleen de workflow
**Validate and deploy Pages** publiceert, na datavalidatie, de strikte quality
gate, alle regressietests en JavaScript-controle van het publicatiepakket.
Zet Pages niet terug op publicatie vanaf een branch: die route kan controles
omzeilen. Een lege dataset, coderingsschade, afwijkende projectie of verouderde
cacheversie blokkeert publicatie. Bij een laadfout toont de website een
herlaadmogelijkheid in plaats van nul bronrecords.

## Beschikbaarheid en herstel

**Monitor Atlas availability** draait op GitHub met een geplande frequentie van
vijf minuten, ook wanneer de laptop uitstaat. De controle haalt de gepubliceerde
HTML en assets op en test gegevens, JavaScript en de werkelijke opstartvolgorde.
Alleen tweemaal dezelfde inhoudelijke fout bij dezelfde release kan automatisch
herstel starten. Netwerkonzekerheid, een veranderende release, een gewijzigde
hoofdbranch of een lopende publicatie leiden niet tot herstel.

Herstel publiceert uitsluitend de gecontroleerde basisversie uit
`config/site-recovery.json`. Het zet `main` of de Gitgeschiedenis niet terug en
wordt hoogstens eenmaal per hoofdbranchcommit geprobeerd. De oudere editie kan
minder records en functies bevatten. `release.json` maakt zichtbaar welke
broncommit daadwerkelijk is gepubliceerd; iedere publicatie wordt daarna live
gecontroleerd.

Bij een fout of onuitvoerbare controle houdt de monitor één GitHub-incident bij
met label `atlas-beschikbaarheid`. Ongewijzigde signalen veroorzaken geen nieuwe
comments. Na herstel volgt één bericht en sluit het incident. Mail- en
pushmeldingen hangen af van de GitHub-notificatie-instellingen.

Vijf minuten is de ingestelde frequentie, geen gegarandeerde reactietijd. GitHub
kan runs vertragen of laten vervallen en schakelt geplande workflows in publieke
repositories na 60 dagen zonder repositoryactiviteit uit. Zie de
[GitHub-uitleg over schedules](https://docs.github.com/en/actions/reference/workflows-and-actions/events-that-trigger-workflows#schedule)
en het [releaseproces](docs/release-process.md).

## Bijdragen

Een aanvulling beschrijft bestaand AI-onderwijsaanbod met een directe officiële
bron. Bekende bronautoriteit, letterlijke feitelijke brononderbouwing en geslaagde
technische controles zijn voorwaarden voor automatische toelating. Onbekende of
onvoldoende onderbouwde gegevens worden niet als vaststaand gepubliceerd. Zie
[CONTRIBUTING.md](CONTRIBUTING.md).

## Licentie en maker

De Atlas is gemaakt door E.C.M. Willems. Contact: `evac.m.willems@proton.me`. Zie [LICENSE](LICENSE) voor de licentievoorwaarden.

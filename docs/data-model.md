# Datamodel v2

De canonieke dataset is `data/records.json`. Verplichte velden zijn `id`, `title`, `recordType`, `status` en `verificationStatus`.

Enums:

- recordType: `organization`, `programme`, `product`, `service`, `guidance`, `training`, `book`, `subsidy`, `funding_call`, `pilot`, `practice_example`, `community`, `standard`, `legislation`, `policy_document`, `research_project`, `identified_need`, `white_spot`.
- status: `available`, `pilot`, `in_development`, `planned`, `open_call`, `closed_call`, `archived`, `needs_verification`, `identified_need`, `unknown`.
- verificationStatus: `verified`, `recently_checked`, `stale`, `changed`, `broken_source`, `needs_review`.
- accessType: `public`, `registration_required`, `paid`, `restricted`, `unknown`.
- costType: `free`, `paid`, `freemium`, `unknown`.
- commercialStatus: `commercial`, `non_commercial`, `unknown`. Dit veld is aanvullend; een ontbrekend veld in oudere records betekent `unknown`.
- sourceType: `official`, `authoritative`, `secondary`.

Status beschrijft het aanbod; verificatiestatus beschrijft de betrouwbaarheid en actualiteit van de registratie. De configureerbare redactionele norm is `VERIFICATION_STALE_DAYS = 90`.

## Commerciële aard en brononderbouwing

`commercialStatus` staat los van `costType`, `accessType`, het recordtype en de naam of rechtsvorm van de aanbieder. Gratis aanbod kan commercieel zijn; een betaalde opleiding bij een onderwijsinstelling is niet op grond van de prijs als commercieel te classificeren. De Atlas leidt dit veld niet automatisch uit andere velden af.

- `commercial`: commercieel aanbod, met vastgelegde officiële brononderbouwing.
- `non_commercial`: niet-commercieel aanbod, met vastgelegde officiële brononderbouwing.
- `unknown`: commerciële aard niet vastgesteld. Een oud ontbrekend veld heeft dezelfde betekenis en is geen impliciete kwalificatie als niet-commercieel.

Publiek verschijnt alleen **Commercieel aanbod**, bij `commercial` met geldige
brononderbouwing. Andere waarden leveren geen badge, feitveld of toelichting
over commerciële aard op. Kosten en toegang blijven apart zichtbaar. Het
ontbreken van een label bevestigt geen niet-commerciële aard; de drie mogelijke
classificaties blijven in de canonieke registratie behouden.

Bij een vastgestelde aard is `commercialEvidence` verplicht:

```json
{
  "url": "https://aanbieder.example/over-het-aanbod",
  "note": "Feitelijke onderbouwing van de kwalificatie uit deze officiële bron.",
  "checkedOn": "2026-09-09"
}
```

`url` moet een publieke HTTPS-bron zonder inloggegevens zijn. `note` bevat 10–1200 tekens brononderbouwing zonder HTML. `checkedOn` is een geldige controledatum in `JJJJ-MM-DD`, niet in de toekomst. Bij `unknown` blijft `commercialEvidence` afwezig of `null`. De gegevens- en publicatiecontroles toetsen deze structuur. De inhoudelijke juistheid van een beheerde classificatie moet uit de vastgelegde broncontrole blijken.

De automatische route voor nieuwe bijdragen stelt strengere eisen: de bron moet bij de bekende aanbieder horen, volledig uitgelezen worden en de letterlijke onderbouwende zin moet de commerciële of niet-commerciële aard van het aanbod expliciet benoemen. Een prijs, bedrijfsvorm, algemene licentievoorwaarde of aangevinkte keuze geldt niet als zelfstandig bewijs. Twijfelgevallen blijven ter beoordeling; er wordt geen persoonlijk akkoord van Eva toegekend.

## Subsidies en calls

Leg de organisaties vast die formeel mogen aanvragen in `applicantTypes` en beschrijf de
voorwaarden in `eligibility`. De onderwijssector en de doelgroep van een project kunnen
verschillen van de partij die de aanvraag indient. Maak bij bedragen onderscheid tussen het
maximum per aanvraag en het totale budget van een ronde. Gebruik een officiële bron voor de
specifieke ronde wanneer die beschikbaar is.

`applicationDeadline` bevat de sluitingsdatum bij de verstrekker. Als de bron ook de
sluitingstijd en tijdzone noemt, leg die dan vast in `applicationDeadlineAt`, bijvoorbeeld
`2026-12-01T14:00:00+01:00`. Vanaf dat tijdstip toont de Atlas de ronde als gesloten.
Als alleen de datum bekend is, blijft de bestaande daggrens gelden. Bij een doorlopende
regeling horen tussenliggende ophaalmomenten en een eventueel subsidieplafond in
`availabilityText`. Gebruik een ophaalmoment uitsluitend als einddeadline als de
verstrekker die datum ook uitdrukkelijk als einde van de ronde noemt.

## Bijeenkomsten in de agenda

Bij een training met één startmoment gebruikt de agenda standaard `startDate`.
Voor afzonderlijke edities bevat `trainingDetails.startDates` de losse startdata
in oplopende volgorde, zonder herhaling. Laat bij die edities `startDate` en
`endDate` op recordniveau leeg. Uit een einddatum volgt geen extra bijeenkomst.

Gebruik bij `trainingDetails.format` gelijk aan `Met begeleider` desgewenst
`trainingDetails.sessions` voor de momenten die de organisator bevestigt.
Elke bijeenkomst heeft een geldige kalenderdatum en een korte, niet-lege
Nederlandse tekst voor de agenda. Benoem bij een vervolg of losse inschrijving
mogelijk is als de organisator dat expliciet vermeldt.

```json
{
  "format": "Met begeleider",
  "participation": "Inschrijven voor de hele reeks",
  "sessions": [
    {"date": "2027-02-19", "label": "Online introductie"},
    {"date": "2027-02-26", "label": "Vervolgsessie voor deelnemers aan de reeks"}
  ]
}
```

De lijst bevat minimaal één datum in `JJJJ-MM-DD`. De datums zijn uniek
en staan in oplopende volgorde. Als `startDate` of `endDate` is opgegeven,
vallen alle bijeenkomsten binnen die grenzen, inclusief de grensdagen.
Bij een lopende reeks volstaan de bevestigde, nog komende momenten.
Bij losse edities moeten alle datums uit `startDates` ook in `sessions` staan.
Vervolgdata mogen erbij. De agenda gebruikt `sessions` met voorrang op
`startDates` en `startDate`, zodat elk moment maar één keer verschijnt.

### Voor iedereen toegankelijk en inschrijving open

Controleer bij elke agendaronde eerst welke openbare inschrijvingen binnenkort
verlopen. Bezoek de officiële editie en de aanmeldroute tot en met het openbare
formulier, zonder iets te versturen. Leg alleen een bevestiging vast als de
organisator alle geïnteresseerden verwelkomt en aanmelding voor die datum
mogelijk is. Onderbouw beide punten in de broncontrole of wijzigingshistorie.
Een onderwijsdoelgroep als inhoudelijke focus sluit andere bezoekers niet uit.
Een verplichte instelling, functie, kwalificatie, uitnodiging of lidmaatschap
doet dat wel. Een algemeen verkrijgbaar account of deelnameprijs mag, mits de
voorwaarden op de kaart staan. Neem geen wachtlijsten, volle groepen, directe
deelnamelinks zonder inschrijving of onbevestigde vervolgdata op in de selectie.

Gebruik bij `registration_required` in `trainingDetails` het optionele veld
`publicRegistration`. Voor een reeks met één gezamenlijke registratie kan dit
er zo uitzien.

```json
{
  "checkedOn": "2026-12-14",
  "dates": ["2027-01-21", "2027-02-18", "2027-03-18"],
  "validBefore": "2027-01-21"
}
```

`dates` bevat alleen gecontroleerde agendadata in oplopende volgorde. Laat weg
wat nog niet open is. `checkedOn` is de dag waarop zowel toegang als registratie
is bevestigd. Een controle van alleen de link of kaart verlengt deze datum niet.
`validBefore` is de eerste dag waarop de bevestiging vervalt, bijvoorbeeld de
sluitingsdag of bij één gezamenlijk formulier de eerste bijeenkomst. Laat dit
veld weg als er geen eerdere grens is. Dit is geen door de organisator
gepubliceerde deadline. De selectie vervalt ook op de dag van de bijeenkomst
zelf en na 14 kalenderdagen inclusief de controledag, gerekend in Nederland.

Hercontroleer uiterlijk voor het verstrijken van die termijn. Werk bij een
gewijzigde reeks datums en bewijs samen bij. Verwijder bij sluiting, twijfel of
een wachtlijst de betreffende datum of het hele veld als er niets overblijft.
De gewone agenda blijft onafhankelijk van deze bevestiging werken.

## Vakgebied

`subjects` is een optionele lijst met Nederlandse vaknamen, bijvoorbeeld `["Biologie", "Wiskunde"]`.
Leg een vak vast als de les het vak behandelt of als de officiële bron een concrete toepassing in
dat vak beschrijft. Een Engelstalig werkblad over biologie krijgt bijvoorbeeld `Biologie` als
vak en `en` als taal. Gebruik dezelfde schrijfwijze als in vergelijkbare records. Wanneer er
geen specifiek vak is onderbouwd, blijft het veld leeg of ontbreekt het.

Bezoekers typen hun eigen vak in **Vakgebied** en passen het toe met Enter of de knop
**Toepassen**. Zowel het filter als **Mijn profiel** biedt de browser dezelfde alfabetische
suggesties uit de vaklabels van het openbare aanbod. Bij een bestaande vaknaam gebruikt de Atlas de vastgelegde vakindeling.
Eigen Atlas-werkbladen uit `data/worksheets.json` leveren ook vaksuggesties en tellen afzonderlijk mee in zoeken en Mijn profiel. Een vak dat alleen op een werkblad staat, blijft voor de externe catalogus een vrije tekstselectie.
Een andere invoer zoekt de getypte woorden in titel, beschrijving, doel, trefwoorden,
thema's en lesactiviteiten. De zoekterm bovenaan en de andere filters blijven actief.
Leegmaken en toepassen verwijdert het vakfilter.

Een link zoals `#zoeken?sector=VO&vak=Biologie&type=materials` opent lesmaterialen
voor biologie in het voortgezet onderwijs. Bestaande links met meerdere vastgelegde
vaknamen blijven werken en tonen vermeldingen voor elk van die vakken.

## Aanbodvorm voor publieksfilters

Boeken gebruiken `recordType: book`, `legacyType: Boek`, een uniek en rekenkundig geldig ISBN-13 en minimaal één auteur. Het veld `bookCategory` onderscheidt `reading` (leesboeken en essays), `study` (studieboeken en leerwerkboeken) en `practice` (praktijk- en handboeken). De sectie Boeken beperkt zich tot Nederlandstalige titels die rechtstreeks over AI, onderwijs of leren gaan, plus fundamentele werken over data, algoritmische macht, digitale infrastructuur, publieke waarden of menselijke oordeelsvorming met een expliciet beschreven betekenis voor onderwijsbestuur. Opname is geen aanbeveling of effectbewijs; bij indirecte of tijdgevoelige titels benoemt `notes` de overdrachts- en actualiteitsgrens.

De pagina **Boeken en materialen** ontsluit daarnaast een selectie bestaande
Nederlandstalige records met `offerCategory: materials`, met een verwijzing
naar alle les- en werkmaterialen. Deze selectie gebruikt dezelfde canonieke
records en maakt van een lespakket of toolkit geen boek met ISBN.

`offerCategory` is een optionele redactionele indeling van de vorm, naast het
bestaande `recordType`. Toegestane waarden zijn `software`, `materials` en
`knowledge`. De website toont **Les- en werkmaterialen** en **Handreikingen,
kennisbanken en ondersteuning**. De categorie `software` blijft in de canonieke
gegevens bewaard; de 12 bestaande softwarevermeldingen zijn publiek uitgesloten.

- `software`: een AI-toepassing of AI-werkomgeving om daadwerkelijk te gebruiken.
  Ook aanbod in ontwikkeling kan hieronder vallen; beschikbaarheid blijft apart.
- `materials`: lessen, werkbladen, kaarten, spellen, vragenlijsten, scans en
  andere materialen waarmee gebruikers zelf werken. Een online scan of
  promptverzameling is daardoor niet automatisch AI-software.
- `knowledge`: uitleg, bronnenverzamelingen, catalogi, advies en toegang tot
  ondersteuning. Een portaal naar trainingen is geen afzonderlijke training.

Een indeling kan uit de bestaande gecontroleerde beschrijving volgen. Leg deze
redactionele wijziging vast in `changeHistory`; wijzig `lastVerified` niet zonder
nieuwe broncontrole. De indeling zegt niets over kwaliteit, veiligheid of
verantwoord gebruik. Bronverwijzingen, beschikbaarheid en onzekerheid blijven
zelfstandig zichtbaar.

Bij handreikingen zonder expliciete indeling gebruikt de interface `knowledge`.
Bij oudere producten of voorzieningen zonder indeling toont de interface
**Aanbodvorm nog niet ingedeeld**. Nieuwe bijdragen worden niet op grond van hun
naam automatisch als AI-software aangemerkt. Alle overige recordsoorten behouden
hun eigen herkenbare keuze, waaronder trainingen, subsidies en praktijkvoorbeelden.

De publieke filterwaarden zijn korte sleutels (`type=materials`,
`type=knowledge`), zodat komma's in een weergavenaam geen extra filters veroorzaken.
Oude URL's met bijvoorbeeld `type=Hulpmiddel`, `type=Voorziening` of
`type=Handreiking` behouden hun selectie binnen het resterende publieke aanbod. Kaarten, detailpagina's
en nieuwe filters gebruiken de nieuwe vormnamen.

## Redactionele uitsluiting van publieke weergave

Het optionele object `publicationExclusion` bevat een niet-lege `reason` en een
beslisdatum `decidedOn` in `JJJJ-MM-DD`. De aanwezigheid sluit een record uit van
de publieke browserprojectie, zoekindex en interface. De canonieke dataset blijft
bewaard en is in het openbare repository en de huidige downloadbare sitebestanden
beschikbaar; deze uitsluiting is geen vertrouwelijkheidsgrens. Ook een onjuist ingevulde uitsluiting
wordt nooit als toestemming tot weergave behandeld; de datavalidatie blokkeert
dan de release.

Bij een vastgestelde dubbele vermelding kan `publicationExclusion.duplicateOf`
verwijzen naar de behouden publieke record-ID. De generator neemt alleen deze
doorverwijzingen op in `metadata.recordRedirects`, zodat bestaande detailpagina-links
blijven werken. De releasecontrole blokkeert ontbrekende of uitgesloten doelen,
verouderde doorverwijzingen en dubbele publieke titels bij dezelfde aanbieder,
ook wanneer de recordtypen verschillen. Een gedeelde bron of vergelijkbare titel
alleen is geen bewijs dat twee materialen hetzelfde zijn.

Op 9 september 2026 zijn op verzoek van Eva de 12 zelfstandige
softwarevermeldingen uitgesloten om verwarring over de reikwijdte te voorkomen.
De canonieke records, relaties, broncontrole en beschikbaarheid blijven bewaard.
Terugplaatsen vergt een expliciet redactioneel besluit; een nieuwe broncontrole
heft de uitsluiting niet op.

## Vaste neutrale informatievelden

Elke vermelding gebruikt dezelfde feitelijke velden: titel, aanbieder, soort aanbod, functie, doelgroep, sector, thema, beschikbaarheid, kosten, toegang, officiële bron en controledatum. Ontbrekende informatie blijft herkenbaar als onbekend. Commerciële aard wordt alleen getoond bij onderbouwd commercieel aanbod, zoals hierboven beschreven. `purpose` legt de opgegeven functie vast; `description` blijft beschikbaar voor compatibiliteit en broncontrole. Nieuwe automatische bijdragen bevatten daarin alleen volledige, feitelijke bronzinnen. Wervende superlatieven, garanties en koopoproepen worden niet automatisch verwerkt, ook niet wanneer de aanbieder ze zelf publiceert.

Een vermelding is geen goedkeuring, kwaliteitsbeoordeling of aanbeveling door de Atlas of Eva. De commerciële kwalificatie is informatie over de aard van het aanbod, geen kwaliteitsoordeel. Bestaande records worden door deze modeluitbreiding niet massaal geherclassificeerd.

Relaties staan los in `data/relations.json` met `sourceId`, `relationType`, `targetId`, `sourceUrl` en `verificationStatus`. Toegestane relatietypen zijn `offered_by`, `part_of`, `funded_by`, `relevant_for`, `related_to`, `replaces`, `successor_of`, `based_on`, `implements`, `governed_by`.

## Duur van oorspronkelijk lesmateriaal

Een record met `offerCategory: materials` kan `sourceMinutes` bevatten als de maker
de duur van het volledige gelinkte materiaal expliciet in hele minuten opgeeft.
Laat het veld weg bij een schatting, bandbreedte of duur van alleen een onderdeel.
De materiaalkaart in de lesgids gebruikt deze duur. Een lesstart kan dezelfde duur
gebruiken als die naar dezelfde primaire bron verwijst. Voor een afzonderlijk
onderdeel telt alleen de duur die voor dat onderdeel is vastgelegd.

## Lesstart van de Atlas

Een vermelding kan één redactionele werkvorm bevatten in `lessonStart`. De
velden `level` en `sectors` beschrijven het toepassingsniveau van deze werkvorm
binnen het bereik van het bronrecord. `question`, `preparation`, `task` en
`reflection` bevatten de lesvraag, voorbereiding, klasopdracht en nabespreking.
`sourceUrl` verwijst naar een bestaande officiële lesbron van de vermelding.
Beschrijf bij nieuwe lesstarts in `learningGoal` wat de leerling na de opdracht
kan uitleggen of laten zien. Geef de werkvorm in enkele woorden aan in
`activityType`. Gebruik `sourceMinutes` alleen als de aanbieder voor de volledige
gekoppelde bronles een duur in hele minuten vermeldt. Laat het veld weg bij een
onbekende duur, een bandbreedte of een schatting. De redactionele lesstart kan
korter zijn. Oudere lesstarts zonder deze drie velden blijven geldig.
De interface schrijft de werkvorm toe aan de Atlas en noemt de aanbieder van
het bijbehorende materiaal. Een selectie op sector gebruikt het niveau van de
werkvorm, ook wanneer de volledige collectie meerdere sectoren beslaat.

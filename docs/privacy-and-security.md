# Privacy en veiligheid

De Atlas publiceert brongebaseerd aanbod en bevat geen geheime backend. GitHub Actions heeft minimale
rechten; tokens blijven in GitHub Secrets. Externe tekst wordt niet als HTML uitgevoerd. Netwerkcontroles
zijn begrensd, beleefd en fouttolerant. Reviewvoorstellen en externe bijdragen kunnen niet automatisch
publiceren.

De door de eigenaar gemachtigde Atlas-actualisator mag alleen eigen wijzigingen publiceren via een
pull request met volledige validatie en verplichte groene checks. Zij mag geen branchbescherming verlagen,
checks omzeilen of bij brononzekerheid mergen.

## Mijn profiel

De Atlas bewaart gekozen rollen, sector en vak in de browser op het apparaat van de bezoeker. Er is geen e-mailadres of wachtwoord nodig. Op een gedeeld apparaat kan de volgende gebruiker van hetzelfde browserprofiel deze voorkeuren zien. De bezoeker kan het profiel wissen via **Mijn profiel**. Zoekmachines en de openbare JSON-catalogus krijgen dezelfde openbare vermeldingen voor iedereen.

## Bijdragen via het formulier

Via **Bijdragen & feedback** kan een bezoeker zonder account een voorstel,
correctie of reactie versturen. Het formulier draait op een apart ontvangstpunt.
GitHub bewaart de inzending in een besloten wachtrij voor beoordeling. Het formulier
vraagt naar een titel, een openbare link en een toelichting. Gebruik openbare
informatie en laat persoonsgegevens en vertrouwelijke details weg.

## Optionele bezoekersmeting

De Atlas gebruikt Eva’s private GoatCounter-dashboard met het profiel Sessions.
De publieke editie toont geen bezoekenteller. De startpagina, de lesgids met
sectoroverzichten, de publieke materiaalkaarten en de keuzegids AI en toetsing
gebruiken het vaste Atlas-pad voor de bezoektrend. De proef met het meten van
herkomst, laadtijd en gebruik loopt in deze versie door zonder vaste einddatum.

Bij een zelf ingevoerde en bevestigde zoekopdracht in de hoofdzoekbalk of
het veld voor de lesvraag in de lesgids herkent de browser lokaal een thema
en eventueel een begrip uit een vaste lijst. Ook de vermelding van een
onderwijsniveau of doelgroep kan apart meetellen. De meting leest geen
zoektekst uit gedeelde links en verstuurt geen toetsaanslagen.
De Atlas telt per thema ook of er treffers waren, resultaten ontbraken of
de zoekopdracht direct naar een andere pagina leidde. Handmatig gekozen
doelgroepen en onderwijssectoren tellen afzonderlijk mee, ook de keuze voor
klas of team in de lesgids. Dit geldt ook voor de gekozen onderwerpcategorie,
aanbodsoort en scholingsvorm in de catalogus. Deze keuzes geven een aanwijzing
voor wie iemand zoekt. Daaruit is het beroep van de bezoeker niet vast te stellen.

Voor deze tellingen ontvangt GoatCounter alleen vooraf bepaalde codes en
labels, elk hoogstens eenmaal per geladen document. De Atlas stuurt geen
ingetypte vraag, vrije tekst, opgeslagen profiel of combinatie van voorkeuren
mee. Bij een onbekend thema telt de vaste themacategorie `overig` mee.
De browser kan dan hoogstens één woord uit een tweede, vooraf gecontroleerde
onderwijswoordenlijst herkennen. De vaste code vermeldt het woord en de
uitkomst. Bij een vraag van één herkend woord kan de code daardoor hetzelfde
woord tonen. Er is geen aanduiding of dit de hele vraag was. Onbekende woorden
blijven op het apparaat, ook als er geen resultaat is. De meting verstuurt
ook geen hashes van zulke woorden.
De zoekfunctie zelf kan zoals voorheen een selectie opnemen in het
deelbare adres en in de browsergeschiedenis. Controleer het adres vóór het delen.

Op materiaalkaarten worden de openbare materiaalcode en, indien beschikbaar,
het vaste deellabel LinkedIn of WhatsApp gebruikt om openingen en een eerste
klik op een officiële bron te tellen. Een link zonder label kan een herkenbare
verwijzer van deze platforms hebben. De browser bepaalt het kanaal lokaal.
URL-querystrings, fragmenten en verwijzende websites worden niet meegestuurd.
De meetverzoeken gebruiken geen cookies, inloggegevens, browseropslag of
extern JavaScript.

GoatCounter ontvangt bij een meetverzoek het IP-adres en browserkenmerken
(User-Agent). De dienst gebruikt die tijdelijk om herhaalde bezoeken te
herkennen en houdt totalen per browser en besturingssysteem bij.
Bij de controle op 16 december 2026 stond de opslag van individuele
paginaweergaven uit. Dit geeft geen garantie dat er nergens persoonsgegevens
worden verwerkt. Zie het [privacybeleid van GoatCounter](https://www.goatcounter.com/help/privacy).
De website toont na activering een korte toelichting in de footer.

Do Not Track, Global Privacy Control, automatische browsercontroles, lokale
kopieën en ingesloten pagina's worden uitgesloten van de meting. Een
geblokkeerd of mislukt meetverzoek beïnvloedt het aanbod en zoeken niet.
Zie [de inrichting en telwijze](visitor-statistics.md).

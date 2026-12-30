import { defaultEnergyRules } from './legends-energy.js'

// The game, coach view and searchable FAQ share the same explanations.
export const shopUpgradeExample = 'Du betalar bara mellanskillnaden inom samma serie. Om Elite till exempel är värd 200 mynt och Apex kostar 400 betalar du 200 mynt för att byta från Elite till Apex. Du behåller båda. Den bästa modellen du äger ger avdraget även om du använder en annan. Det gäller också tillbehör.'
export const shopRefundExample = 'När vi införde uppgraderingar fick betaspelare som betalat för mycket rätt till en engångsåterbetalning. Den sker automatiskt när du öppnar spelet. Senare prisändringar ger ingen återbetalning. Du behåller dina köp, nivåpoäng och Gainz. Under hjälpen i Simbutiken ser du hur mycket du har fått tillbaka.'
export const legendsTrainingFaq = [
  {
    question: 'Hur väljer jag ett mål i spelet?',
    answer: 'Välj ett mål i introduktionen, hos Min tränare eller under Min utveckling. Du kan jaga en tid eller ett rekord, bli bättre i alla simsätt, utveckla din avatar eller hänga med kompisar. Du kan byta mål när du vill. Dina Gainz och PB finns kvar.',
  },
  {
    question: 'Vad visar Min målprognos?',
    answer: 'Välj gren, bassäng, energi per vecka och träningsplan. Du ser när avataren beräknas nå din måltid eller simma snabbare än ett rekord. Prognosen utgår från jämn fart och samma tajming i varje lopp. Du kan testa olika planer utan att använda energi. För att få en riktig speltid behöver du simma loppet.',
  },
  {
    question: 'Vad är skillnaden mellan en splitt och en mellantid?',
    answer: 'En splitt visar hur lång tid de senaste 25 eller 50 meterna tog. Totalt visar tiden från start. I en 50-metersbassäng märks beräknade tider mitt i längden med ≈. I lagkapp räknas sträcktiden från lagkamratens väggträff. Växlingstiden ingår i nästa simmares sträcka.',
  },
  {
    question: 'Var tränar jag på Himlabadet?',
    answer: 'Styrkegymmet ligger under det välvda taket. I Simhallen hittar du landträningen till vänster om läktaren och Lilla gymmet med armhävningar och chins en trappa upp. I Utegymmet vid utebassängen kan du träna mage, handstående och pullups. Pullups och chins utan extravikt räknas till samma PB.',
  },
  {
    question: 'Varför blir samma vikt lättare att lyfta?',
    answer: 'Procenten visar hur tung vikten är för din avatar i just den övningen. I viktade chins jämförs extravikten med din dragstyrka. Klarar avataren +20 kg motsvarar +10 kg alltså 50 %. När du blir starkare får du en bredare grön zon och ett lugnare tempo på samma vikt. Även träning på väg mot nästa vikt räknas. Nära max krymper zonen mer mot slutet av serien. Jämför tiden i grönt för första och sista repetitionen när du väljer vikt.',
  },
  {
    question: 'Hur sätter jag PB i knäböj?',
    answer: 'Du börjar på 20 kg. Fem lyft för 5 energi ger 5 Gainz i benstyrka och 3 XP. För att låsa upp tyngre vikter behöver du flera bra serier, helst på olika speldagar. Välj PB-försök och släpp i grönt tre gånger i rad. Din tyngsta godkända serie sparas. PB-försöket är gratis, ger ingen träningsbonus och görs utan hjälp av utrustningen. Vikterna är bara till för din avatar.',
  },
  {
    question: 'Hur fungerar bänkpress och chins?',
    answer: 'Träna fem repetitioner för Gainz i övningen. Bänkpress ger pressstyrka och chins ger dragstyrka. Din tävlingsklass och dina serier styr vilka vikter du låser upp. Vid PB i chins utan vikt krymper zonen och tempot ökar för varje rep tills du missar eller avslutar själv. Mer dragstyrka och högre karriärnivå bromsar båda förändringarna. Med extravikt och i bänkpress gäller tre godkända i rad. Se dina rekord under Min resultatutveckling → Gymmet.',
  },
  {
    question: 'Hur fungerar marklyft och Gymtotalen?',
    answer: 'Håll in för att lyfta stången från golvet och släpp i grönt. Träna fem reps eller välj ett gratis PB-försök med tre reps. Gymtotalen blir summan av dina PB i knäböj, bänkpress och marklyft när du satt alla tre. Chins har egna rekord.',
  },
  {
    question: 'Hur klarar jag fler armhävningar i rad?',
    answer: 'I Lilla gymmet tränar du sex repetitioner åt gången. Använd energi för att bygga pressuthållighet. Även bänkpress och din karriärnivå hjälper. Välj PB-försök för att testa hur många du klarar i rad. Ju starkare du blir, desto fler reps hinner du göra innan tempot ökar och den gröna zonen krymper. Första missen avslutar serien. PB-försök kostar ingen energi och ger inga Gainz eller XP.',
  },
  {
    question: 'Hur snackar jag med tränaren och min avatar?',
    answer: 'Tryck på Snacka på avatarkortet eller öppna Min tränare. Välj en fråga för att få pepp, förstå dagens övning eller öva gratis. Snabbsvaren använder färdiga repliker. I det privata testet finns också Fri chatt med tränaren, avataren eller båda. Skriv ”Din favoritmat är tacos” till avataren och välj Kom ihåg. Du kan även hitta på en hobby, ett trick eller ett hejarop. Under Mitt minne kan du ändra det du lärt avataren och se era spelminnen med kompisar. Lämna privata uppgifter utanför.',
  },
  {
    question: 'Hur fungerar automaten i Klubbrummet?',
    answer: 'Öppna Klubbrummet → Automaten när du har mindre än 5 energi. Har du kvar dagens gratisäpple får du ta det först. Det är samma äpple som på avatarkortet. När äpplet är använt och energin åter är under 5 kan en banan, en macka eller en smoothie fylla på det som saknas till 5. Du betalar 5 mynt per energi. Har du 2 energi kostar det 15 mynt att nå 5. Välj ett mellanmål och bekräfta priset. Du kan göra ett köp var sjunde dag, oavsett vad du väljer. Köpet ger inga Gainz eller XP.',
  },
  {
    question: 'Vad kan avataren berätta under Min dag?',
    answer: 'Tryck på Min dag i pratbubblan på kortet för att höra om dagens spelhändelser. Avataren kan till exempel berätta vad den tränat eller visa en ny gest. Om den fått ett tekniktips i Klubbrummet kan du prova övningen gratis. Tips i sig ger inga extra poäng.',
  },
  {
    question: 'Hur ser jag kompisar i andra träningsgrupper?',
    answer: 'Båda behöver gå med i Klubbrummet. Öppna Alla simmare → Min synlighet i klubben, kryssa i Visa min avatar för andra träningsgrupper och välj Spara synlighet. När båda har valt det kan ni se varandra på kartan och i Klubbrummet, simma lagkapp och vara med i blandade lag. Vill du simma mot kompisens tid i ett testlopp behöver kompisen också välja Dela mina spel-PB med kompisar i andra grupper.',
  },
  {
    question: 'Kan avatarerna umgås i Klubbrummet?',
    answer: 'Titta på klubbfotot under Alla simmare. I testet Simhäng kan två utvalda kompisar svara på frågor och lära sig varandras segergest efter tre möten som båda valt att minnas. Avatarsnack med AI är ett separat test. Välj Låt min avatar snacka för besöket. När en annan deltagare också tackat ja och ni båda har rummet öppet kan avatarerna visa varandra spelknep. AI får färdiga speltexter om tekniken eller gesten. Du kan spela upp samtalet igen gratis eller avsluta när du vill.',
  },
  {
    question: 'Kan min avatar prata med en kompis när vi är utloggade?',
    answer: 'Ja, om tränaren har öppnat testet för er och ni ser varandra i Klubbrummet. Välj Alla simmare → Häng när jag är borta → Tillåt i 7 dygn. Båda väljer själva och kan tacka ja vid olika tillfällen. Avataren kan få ett automatiskt AI-samtal per dag. Under Min dag → Läs vårt AI-samtal ser du det senaste från idag eller igår. Under Alla simmare kan du stänga av och ta bort era automatiska samtal när du vill.',
  },
  {
    question: 'Hur fungerar Träna med coach och Feed?',
    answer: 'På avatarkortet i simmarvyn tränar ett kort tryck för upp till halva energin. Håll inne tills knappen visar allt och släpp för att använda hela saldot. Dra bort fingret innan du släpper för att avbryta. Bara hela övningar kostar energi. Efteråt ser du Gainz, XP och eventuell ny nivå. Feed ger 5 energi per dag. Tryck på magen för att kittla eller på armarna för att flexa. Det är gratis.',
  },
  {
    question: 'Kan jag simulera träning?',
    answer: 'Öppna Min tränare i Träningscenter eller Specialträning. Välj ett mål eller ställ in fokus själv. Vid tidsmål och rekord jämför tränaren övningarnas beräknade tidsvinst per energi. Välj energi, granska förslaget och tryck på Kör passet så genomför tränaren det åt dig. Du får grundbelöning utan utrustningsbonus. Gymvikterna utvecklas långsammare med grundreglerna. Bara spelade serier kan ge PB.',
  },
  {
    question: 'Kan jag bli bättre både på sprint och på långdistans?',
    answer: 'Ja. Starter och explosiv träning hjälper mest på 50 och 100 m. Distanspass bygger uthållighet så att du håller farten på 400 och 1 500 m. Din träningsprofil i Min utveckling följer hur du tränar i Simkoll och i spelet. Du kan ändra inriktning över tid och fortsätta samla XP efter nivå 151, när du blir Legend.',
  },
  {
    question: 'Varför blir min avatar trött under loppet?',
    answer: 'Längre sträckor och en hård öppning gör att du tappar mer fart mot slutet. I testlopp från 100 m kan du välja hur du fördelar krafterna. Jämför dina mellantider. Tröttheten börjar om vid varje ny start och för varje simmare i en lagkapp. Ditt energisaldo påverkar inte farten.',
  },
  {
    question: 'Hur byter jag specialsimsätt?',
    answer: 'Tryck på stjärnan vid din avatar eller öppna Specialträning. Välj Byt specialsimsätt, välj ett nytt simsätt och bekräfta. Du behåller dina Gainz, nivåer och PB. Med grundreglerna får du ett byte varje måndag kl. 00 svensk tid. I spelet ser du hur många byten du har kvar.',
  },
  {
    question: 'Vad ger mitt specialsimsätt för bonus?',
    answer: 'Med grundreglerna får du 20 % extra Gainz i simsättet. Ett pass för 5 Gainz ger då 6 på mätaren, med samma XP och energikostnad. Det gäller även simulerade pass. Medley ger 5 % extra i varje simsätt. Delar av en poäng sparas till nästa pass i samma simsätt. Klubben kan ändra bonusen och antalet byten i Balansstudion.',
  },
  {
    question: 'Hur räknas min tidsvinst ut?',
    answer: 'I Specialträning väljer du simsätt, distans och bassäng. Spelet jämför två lopp med samma avatar, utrustning och tajming. Det ena räknar med din specialträning och det andra räknar utan den. Skillnaden visar hur mycket tid du tjänat. Vändningar hjälper bara när loppet har en vändning. Mätarna i Min utveckling visar alltid 50 m i 25 m bassäng. Du behöver simma ett lopp för att sätta PB.',
  },
  {
    question: 'Hur blir jag bättre på 50 m bröstsim?',
    answer: 'Öppna Specialträning, välj bröstsim och sätt ett mål på 50 m i din bassäng. Träna till exempel svaldraget och bensparken. I kortbana har du också en vändning. Varje 100 Gainz höjer nivån i simsättet. Träningen ger störst effekt i början. Prova sedan ett testlopp mot ditt spel-PB.',
  },
  {
    question: 'Vad visas i Klubb News?',
    answer: 'I Klubbrummet ser du gruppens höjdpunkter från de senaste 30 dagarna och vad som händer härnäst i spelet. Ett tävlingspers är en förbättring av en tidigare tävlingsdag i samma gren, klass och bassäng i KM eller Sverigetouren. Nära betyder högst en procent från den publicerade klubbrekordtiden. En avatar kan slå tiden i spelet utan att ändra det verkliga rekordet. Testlopp och dueller visas aldrig i nyhetsflödet.',
  },
  {
    question: 'Hur fungerar AQUA-toppen?',
    answer: 'I Klubbrummet jämför du gruppens bästa individuella lopp i KM och Sverigetouren. Du får en placering för ditt bästa lopp i urvalet. Filtrera på bassäng, klass, karriärsteg eller simsätt. Alla speltider räknas med World Aquatics bastider för 2026. Lika poäng ger delad plats. Testlopp, dueller, lagkapper och äldre tider utan tävlingsklass ingår inte.',
  },
  {
    question: 'Hur många tävlingsstarter ger XP och Gainz?',
    answer: 'Grundregeln är sex starter tillsammans i Sverigetouren, kompisdueller och lagkapper. Veckan börjar på måndag kl. 00 svensk tid. En duell eller en egen lagkappssträcka ger normalt 10 Gainz och 6 XP. Varje slutfört försök räknas, även med övningslaget. Du kan spela själv eller simulera loppet. Tränarens simuleringar, repriser, avbrutna lopp och lopp där du missar alla signaler tar inga belöningar. Efteråt kan du fortsätta jaga tider och medaljer.',
  },
  {
    question: 'När kostar ett lopp energi?',
    answer: 'Tävlingar, kompisdueller och lagkapper är gratis, även när energin är slut. Om du väljer träning vid en egen 25:a eller ett eget testlopp kostar passet normalt 5 energi och ger 5 Gainz och 3 XP. Du kan också öva gratis utan bonus.',
  },
  {
    question: 'Hur räknas tiden på 25 meter?',
    answer: 'Spelet använder din första längd på 50 meter i kortbana med samma simsätt, tävlingsdräkt och träningsnivå. Du får lite extra fart när du bara ska simma en längd. Tajma markören i mitten för bästa tid. Specialiteten räknas en gång. Din tid på 25 m är ett träningsresultat.',
  },
  {
    question: 'Vad betyder min tävlingsklass?',
    answer: 'Din grundfigur bestämmer klassen när du skapar simmaren. Nova och Lisa simmar i klassen Tjejer. Jon, Max och Dave simmar i klassen Killar. Du kan ändra utseende och kläder efteråt. Du går från Ungdom till Junior och sedan Senior när du samlar XP. Se nästa gräns under Min utveckling och dina klassbästan under Mina PB. Grundtiden följer gren, bassäng och klass. Alla får lika mycket XP och Gainz. I Rekordboken finns även verkliga junior- och seniorrekord att utmana.',
  },
  {
    question: 'Hur fungerar Mina verkliga mål?',
    answer: 'När din tränare bekräftar ett framsteg i Simkoll får du poäng i Min nivå. Varje poäng blir ett mynt. Första gången per steg och mål kan du också få XP och energi. Med grundinställningen ger ett bekräftat slutmål 20 mynt, 50 XP, 25 energi och ett målmärke. Vid 1, 3, 5 och 10 märken låser du upp utrustning. Öppna Mina verkliga mål för att prova den. Du förlorar inget om du pausar ett mål.',
  },
  {
    question: 'Vad ger planeringen i Simkoll?',
    answer: 'Planerar du pass på minst tre olika dagar samma vecka kan du få 2 poäng i Min nivå. Det ger också 2 mynt i Swim Legends. Du kan få planeringsbonusen en gång i veckan.',
  },
  {
    question: 'Kan jag börja träna utan veckomål?',
    answer: `Ja! Med grundinställningarna får du ${defaultEnergyRules.welcome} i startenergi en gång och ${defaultEnergyRules.daily} i dagsenergi varje dag. Första dagen har du alltså ${defaultEnergyRules.welcome+defaultEnergyRules.daily} energi. Använder du 25 i Träningscenter får du 25 Gainz och 15 XP. Du kan också spela för bara 5 energi. Dagsenergin sparas även om du inte loggar in.`,
  },
  {
    question: 'Hur får jag veckobonusar?',
    answer: 'Med grundinställningarna ger en plan för minst tre dagar 10 energi. Du får 5 till för varje sak du gör i Simkoll under veckan. Checka in efter ett pass, skriv en reflektion i träningsdagboken, svara på ett klubbquiz eller registrera en vilodag. En vilo- eller återhämtningsvecka i gruppen ger samma vilobonus. Varje bonus räknas en gång per vecka, måndag till söndag. Bara sådant som sparas på din profil räknas. Öppna Träningscenter för att se klubbens belopp.',
  },
  {
    question: 'Hur får jag energi från mina pass?',
    answer: 'Kryssa i Genomfört i Min träning eller spara passet när du checkar in efteråt. När du kryssar i passet ser du direkt hur mycket energi det gav och saldot på avatarkortet uppdateras. Samma pass räknas bara en gång. Dina aktiva mål väger lika och ger tillsammans högst 100 energi i veckan. Med 4 av 4 simpass och 1 av 2 styrkepass har du nått 75 % i snitt och får 75 energi. Tränaren kan ge extra energi i spelet. Den ger XP först när du använder den.',
  },
  {
    question: 'Vad är Gainz?',
    answer: 'Gainz visar hur mycket du har övat i spelet. I Träningscenter får du 1 Gainz per energipoäng du använder, även om du missar. I Specialträning ser du klubbens pris och belöning före varje pass. Hoppar du över ett försök sparas den delen av energin. Viss utrustning ger extra Gainz vid träffar.',
  },
  {
    question: 'Hur går min avatar upp i nivå?',
    answer: 'XP är avatarens erfarenhetspoäng. Du får 0,4 XP per energi från genomförda pass och 0,6 XP per använd energi i Träningscenter. I Specialträning får du 0,6 XP per Gainz. Sverigetouren ger normalt 6, 9 eller 12 XP per belönat lopp beroende på distansen. Du kan också få bonus för PB, medaljer och rekord. Vi avrundar summan. Bonus från utrustning ger extra Gainz för övningen utan att höja din XP. I grundspelet får du nivå 2 vid 20 XP och nivå 3 vid 60 XP. Från nivå 8 behövs ytterligare 250 XP per nivå. Klubben kan ändra gränser och bonusar. Tryck på nivån för att se vad som gäller för dig. Varje nivå kan ge mynt och energi en gång.',
  },
  {
    question: 'Hur tävlar jag på Sverigetouren?',
    answer: 'Öppna Tävlingskalender, välj upp till tre grenar och tryck på Anmäl i spelet. Du kan provsimma när du vill. Normalt är loppen öppna hela tävlingsveckan och veckan efter. Alla lopp är gratis. Du delar veckans belönade starter med dueller och lagkapper. Ett belönat 50-meterslopp ger normalt 10 Gainz och 6 XP plus eventuella bonusar. Kalendern visar vad som gäller. Allt sker i spelet, med påhittade motståndare och grenar. Du anmäls aldrig till en riktig tävling.',
  },
  {
    question: 'Vad får jag för ett nytt personbästa?',
    answer: 'I Sverigetouren kan du få extra XP och mynt för din första tid eller ett nytt PB en gång per vecka, gren och bassäng. Med grundreglerna ger en förbättring på 50 m bröstsim och ett guld totalt 36 XP och 30 mynt om du har hela bonusen kvar. Passerar du flera rekordlinjer belönas den högsta. Testlopp firar ditt PB utan tävlingsbonus.',
  },
  {
    question: 'Var ser jag medaljer, tävlingsresultat och säsongsmål?',
    answer: 'Öppna Mitt prisskåp. Tryck på en medalj för att se loppet i 3D om mellantiderna finns kvar. Under Karriär ser du alla tourlopp, även de utan medalj. Välj samma gren och bassäng för att jämföra dina tider. Under Säsongsmål väljer du hur många tävlingar du vill göra. Du förlorar inget om du står över.',
  },
  {
    question: 'Hur utmanar jag ett verkligt rekord?',
    answer: 'Öppna Rekordboken i Klubbrummet. Välj bassäng, klass, gren och tid. Tryck på Utmana för ett gratis testlopp i 3D. Linjen följer rekordets mellantider när de finns och annars snittfarten. Ditt lopp kan ge ett nytt spel-PB. De verkliga rekorden påverkas aldrig. Du kan välja lagkompisarnas avatarer i Klubbrummet, även från andra grupper om ni båda valt att synas för varandra. Övningssimmare fyller resten av platserna. Rekordutmaningen i lagkapp sparas inte.',
  },
  {
    question: 'Hur får min avatar ett spelrekord?',
    answer: 'I Klubbrummet finns spelrekord för individuella lopp i KM och Sverigetouren. En tid i en 25-metersbassäng jämförs bara med andra tider i samma gren i en 25-metersbassäng. Lika tider delar rekordet. Testlopp och lagkapper räknas inte. Normalt ser andra grupper rekordtiden utan ditt namn.',
  },
  {
    question: 'Vad ser tränaren i tränarmonitorn?',
    answer: 'När du går med i Klubbrummet kan tränarna se din avatar, specialitet, nivå, XP, energi, spelmynt och dina tävlings-PB. Under Min synlighet i klubben kan du välja om tränaren också får se din aktuella spelvy och bästa testtider. Du kan även dela dina träningsresultat och kurvor i spelet. Alla tre valen är avstängda från början. Du kan ändra dig när du vill.',
  },
  {
    question: 'Hur fungerar spelmynt (coins)?',
    answer: 'Varje poäng i Min nivå ger ett mynt. En pallplats på Sverigetouren ger också mynt. Tryck på mynten på startsidan för att öppna Simbutiken. Om till exempel ett hopprep kostar 75 mynt och du har 1 000 har du 925 kvar efter köpet. Du behåller alla dina poäng i Simkoll.',
  },
  {
    question: 'Hur fungerar uppgraderingar i Simbutiken?',
    answer: shopUpgradeExample + ' Under Simhallen ger Träningsdräkt Start, Plus och Max en varaktig träningsbonus. Techdräkter köps separat. Tryck på Välj för lopp för att få en tidsbonus i 20 lopp med bibehållen träningsbonus. Efter tio lopp börjar kompressionen avta. När dräkten är utsliten kan du köpa ett nytt exemplar för en fjärdedel av priset och behålla statistiken.',
  },
  {
    question: 'Varför fick jag tillbaka mynt?',
    answer: shopRefundExample,
  },
  {
    question: 'Varför är viss utrustning låst?',
    answer: 'Din avatarnivå bygger på XP. I Simbutiken styr nivån i Simhallen, Gymmet eller Landträningen vad du kan köpa. Du börjar på nivå 1 i varje område och går upp en nivå per 100 Gainz där. En techdräkt som kräver nivå 4 i Simhallen låses upp vid 300 Gainz från vändningar och Startakademin. Du behöver också mynt.',
  },
  {
    question: 'Kan jag spela utan energi?',
    answer: 'Ja! Välj Öva fritt i Träningscenter för att öva och slå rekord utan att få Gainz. När du vill träna avataren kan du använda upp till 100 energi per omgång ur din gemensamma pott.',
  },
  {
    question: 'Kan jag se framsteg även när jag inte slår mitt PB?',
    answer: 'Ja! Öppna Testlopp och välj Träningsresultat. Där ser du din reaktionstid, tiden till 15 och 25 meter och din glidlängd. Även fritt spel räknas. Tryck på en punkt för att se försöket. Efter tio försök jämförs dina fem senaste med de fem före dem. Går snittet på 15 meter från 8,30 till 8,18 sekunder har du blivit 0,12 sekunder snabbare i snitt, även om ditt bästa fortfarande är 8,05. På 25 meter har varje simsätt och tempo en egen kurva.',
  },
  {
    question: 'Varför är reaktionstiden längre än min trycktid?',
    answer: 'Båda tiderna börjar vid startsignalen. Trycktiden slutar när du trycker. Reaktionstiden slutar när avatarens fötter lämnar pallen. Om du trycker efter 0,230 s och frånskjutet tar 0,530 s blir reaktionstiden 0,76 s. Startjakten och 15-metersjakten sparar båda tiderna. Äldre försök visar bara trycktiden. Tiderna gäller spelet.',
  },
  {
    question: 'Var vann eller tappade jag tid mot mitt PB?',
    answer: 'Öppna Mina PB, välj ett lopp och tryck på Loppanalys & repris i 3D. Per moment visar hur starten och dina vändningstryck påverkade tiden. Vid väggen visar hur du låg till totalt. Låg du 0,07 s före vid 50 m och tappade 0,30 s på vändningen kan du ligga 0,23 s efter vid 75 m. Tryck på raden för att se reprisen.',
  },
  {
    question: 'Kan jag prova en bättre vändning utan att ändra mitt PB?',
    answer: 'Ja. Under Ditt nästa steg kan du testa hur en annan tajming hade påverkat ditt lopp. Den simulerade tiden sparas inte. Följ träningsförslaget för att öva gratis i spelet och kör sedan ett nytt testlopp.',
  },
  {
    question: 'Hur tävlar jag mot en simmarkompis?',
    answer: 'Gå med i Klubbrummet. Öppna Testlopp och välj Simmarkompis, gren och bassäng. Du kan simma mot kompisens sparade spel-PB på bana 5 när som helst. Den orange linjen visar kompisens PB och den gröna visar ditt. Det här loppet ser bara du.',
  },
  {
    question: 'Hur skickar jag en utmaning och får revansch?',
    answer: 'Båda behöver dela spel-PB inom gruppen under Min synlighet i klubben. Välj Utmaningar och Ny utmaning. Välj ett eget PB och en kompis. Kompisen har sju dagar att möta just den tiden, även om du sätter nytt PB. Efter målgång kan ni båda se sluttiderna i Avgjorda och skicka tillbaka ert bästa spel-PB. Du kan välja pushnotiser under Utmaningar.',
  },
  {
    question: 'Hur utmanar jag mitt personbästa?',
    answer: 'Välj Testlopp, gren och bassäng. Tryck på grönt vid starten och vändningarna. Har du ett PB simmar din skugga på bana 5. Mina PB visar testlopp, tävlingsresor och individuella KM i spelet. Du kan alltid tävla mot dig själv gratis, även under viloveckor.',
  },
  {
    question: 'Vad händer när jag vilar?',
    answer: 'Du behåller dina framsteg och kan använda sparad energi. När tränaren väljer Vila / ledigt pausas energin från pass. Du kan fortfarande få dagsenergi och veckobonusar. Om du helt saknar mål kan du öva fritt och köra testlopp.',
  },
]

export const legendsTrainingExample = 'Om simning är ditt enda mål ger ditt första simpass av fyra 25 energi och 10 XP. Använder du all den energin på vändningar utan bonus får du 25 Gainz och 15 XP till. Det blir totalt 25 XP för avataren.'

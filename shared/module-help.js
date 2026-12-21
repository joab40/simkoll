import { CLUB_MODULES } from './club-modules.js'

// The first paragraph also serves as the short description in Settings.
export const MODULE_HELP = {
  talks: [
    'Planera utvecklingssamtal och följ upp det du och simmaren kommer överens om.',
    'Välj en simmare, boka samtalet och gå igenom förberedelserna. Efter samtalet kan ni spara en överenskommelse och följa upp den vid nästa möte.',
  ],
  'flight-record': [
    'Flight Record visar en uppskattad formkurva inför tävlingar.',
    'Öppna gruppöversikten för att jämföra kurvor. Du kan välja vilka faktorer som påverkar kurvan för klubben eller en grupp. Simmarens egna inställningar har företräde.',
  ],
  games: [
    'Välj veckans spel i Simkoll Arkad och se vilka spel simmarna kan använda.',
    'Prova spelen i tränarvyn utan att registrera poäng eller rekord. Planera sedan när ett spel ska vara tillgängligt eller låt utvalda simmare testa ett betaspel.',
  ],
  legends: [
    'Testa lagkapp med fyra avatarer och samla in simmarnas röster och förslag.',
    'Publicera en omröstning för valda grupper. Simmarna sveper åt höger på Idag i gruppen för att rösta. I Avatarstudio kan du anpassa laget. Under Inställningar väljer du Enskilda simmare eller en hel grupp och trycker på Spara betatest. De får tillgång till både Avatarstudion och Swim Legends Test oberoende av omröstningen.',
  ],
  meeting: [
    'Veckobilden samlar närvaro, simmeter, incheckningar och personbästan inför tränarmötet.',
    'Välj grupper och vecka. Jämför hur veckan har sett ut för grupperna och använd underlaget för att välja vad ni vill följa upp tillsammans.',
  ],
  trends: [
    'Följ hur gruppens träningsmängd och upplevelser förändras över tid.',
    'Välj grupp och period för att jämföra med föregående period. Planerade simmeter kommer från träningsplaneringen. Simmarnas svar visar hur de upplevde träningen.',
  ],
  competition: [
    'Hämta tävlingsresultat från Tempus och följ simmarnas personbästan.',
    'Kontrollera Tempus-ID på simmarkortet och synka resultaten. Äldre personbästan kan läggas in manuellt. Kommande starter och laguppställningar finns i Simtävlingar.',
  ],
  quiz: [
    'Skapa quiz, omröstningar och andra aktiviteter för simmarna.',
    'Välj aktivitet, skriv frågor och välj vilka som ska delta. Du kan låta simmarna svara på egen hand eller leda ett livequiz och visa resultaten för gruppen.',
  ],
  followup: [
    'Följ varje simmares närvaro mot simmålet, se trender och hitta mål och samtal att följa upp.',
    'Välj grupper i toppmenyn och en period på högst tolv månader. Tryck på ett procenttal för att se pass och mål. Perioden räknas på pass och mål tillsammans, utan dagar då gruppen har Vila / ledigt. Ett streck betyder att jämförelse saknas.',
    'Trender jämför avslutade månader. Utvecklingsmål och samtal visar aktuell status och kräver respektive menyval. Exportera urvalet med Excel eller Skriv ut / PDF.',
  ],
  reports: [
    'Sammanställ klubbens verksamhet och jämför grupper eller perioder.',
    'Välj rapporttyp, grupper och datum. Rapporten kan presenteras eller exporteras. Huvudtränare och superadmin tilldelar rapporttyper, grupper och eventuell individvy under Tränarkonton.',
  ],
  qualifications: [
    'Kvalkollen visar vilka simmare som klarat kvaltider och hur nära övriga är i varje gren.',
    'Läs in kvaltider från PDF och kontrollera kvalperiod, klass och bassänglängd. Resultaten hämtas från Tempus. Kontrollera klassvalet på simmarkortet och välj om simmaren får se kvalet.',
  ],
  meets: [
    'Se vad varje simmare ska simma och uppdatera lagkappsuppställningar.',
    'Importera en LEF-fil från Tempus för att matcha kontrollerade licenser. Med PDF kontrollerar du namnen manuellt. Du kan också skapa en tävling med enbart lagkapper.',
    'Ändra lagen manuellt eller med hjälp av en bild. Kontrollera sträckorna innan du sparar. Simmarna ser sina starter i Tävlingsinfo till och med sista tävlingsdagen och sedan i Min träningsdagbok.',
  ],
  jump: [
    'Simkoll Jump uppskattar hopphöjd från tiden i luften under ett upphopp.',
    'Filma fötterna och golvet. Kontrollera frånskjut och landning bild för bild. Mätningen sker på enheten. Vid frivillig AI-granskning skickas bildutsnitt eller en ljudlös videokopia till OpenAI.',
  ],
}

export const MODULE_FAQ = [
  {
    id:'coach-modules', roles:['coach'], section:'modules', question:'Vilka moduler finns och hur aktiveras de?',
    answer:[
      'I Simkoll finns ' + Object.values(CLUB_MODULES).join(', ') + '.',
      'Superadmin väljer hela klubben eller vissa grupper under Inställningar → Moduler. Huvudtränare och superadmin tilldelar menyval under Tränarkonton. Kontrollera också ditt gruppfilter och dina egna menyval under Mitt tränarkonto.',
      'Håll pekaren över frågetecknet eller tryck på det för att läsa om modulen. Tryck igen eller använd Escape för att stänga.',
    ],
  },
  ...Object.entries(CLUB_MODULES).map(([key, name]) => ({
    id:'module-' + key, roles:['coach'], section:'modules', question:'Hur fungerar ' + name + '?', answer:MODULE_HELP[key],
  })),
]

import { parts } from '../shared/legends-special.js'

const cues={
  freestyle:[
    ['Pallstart','Tryck ifrån explosivt och sträck dig genom vattenytan.',['Ladda','Tryck ifrån','Sträck ut']],
    ['Uppgång','Håll linjen genom sista kicken och ta första draget utan andning.',['Kicka','Fånga','Dra']],
    ['Sextaktskick','Sätt tre sparkar per armtag. Markera första sparken i varje tretakt.',['Höger','Vänster','Höger']],
    ['Axelrotation','Låt axlarna driva och vrid huvudet åt sidan för luft.',['Fånga','Rotera','Sträck fram']],
    ['Voltvändning','Dra in hakan och knäna. Sätt fötterna mot väggen och skjut ifrån.',['Rulla','Sätt fötter','Skjut ifrån']],
  ],
  breaststroke:[
    ['Pallstart','Samla kraft och gå in genom ett litet hål i ytan.',['Ladda','Tryck ifrån','Sträck ut']],
    ['Svaldrag','Gör en fjärilskick, dra hela vägen till låren och glid innan uppgången.',['Kicka','Dra till låren','Glid']],
    ['Bröstbenspark','Dra hälarna mot sätet, vinkla ut fötterna och slå ihop benen.',['Hälar upp','Vinkla ut','Slå ihop']],
    ['Svep och tajming','Kom upp med bröstet i insvepet. Skjut fram händerna och avsluta sparken i linje.',['Svep in','Skjut fram','Sparka']],
    ['Tvåhandsvändning','Sätt i båda händerna samtidigt och dra upp knäna mot magen.',['Sätt i','Dra in knäna','Skjut ifrån']],
  ],
  backstroke:[
    ['Ryggstart','Dra dig upp mot väggen, tryck ifrån och lyft höften i bågen.',['Dra upp','Tryck ifrån','Lyft höften']],
    ['Uppgång på rygg','Behåll sträckningen och låt sista kicken gå över i första armtaget.',['Sträck ut','Kicka','Dra']],
    ['Ryggkick','Låt sparken gå hela vägen ut i mjuka fotleder. Växla ben i rytm.',['Höger','Vänster','Höger']],
    ['Rotation och isättning','Rulla axeln, sätt i lillfingret först och fånga vattnet.',['Rotera','Sätt i','Fånga']],
    ['Ryggvolt','Rotera över till magen, gör volten och skjut ut på rygg.',['Rotera','Rulla','Skjut ifrån']],
  ],
  butterfly:[
    ['Fjärilsstart','Driv framåt från pallen och samla kroppen i en lång linje.',['Ladda','Tryck ifrån','Sträck ut']],
    ['Delfinkick','Låt vågen börja i bröstryggen och fortsätta hela vägen ut i tårna.',['Bröst','Höft','Fötter']],
    ['Dubbelkick','Första kicken vid isättningen, andra när händerna trycker bakåt.',['Första kick','Tryck bakåt','Andra kick']],
    ['Andning och rytm','Ta luft framåt och låt huvudet gå ner före händerna.',['Dra','Andas','Huvud ner']],
    ['Tvåhandsvändning','Sätt i båda händerna och samla knäna mot magen före frånskjutet.',['Sätt i','Samla knäna','Skjut ifrån']],
  ],
}
export const cue=(stroke,part)=>cues[stroke][parts.indexOf(part)]

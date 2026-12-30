// These amounts join the common reserve. Only spending them advances XP.
export const defaultEnergyRules={welcome:50,daily:100,planning:10,diary:5,reflection:5,quiz:5,recovery:5}
export const energySources={
  welcome:{label:'Startenergi',hint:'En gång per spelare, även för befintliga avatarer.',max:100},
  daily:{label:'Dagsenergi',hint:'Varje kalenderdag, även om du inte öppnar spelet.',max:100},
  planning:{label:'Veckoplanering',hint:'Planera pass på tre olika dagar under samma vecka i Simkoll.'},
  diary:{label:'Träningsdagbok',hint:'Checka in efter ett pass och spara svaret på din profil.'},
  reflection:{label:'Veckoreflektion',hint:'Skriv en reflektion om ett av veckans pass i Min träningsdagbok.'},
  quiz:{label:'Quiz',hint:'Lämna in ett klubbquiz. Antalet rätt spelar ingen roll.'},
  recovery:{label:'Återhämtning',hint:'Registrera en vilodag eller ha en vilo- eller återhämtningsvecka i gruppen.'},
}
export const weeklySources=Object.keys(energySources).filter(id=>id!=='daily'&&id!=='welcome')
export function energyRulesError(value){
  if(!value||Array.isArray(value)||Object.keys(value).length!==Object.keys(energySources).length)return 'Kontrollera alla energibonusar.'
  for(const [id,{label,max=25}] of Object.entries(energySources)){
    if(!Number.isInteger(value[id])||value[id]<0||value[id]>max)return label+' behöver ett heltal mellan 0 och '+max+'.'
  }
}

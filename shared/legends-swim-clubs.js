// Cosmetic affiliations only. These stable save IDs never address a real
// training group, club membership, record book or permissions.
export const swimClubs={
  sss:{name:'Sundsvalls Simsällskap',short:'Sundsvall',ink:'#15151c',accent:'#ffdc25'},
  njurunda:{name:'Njurunda',short:'Njurunda',ink:'#00546b',accent:'#69f9ff'},
  agir:{name:'Ägir (Östersund)',short:'Ägir',ink:'#0a2862',accent:'#ffcf52'},
  ornskoldsvik:{name:'Örnsköldsvik',short:'Örnsköldsvik',ink:'#113e93',accent:'#9adeff'},
  timra:{name:'Timrå',short:'Timrå',ink:'#891b36',accent:'#ffad36'},
  matfors:{name:'Matfors',short:'Matfors',ink:'#005047',accent:'#8dff96'},
  umea:{name:'Umeå',short:'Umeå',ink:'#422079',accent:'#56ffce'},
}

export const validSwimClub=id=>typeof id==='string'&&Object.hasOwn(swimClubs,id)
// An earlier save keeps its original Sundsvall badge until the player chooses.
export const swimClub=id=>validSwimClub(id)?swimClubs[id]:swimClubs.sss

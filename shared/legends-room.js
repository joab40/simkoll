// The pilot uses a bounded group and one shared response per pair, per day.
export const roomDefaults={perPlayer:3,tokens:6000}
export const roomReserve=2000
export const roomCapacity=12
export const roomInterval=7000
export const roomCooldown=90000
export const offlineDays=7
export const roomTopics=[
  {name:'Delfinvinken',pose:'wave',prompt:'Hälsa som en delfin med en fena. Kalla hälsningen Delfinvinken.'},
  {name:'Krabbflexen',pose:'flex',prompt:'Hitta på en segergest som en krabba med stora klor. Kalla den Krabbflexen.'},
  {name:'Vågen',pose:'cheer',prompt:'Få badankorna att heja genom att göra Vågen med armarna i luften.'},
  {name:'Piratvinken',pose:'wave',prompt:'Hitta på en pirathälsning till lagkompisarna. Kalla den Piratvinken.'},
  {name:'Hajflexen',pose:'flex',prompt:'Lär en liten leksakshaj att visa musklerna i Hajflexen.'},
  {name:'Bubbeljublet',pose:'cheer',prompt:'Fira med armarna i luften i ett hav av bubblor. Kalla det Bubbeljublet.'},
]

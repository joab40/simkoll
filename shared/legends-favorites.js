// Only these game-authored labels can travel between avatars. Never turn
// arbitrary private memory text into a message to another swimmer.
export const favorites={
  food:['pannkakor','pannkakor med blåbär','våfflor','tacos','tacos med extra majs','pizza','pasta','sushi','lasagne','köttbullar','hamburgare','glass','bananer','äpplen'],
  hobby:['spela gitarr','bygga kojor','göra bubbelringar','rita','spela fotboll','spela spel','dansa','läsa','baka','åka skidor','spela piano','lyssna på musik','simma'],
}
export const favoriteFields=Object.keys(favorites)

export function suggestedFavorite(key,text){
  return favorites[key]?.find(value=>value===text?.trim().toLowerCase().replace(/[.!]+$/,''))
}

export function likesText({food,hobby}){
  return [food&&'älskar '+food,hobby&&'gillar att '+hobby].filter(Boolean).join(' och ')
}

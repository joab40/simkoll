// Only these game-authored labels can travel between avatars. Never turn
// arbitrary private memory text into a message to another swimmer.
export const favorites={
  food:['pannkakor','pannkakor med blåbär','våfflor','tacos','tacos med extra majs','pizza','pasta','sushi','lasagne','köttbullar','hamburgare','glass','bananer','äpplen'],
  color:['blå','röd','grön','gul','rosa','lila','orange','turkos','svart','vit','guld','silver','mörkblå','ljusblå'],
  candy:['choklad','lakrits','saltlakrits','sura nappar','geléhallon','skumtomtar','sura godisar','polkagrisar','gelébjörnar','kolor','lösgodis'],
  hobby:['spela gitarr','bygga kojor','göra bubbelringar','rita','spela fotboll','spela spel','dansa','läsa','baka','åka skidor','spela piano','lyssna på musik','simma'],
}
export const favoriteFields=Object.keys(favorites)

export function suggestedFavorite(key,text){
  return favorites[key]?.find(value=>value===text?.trim().toLowerCase().replace(/[.!]+$/,''))
}

export function likesText({food,hobby,color,candy}){
  return [food&&'älskar '+food,hobby&&'gillar att '+hobby,color&&'har '+color+' som favoritfärg',candy&&'helst äter '+candy+' som godis'].filter(Boolean).join(' och ')
}

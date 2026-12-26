import { gameDimensions, partScales } from './proportions.js'
import { materials } from './nova/materials.js'
import { designFor } from '../../shared/legends-outfit.js'
import { avatarCategory } from '../../shared/legends-player.js'

// Art-direction values belong to the five character designs. They are
// independent of race skills, XP and the swimmer's real measurements.
const characters=[
  {breadth:.87, jaw:.94, brow:.86, skull:1.06},
  {breadth:.94, jaw:1, brow:.92, skull:1.12, freckles:true},
  {breadth:.85, jaw:.89, brow:1, skull:1.08},
  {breadth:.91, jaw:.95, brow:.95, skull:1.09},
  {breadth:1, jaw:1.14, brow:1.18, skull:1.16},
].map((traits,avatar)=>({...traits,onePiece:avatarCategory(avatar)==='Dam'}))

export const characterTraits=avatar=>characters[avatar]

export function athleteLook(model){
  const palette=materials(model)
  const {shade,mid,light}=palette.skin
  return {...characterTraits(model.avatar),palette,body:[shade,mid,light],kit:designFor(model),dimensions:gameDimensions(model),parts:partScales(model)}
}

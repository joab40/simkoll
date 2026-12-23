import { bodyParts, defaultSize, neutralPart, presets } from '../../shared/legends-player.js'

// Cosmetic deltas in [-1,1]. These are never passed to the race model.
export const partAmount=(model,key)=>((model[key]??neutralPart)-neutralPart)/neutralPart
export const customProportions=model=>Object.keys(bodyParts).some(key=>partAmount(model,key)!==0)

export function partScales(model){
  const belly=partAmount(model,'belly')
  return {
    hands:1+.16*partAmount(model,'hands'),
    arms:1+.17*partAmount(model,'arms'),
    thighs:1+.14*partAmount(model,'thighs'),
    belly:1+belly*(belly>0?.22:.12),
  }
}

// Uniform scale and build are independent of the training mix. Keep a little
// headroom for the largest swimmer and anchor all sizes at the same floor.
const sizes=[.8,.87,.93,.97,1]
const shapes=[
  {width:1,     height:.98, shoulder:0,   muscle:0},
  {width:1.065, height:.98, shoulder:.5,  muscle:.34},
  {width:.99,   height:.94, shoulder:.05, muscle:.18},
  {width:.97,   height:1,   shoulder:-.2, muscle:-.12},
]

export const avatarScale=model=>sizes[model.size??defaultSize]

// Minigames start from a common skeleton. The detailed illustrations
// already include the swimmer's own shoulder width and muscle definition.
// Only drawing copies get growth. Keep the largest stage within the
// existing camera limits and leave event timings and scoring unchanged.
export function gameDimensions(model){
  const shape=shapes[model.build]??shapes[presets[model.avatar].build]
  const size=avatarScale(model)
  const growth=model.careerGrowth
  if(!growth)return {width:size*shape.width,height:size*shape.height}
  return {width:size*shape.width*growth.width/1.2,height:size*shape.height*growth.height/1.13}
}

export function proportions(model,team=false){
  const original=shapes[presets[model.avatar].build]
  const shape=shapes[model.build]??original
  const {width,height}=gameDimensions(model)
  const lineup=team?[.93,1,.94,1,1][model.avatar]:1
  return {
    width:lineup*width/original.width,
    height:lineup*height,
    shoulder:shape.shoulder-original.shoulder,
    muscle:shape.muscle-original.muscle,
  }
}

export function scaleAt(c,x,y,{width,height}){
  c.translate(x,y)
  c.scale(width,height)
  c.translate(-x,-y)
}

export function fitSwimmer(c,model,team=false){
  scaleAt(c,512,1520,proportions(model,team))
}

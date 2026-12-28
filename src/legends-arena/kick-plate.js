// Metres behind the lip and above the water, shared by both pool scenes.
export const plate={offset:.65,height:.806,length:.22,thickness:.038,width:.52,slope:.61}
export const rearPitch=-.98
// Plant the ball of the foot on the inclined face. The rig scales around
// the front edge, so undo that scaling for the fixed point on the plate.
const ahead=.055
const contactX=ahead-plate.offset
const contactY=plate.height+(.5*plate.thickness-ahead*Math.sin(plate.slope))/Math.cos(plate.slope)
export function rearAnkle(size){
  // Match the sole at the last full toe section of the foot mesh.
  return {
    x:contactX/size-.164*Math.cos(rearPitch)-.018*Math.sin(rearPitch),
    y:.74+(contactY-.74)/size-.164*Math.sin(rearPitch)+.018*Math.cos(rearPitch),
  }
}

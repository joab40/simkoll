// Allocate once per scene, never in the animation loop. Keep the same world
// coordinates and a full base texture even when the preview is a cropped tile.
export function sceneScale(displaySize, baseSize, density=1) {
  if(!(displaySize>0) || displaySize>=baseSize)return 2
  const pixels=displaySize*Math.min(2,Math.max(1,density))
  return Math.max(1,Math.min(2,Math.ceil(4*pixels/baseSize)/4))
}

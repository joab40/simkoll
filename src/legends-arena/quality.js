// Pick the geometry once per scene so rotating a phone never rebuilds the pool.
// Pixel density can then follow the actual frame rate, including in fullscreen.
export function mobileArena(){
  return window.matchMedia('(pointer: coarse) and (max-width: 1024px), (pointer: coarse) and (max-height: 600px)').matches
}

export function arenaResolution(mobile,review=false){
  const maxRatio=mobile?1.5:1.6
  const pixels=mobile?(review?260000:520000):1920*1152
  let ratio=mobile?1.35:maxRatio
  let samples=0,total=0,fastMs=0
  return (width,height,dpr,elapsed=0)=>{
    const limit=Math.min(maxRatio,dpr||1,1920/width,1152/height,Math.sqrt(pixels/(width*height)))
    const floor=Math.min(limit,mobile&&width<500 ? .95 : .75)
    // Pauses, seeks, resize and texture callbacks do not measure throughput.
    // Bound a single hitch but respond quickly to sustained slow frames.
    if(elapsed>0&&elapsed<1000){
      total+=Math.min(elapsed,120)
      samples++
      if(samples>=6&&total>=320){
        const mean=total/samples
        fastMs=mean<22?fastMs+total:0
        if(mean>35)ratio=Math.max(floor,Math.min(ratio,limit)*(mean>48 ? .76 : .88))
        else if(fastMs>=2000){
          ratio=Math.min(maxRatio,ratio+.12)
          fastMs=0
        }
        total=0
        samples=0
      }
    }
    // A temporary fullscreen pixel cap must not lower portrait quality on return.
    const scale=Math.max(floor,Math.min(ratio,limit))
    return {width:Math.max(1,Math.round(width*scale)),height:Math.max(1,Math.round(height*scale))}
  }
}

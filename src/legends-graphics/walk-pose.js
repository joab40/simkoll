// Logical pixels in the promenade's 260-unit frame. The camera looks
// slightly down, so the far shoe lands a little higher than the near one.
export function walkPose(phase,stride){
  const swing=Math.cos(phase*2*Math.PI)*stride
  const lift=(1-Math.cos(phase*4*Math.PI))*1.9*stride
  function leg(side){
    const t=(phase+(side===1?0:.5))%1
    const airborne=t>.5?Math.sin((t-.5)*Math.PI*2):0
    // Constant speed on the ground, then ease the foot back through.
    const reach=t<.5?1-4*t:-Math.cos((t-.5)*Math.PI*2)
    const hip=[side*10,163-lift]
    const ankle=[side*(15-10*stride)+reach*28*stride,242-side*2-15*airborne*stride]
    const dx=ankle[0]-hip[0],dy=ankle[1]-hip[1],span=Math.hypot(dx,dy)
    const bend=Math.sqrt(Math.max(0,42**2-span**2/4))*stride
    const knee=[(hip[0]+ankle[0])/2+dy*bend/span,(hip[1]+ankle[1])/2-dx*bend/span]
    return {hip,knee,ankle,angle:airborne*stride*25}
  }
  return {swing,lift,near:leg(-1),far:leg(1)}
}

// When walking, the near arm crosses the front of the jersey as the far
// leg advances. Fold the forearm before raising the shoulder to keep
// the fingertips within the narrow canvas, including on wider builds.
export function walkArm(side,shoulder,swing,stride,wave,seconds,brace=0){
  const root=[side*shoulder,110]
  const wag=Math.sin(seconds*13)*.24
  const upper=side*(.26-.16*stride-.5*swing)+wave**2.65*.94-.46*brace
  const lower=side*(-.15+.09*stride-.68*swing)+.18*stride+wave*(3.07+wag)+.88*Math.sin(wave*Math.PI)+.85*brace
  const elbow=[root[0]+29*Math.sin(upper),root[1]+29*Math.cos(upper)]
  const wrist=[elbow[0]+27*Math.sin(lower),elbow[1]+27*Math.cos(lower)]
  return {root,elbow,wrist,upper,lower}
}

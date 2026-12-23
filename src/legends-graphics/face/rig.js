import { limit } from './model.js'

// All anchors are in the 1024 × 1540 illustration, before cropping. The far
// side of David's profile is foreshortened. Mirroring the near eye would
// pull his far eye through the silhouette and displace the bridge.
export const rigs = {
  1:{
    center:475, top:69, cheek:155, jaw:191, chin:222, half:68,
    ears:[[412,158,.68],[555,143,1]],
    eyes:[[435,135,-1,.88],[499,122,1,1]],
    brows:[[427,109,-1,.82],[493,95,1,1]],
    nose:[456,156], mouth:[477,174,30,-.22],
    marks:[515,159,1], freckle:[504,146,1],
  },
  4:{
    center:548, top:81, cheek:168, jaw:208, chin:251, half:71,
    ears:[[468,162,1]],
    eyes:[[562,143,-1,1],[607,145,1,.28]],
    brows:[[565,125,-1,1],[611,131,1,.27]],
    nose:[606,178], mouth:[598,212,18,-.21],
    marks:[577,207,-1], freckle:[563,161,-1],
  },
}

function smooth(a,b,t){
  const u = Math.min(1,Math.max(0,(t-a)/(b-a)))
  return u*u*(3-2*u)
}
const band = (value,inside,radius)=>1-smooth(inside,radius,Math.abs(value))
// Saturate combinations (for example a long nose and a lowered tip)
// before they can fold the texture at the edge of a feature.
const bounded = (value,range)=>range*Math.tanh(value/range)
const normalize = values=>Object.fromEntries(Object.entries(values).map(([k,v])=>[k,v/limit]))

// Inverse skinning. Compose small, smooth local maps rather than moving
// isolated patches. A destination pixel always has one source, even at the
// transparent jaw/neck edge. Hair, shoulders and clothing are outside the rig.
export function faceMap(avatar,values,cap=false){
  const rig = rigs[avatar]
  const v = normalize(values)
  const profile = avatar===4
  const {center,top,cheek,jaw,chin,half,ears,eyes,brows,nose,mouth} = rig
  return (X,Y)=>{
    if(Y<top-12 || Y>chin+40 || Math.abs(X-center)>145)return [X,Y]
    const across = (X-center)/half
    const skin = band(across,1,2.02)*smooth(top,top+56,Y)*(1-smooth(chin+1,chin+39,Y))
    const lower = smooth(cheek-10,chin,Y)
    const widthWeight = profile ? 1-.46*smooth(555,613,X) : 1
    const front = profile ? smooth(487,594,X) : band(X-center,42,87)
    let y = Y - (v.length*10*smooth(top+32,chin,Y) + v.chin*7*lower*lower*front)*skin
    let x = X - skin*widthWeight*(
      v.width*7*across +
      v.cheeks*5*across*band(y-cheek,6,42) +
      v.jaw*8*across*band(y-jaw,10,49) +
      v.chinWidth*6*band(y-chin,6,29)*Math.tanh((X-(profile?584:476))/19)
    )

    for(const [cx,cy,scale] of ears){
      const dx=x-cx, dy=y-cy
      const w=band(dx,7*scale,35*scale)*band(dy,11,45)*(cap?smooth(cy-20,cy, y):1)
      x-=w*v.ears*.2*dx
      y-=w*(v.ears*.17*dy-v.earHeight*5)
    }

    // Work in the tilted eye line. The brow travels with spacing but gets
    // its own arch and colour, independent of the eyelid.
    for(const [cx,cy,side,s] of brows){
      const u=(x-cx)/s, dy=y-cy
      const w=band(u,17,profile?40:35)*band(dy,6,profile?19:23)
      const edge=side*u/22
      y+=w*bounded(v.height*4 + v.arch*(4.5*band(u,2,24)-1.5) + v.angle*3*edge - v.thickness*.29*dy,6)
      x-=w*side*v.space*2*s
    }
    for(const [cx,cy,side,s] of eyes){
      const u=(x-cx)/s, dy=y-cy
      const w=band(u,12,profile?34:32)*band(dy,profile?7:10,profile?19:25)
      x-=w*s*(u*v.size*.16 + v.space*side*(profile?3.5:4))
      y+=w*bounded(v.slant*side*u*.2 - dy*(v.size*.12+v.opening*.18),7)
    }

    const nx=x-nose[0], ny=y-nose[1]
    const bridge=band(nx,8,profile?34:22)*band(ny,6,profile?23:16)
    x-=bridge*v.noseWidth*(profile ? (nx+8)*.21 : nx*.36)
    y+=bridge*bounded(v.tip*4*band(nx-(profile?13:-2),4,profile?18:12)-v.noseLength*(profile?6:4),profile?8:5)

    const [mx,my,halfMouth,slope]=mouth
    const dx=x-mx, dy=y-my-slope*dx
    const lip=band(dx,halfMouth,halfMouth+24)*band(dy,8,profile?23:25)
    const corner=profile ? smooth(2,17,-dx) : smooth(6,29,Math.abs(dx))
    x-=lip*dx*v.mouthWidth*(profile ? .30-.20*smooth(0,16,dx) : .20)
    y+=lip*bounded(corner*v.smile*5 + v.mouthHeight*4 - v.fullness*.3*dy,6.5)
    return [x,y]
  }
}

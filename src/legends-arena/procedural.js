import * as T from 'three'

export function randomSequence(seed){
  return ()=>((seed=(1664525*seed+1013904223)>>>0)/4294967296)
}

const size=256
const byte=f=>Math.round(Math.max(0,Math.min(255,128+f*39)))
let pixels

// Each wave has integral frequencies, so there are only 256 distinct phases
// across the entire tile. Keep the original accumulation order and noise seed.
function ripplePixels(){
  const rand=randomSequence(400)
  const data=new Uint8Array(size*size*4)
  const waves=Array.from({length:23},(_,i)=>{
    const angle=rand()*Math.PI,k=(i+1)*1.3,offset=rand()*6.28,scale=1/Math.sqrt(k)
    const sin=new Float64Array(size),cos=new Float64Array(size),foam=new Float64Array(size)
    for(let s=0;s<size;s++){
      const phase=s*2*Math.PI/size+offset
      sin[s]=Math.sin(phase)*scale
      cos[s]=Math.cos(phase)*scale
      foam[s]=Math.sin(phase*3)
    }
    return {a:Math.round(Math.cos(angle)*k),b:Math.round(Math.sin(angle)*k),sin,cos,foam}
  })
  for(let i=0;i<size;i++)for(let j=0;j<size;j++){
    let r=0,g=0,h=0
    for(let w=0;w<waves.length;w++){
      const wave=waves[w]
      const s=(i*wave.a+j*wave.b)&(size-1)
      r+=wave.sin[s]
      g+=wave.cos[s]
      h+=wave.foam[s]
    }
    const p=4*(i+size*j)
    data[p]=byte(r)
    data[p+1]=byte(g)
    data[p+2]=byte(h*.39)
    data[p+3]=rand()*255
  }
  return data
}

export function rippleMap(){
  // Share only the immutable 256 KiB tile. Each arena owns its GPU resource.
  pixels??=ripplePixels()
  const texture=new T.DataTexture(pixels,size,size)
  texture.wrapS=texture.wrapT=T.RepeatWrapping
  texture.generateMipmaps=true
  texture.minFilter=T.LinearMipmapLinearFilter;texture.magFilter=T.LinearFilter
  texture.needsUpdate=true
  return texture
}

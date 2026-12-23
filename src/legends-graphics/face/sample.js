// Sample a sparse inverse UV grid with bilinear interpolation. Texture
// filtering uses premultiplied alpha to keep the silhouette free of dark halos.
function sample(src,dst,i,stride,u,v){
  const x = Math.floor(u), y = Math.floor(v)
  const a = 4*x+y*stride, b = a+4, c = a+stride, d = c+4
  const dx = u-x, dy = v-y
  const p = (1-dx)*(1-dy)*src[a+3], q = dx*(1-dy)*src[b+3]
  const r = (1-dx)*dy*src[c+3], s = dx*dy*src[d+3]
  const alpha = p+q+r+s
  dst[i+3] = alpha
  if(!alpha)return
  for(let k=0;k<3;k++){
    dst[i+k] = (src[a+k]*p+src[b+k]*q+src[c+k]*r+src[d+k]*s)/alpha
  }
}

export function paintSurface(source,target,crop,map){
  const {width,height,data:src} = source
  const dst = target.data
  const [left,top,w,h] = crop
  const sx = width/w, sy = height/h
  const step = 4
  const count = Math.ceil(width/step)+1
  let row = new Float32Array(count*2), next = new Float32Array(count*2)
  function project(buffer,y){
    for(let i=0;i<count;i++){
      const [x0,y0]=map(left+(i*step+.5)/sx,top+(y+.5)/sy)
      buffer[i*2] = sx*(x0-left)-.5
      buffer[i*2+1] = sy*(y0-top)-.5
    }
  }
  dst.set(src)
  project(row,0)
  for(let y=0;y<height;y+=step){
    project(next,y+step)
    for(let col=0;col<count-1;col++){
      const i=col*2, x=col*step
      if(row[i]===x && next[i]===x && row[i+2]===x+step && next[i+2]===x+step &&
        row[i+1]===y && next[i+1]===y+step && row[i+3]===y && next[i+3]===y+step)continue
      for(let j=0;j<step && j+y<height;j++){
        const f=j/step
        const u=(1-f)*row[i]+f*next[i], v=(1-f)*row[i+1]+f*next[i+1]
        const du=((1-f)*row[i+2]+f*next[i+2]-u)/step
        const dv=((1-f)*row[i+3]+f*next[i+3]-v)/step
        for(let k=0;k<step && x+k<width;k++){
          const a=u+du*k, b=v+dv*k
          if(a>=0 && a<width-1 && b>=0 && b<height-1){
            sample(src,dst,4*((y+j)*width+x+k),4*width,a,b)
          }
        }
      }
    }
    const swap=row
    row=next
    next=swap
  }
}

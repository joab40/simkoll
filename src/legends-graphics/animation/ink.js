export const ink='#0b0c1e'
export const skin='#ffba80'

export function fill(c,path,tone,width=0) {
  const shape=typeof path==='string'?new Path2D(path):path
  c.fillStyle=tone
  c.fill(shape)
  if(width) line(c,shape,ink,width)
}

export function line(c,path,tone,width) {
  c.strokeStyle=tone
  c.lineWidth=width
  c.stroke(typeof path==='string'?new Path2D(path):path)
}

export function gradient(c,x1,y1,x2,y2,...colors) {
  const shade=c.createLinearGradient(x1,y1,x2,y2)
  colors.forEach((v,i)=>shade.addColorStop(i/(colors.length-1),v))
  return shade
}

export function at(c,point,side,angle,paint) {
  c.save()
  c.translate(point.x,point.y)
  c.scale(side,1)
  c.rotate(-angle)
  paint()
  c.restore()
}

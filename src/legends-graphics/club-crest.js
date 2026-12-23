// A single embroidered/printed badge shared by the cap and deck clothing.
// Rasterise the circular type once, never for every animation frame.
const badges=new Map()
function crest(light){
  const sheet=document.createElement('canvas')
  sheet.width=sheet.height=384
  const c=sheet.getContext('2d')
  c.scale(4,4)
  c.translate(48,48)
  c.lineCap=c.lineJoin='round'
  const ink='#0b0c1a',gold='#ffdb17',text=light?ink:'#ffffff'
  function ring(label,r,angle,lower){
    const step=angle/(label.length-1)
    c.save()
    c.font='900 7.3px Arial, sans-serif'
    c.fillStyle=text
    c.textAlign='center'
    c.textBaseline='middle'
    c.rotate((lower?1:-1)*angle/2)
    for(const letter of label){
      c.fillText(letter,0,lower?r:-r)
      c.rotate(lower?-step:step)
    }
    c.restore()
  }
  ring('Sundsvalls Simsällskap',39,2.38,false)
  ring('· Klubben på hugget ·',39,2.23,true)
  const shape=(path,fill,line=ink,width=1.6)=>{
    const p=new Path2D(path)
    c.strokeStyle=line;c.lineWidth=width;c.stroke(p)
    c.fillStyle=fill;c.fill(p)
  }
  const snake='M-11 13Q-18 6 -6 -5L-2 -10L-12 -7L-18 -14L-17 -23L-12 -25L-8 -24L-1 -27L6 -23C13 -10 -10 -1 -2 5Q17 5 12 -11Q8 -17 13 -17C23 -18 15 -5 19 3Q22 14 8 16Q-2 19 -11 13Z'
  shape(snake,gold,'white',5)
  shape(snake,gold)
  shape('M-16 -23L-8 -21L0 -23L-2 -17L-8 -15L-14 -16Z',ink)
  shape('M-14 -21L-9 -19L-14 -18Z','#fff',ink,.5)
  shape('M-16 -12L-11 -10L-13 -6Z','#fff',ink,1)
  shape('M-11 4Q0 15 14 6Q6 16 -10 11Z','#f99c1a',ink,1.3)
  shape('M-4 -6L1 -8L-4 -1ZM10 3L13 -3L15 0ZM2 9L5 12L4 8Z','#ed8526',ink,.8)
  c.fillStyle=text;c.textAlign='center';c.font='900 12px Georgia, serif'
  c.fillText('1871',0,30)
  return sheet
}
export function clubCrest(c,x,y,size,light=false){
  if(!badges.has(light))badges.set(light,crest(light))
  c.drawImage(badges.get(light),x-size/2,y-size/2,size,size)
}

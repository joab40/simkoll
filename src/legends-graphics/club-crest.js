import { swimClub,swimClubs } from '../../shared/legends-swim-clubs.js'

// A single embroidered/printed badge shared by the cap and deck clothing.
// Rasterise the circular type once, never for every animation frame.
const badges=new Map()
function crest(light,club){
  const sheet=document.createElement('canvas')
  sheet.width=sheet.height=384
  const c=sheet.getContext('2d')
  c.scale(4,4)
  c.translate(48,48)
  c.lineCap=c.lineJoin='round'
  // Original game emblems for the regional choices.
  if(club!==swimClubs.sss){
    const paint=(path,color)=>{
      c.fillStyle=color
      c.fill(new Path2D(path))
    }
    const shield=new Path2D('M0 -43L38 -30L34 7Q29 29 0 43Q-29 29 -34 7L-38 -30Z')
    c.strokeStyle=light?'#172842':'#fff'
    c.lineWidth=7
    c.stroke(shield)
    c.strokeStyle=club.accent
    c.lineWidth=4
    c.stroke(shield)
    c.fillStyle=club.ink
    c.fill(shield)
    if(club===swimClubs.njurunda){
      paint('M-16 -5A16 16 0 1 1 16 -5Z','#ffcd46')
      paint('M-30 -2Q-17 -9 -2 0T30 -3Q20 16 1 8Q-15 2 -26 9Z','#fff')
      paint('M-23 13Q-13 8 0 15T22 12Q13 27 1 23Q-10 18 -15 20Z',club.accent)
    }else if(club===swimClubs.agir){
      paint('M0 33L-5 8Q-23 4 -23 -9V-15H-30L-19 -28L-9 -15H-15V-10Q-15 -2 -4 0V-21H-10L0 -35L10 -21H4V0Q15 -2 15 -10V-15H9L19 -28L30 -15H23V-9Q23 4 5 8Z',club.accent)
      paint('M-19 9Q-14 14 -8 13L-7 19Q-15 18 -19 9ZM19 9Q14 14 8 13L7 19Q15 18 19 9Z','#fff')
    }else if(club===swimClubs.ornskoldsvik){
      paint('M-30 4L-13 -21L-6 -11L6 -31L29 3L9 -10L4 -6L1 -12L-11 0L-14 -7Z','#fff')
      paint('M-26 9Q-16 0 1 7T27 4Q18 19 1 14Q-15 9 -21 16ZM-14 19Q-1 27 15 18L0 33Z',club.accent)
    }else if(club===swimClubs.umea){
      paint('M-28 4L-11 -17L-8 -7L9 -28L2 -3L19 -15L8 9L29 -8L14 17L4 18L9 1L-10 21L-5 -3Z',club.accent)
      paint('M-18 17L-1 23L18 17L0 33ZM-19 -31L-17 -26L-12 -24L-17 -22L-19 -17L-21 -22L-26 -24L-21 -26Z','#fff')
    }else if(club===swimClubs.timra){
      paint('M0 33L-10 13L-23 6L-28 -7L-11 0L-26 -13L-31 -26L-5 -11L0 0L5 -11L31 -26L26 -13L11 0L28 -7L23 6L10 13Z',club.accent)
      paint('M-7 -25L3 -31L14 -23L6 -23L-1 -10ZM-15 0L0 9L15 0L0 21Z','#fff')
    }else{
      paint('M26 2C21 -24 -15 -19 -12 3C-7 -3 -1 -4 5 -2C17 3 12 23 -4 22Q-27 21 -27 -1C-27 -34 22 -41 26 2Z',club.accent)
      paint('M-2 2C4 -4 12 7 3 14Q-9 22 -20 11C3 23 -10 6 -2 2ZM-7 27Q17 28 27 3Q22 26 0 34Z','#fff')
    }
    return sheet
  }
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
export function clubCrest(c,x,y,size,light=false,id){
  const club=swimClub(id)
  const key=club.short+light
  if(!badges.has(key))badges.set(key,crest(light,club))
  c.drawImage(badges.get(key),x-size/2,y-size/2,size,size)
}

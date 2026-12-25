import { naturalCut } from './natural.js'

export function salonCut(art,id,tones,{crop,tied,coils}){
  const {ctx,at,fill,line,gradient}=art
  const [ink,shade,base,light,rim]=tones
  function section(path,top,bottom){
    fill(path,gradient(-8,top,0,bottom,[light,base,shade,ink]),1.45)
  }
  function plait(x,y,angle,size,n){
    at(x,y,angle,()=>{
      ctx.scale(size,size)
      for(let i=n-1;i>=0;i--)at(0,i*8,0,()=>{
        const scale=1-i*.045
        ctx.scale(scale,1)
        for(const side of [-1,1])at(0,side*1.7,0,()=>{
          ctx.scale(side,1)
          section('M-8 -8Q-12 0 0 7Q5 4 2 -1Q-4 -3 -8 -8Z',-7,7)
          line('M-6 -3L-2 1',i%3?light:rim,1.6)
        })
      })
      at(0,n*8,0,()=>{
        section('M-3 -3Q-7 9 2 15L1 11L7 13Q3 6 3 -3Z',0,14)
        line('M-5 0L5 0','#111e34',5)
        line('M-3 -1L1 -1','#80fff1',1.5)
      })
    })
  }
  if(id<=15||[25,26,35,36].includes(id))crop(art,tones)
  if(id===10)return at(0,-5,0,()=>{
    ctx.scale(.98,.85)
    coils(art,tones,false)
  })
  if(id===26)return at(1,-2,0,()=>{
    ctx.scale(.96,1.04)
    coils(art,tones,false)
  })
  if(id===27||id===34||id===35){
    function twist(path,width){
      line(path,ink,width+1.2)
      line(path,shade,width)
      ctx.save()
      ctx.setLineDash([width*.45,width*.5])
      line(path,base,width*.7)
      ctx.setLineDash([width*.13,width*1.76])
      line(path,light,width*.35)
      ctx.restore()
    }
    for(let i=0;i<8;i++){
      const x=-27-i*2.15,end=(id===34?82:id===35?37:30)+8*Math.sin(i*1.2)
      twist('M-29 -17C'+(x-12)+' 2 '+(x+6)+' 18 '+(x-3)+' '+end,id===35?2.45:3.85)
    }
    if(id===35){
      for(let i=0;i<6;i++){
        const y=-18-i*4
        twist('M'+(28-i*2.8)+' '+y+'Q-9 '+(y-20)+' -34 '+(4-3*i),4)
      }
    }else{
      tied(art,tones)
      for(let i=0;i<10;i++){
        const x=6-i*2,y=-44+i*1.9
        if(id===34||i<4)twist('M'+x+' '+y+'Q-32 '+(y-5)+' -35 '+(-13+i*1.84),4.5)
        if(id===27||i<4){
          const z=-25+6.6*i
          twist('M'+z+' '+(-35-8*Math.sin(i*.35))+'q'+(i-3)+' 13 '+(i-5)+' '+(id===27?26+5*Math.sin(i*4):16),4.5)
        }
      }
    }
    return
  }
  const lean=-Math.atan(art.gravity??0)*180/Math.PI
  if(id===32)plait(-31,-3,lean-4,1.16,10)
  if(id===33){plait(-38,-6,lean+4,.89,11);plait(-29,1,lean-9,.83,12)}
  naturalCut(art,id,tones)
}

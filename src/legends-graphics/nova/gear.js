// Poolside items stay on the deck. Worn items are drawn in joint space.
export function poolKit({at,fill,line,oval,gradient,model}){
  if(model.board)at(83,407,6,()=>{
    const [shade,base,rim]=[
      ['#121528','#303746','#717989'],['#830a24','#eb2833','#ff8a68'],['#05248c','#0760ed','#40cbff'],
    ][model.boardColor]
    const path='M-26 77L-30 -29C-32 -81 32 -81 30 -29L26 77Q2 66 -21 77Z'
    fill(path,shade,3)
    at(-4,-3,0,()=>{
      fill(path,gradient(-27,-22,35,3,[rim,base,shade]),2)
      line('M-25 16Q-15 5 -4 17T26 14M-25 30Q-15 19 -4 31T26 28',rim,5)
      line('M-20 -36L-7 -41M6 -41L19 -36','#081122',7)
      line('M-21 -48Q-12 -63 6 -60','#e0f6ff',1.8)
    })
  })
  if(model.buoy)at(74,466,-9,()=>{
    const path='M-24 -26Q-20 -40 16 -34Q33 -31 21 -10Q15 -3 24 19Q28 37 2 34Q-28 37 -23 20Q-14 3 -24 -26Z'
    fill(path,model.buoyColor?'#2171e4':'#202535',2.4)
    line('M-16 -21Q6 -29 15 -18M-14 23Q-1 16 15 24',model.buoyColor?'#f1ffff':'#65687d',7)
    line('M-17 -31Q-6 -36 9 -32','#c7d9f9',2)
  })
  if(model.resistance===1)at(-84,460,8,()=>{
    fill('M-22 31Q-35 -49 1 -47Q29 -38 25 29L15 34L0 29L-15 35Z','#ffba09',2.5)
    line('M-14 31Q-19 -25 -4 -43M9 29Q25 -22 5 -42','#ec7512',4)
    line('M-22 25Q-9 13 0 24L19 21','#fff89d',3)
  })
  if(model.resistance===2)at(-87,432,9,()=>{
    oval(0,0,24,63,'#0d1629')
    oval(0,0,11,45,'#233a54')
    line('M-6 -57Q-26 -45 -13 26M7 -58Q18 -49 18 -36','#6e8295',2.5)
    line('M-12 -59L8 -54','#e7efff',5)
  })
}

export function belt({fill,line},pose){
  const [x,y]=pose.hip
  line('M'+(x-37)+' '+(y+215)+'Q'+(x-72)+' 245 -86 411','#151829',5)
  line('M'+(x-38)+' '+(y+215)+'q36 8 74 1','#060e1e',13)
  line('M'+(x-38)+' '+(y+213)+'q36 8 74 1','#394864',4)
  fill('M'+x+' '+(y+212)+'h16v13h-16Z','#a0afc4',2)
}

export function fin({fill,line,model,gradient},near){
  const black=model.finColor===1
  const path='M-13 1Q0 8 12 0L'+(near?42:63)+' 30L'+(near?17:40)+' 47L-16 30Z'
  fill(path,gradient(-12,10,40,36,black?['#06091a','#464d66','#0c152c']:['#b2c1dc','#fff','#dde5f7']),2.5)
  line('M-14 4L-12 26L'+(near?12:34)+' 42M13 5L'+(near?37:56)+' 31',black?'#78869a':'#9eb1cd',2.4)
  line(near?'M0 21L11 17':'M11 22L20 16','#e61740',5.5)
  line('M-11 -3Q0 5 10 -4',black?'#111523':'#ffffff',4)
}

export function handKit({ctx,at,fill,line,oval,model},arm){
  const {wrist,turn,side,elbow}=arm
  const angle=Math.atan2(wrist[1]-elbow[1],wrist[0]-elbow[0])*180/Math.PI
  if(model.design?.band && side>0)at(...wrist,angle,()=>{
    fill('M-10 -9H-2V9H-10Z',model.design.cuff,1.5)
    if(model.design.band===2)line('M-8 -8V8','#fff8',1.8)
  })
  if(model.watch && side<0)at(...wrist,angle,()=>{
    fill('M-11 -10H-1V10H-11Z',model.design?.strap??'#192034',1.6)
    oval(-6,1,7,7,'#061527')
    oval(-6,1,5,5,'#24e0de')
    line('M-8 2L-6 0L-6 -2','#122645',1.6)
  })
  if(model.paddles)at(...wrist,arm.onHip && arm.raised<.34?-side*90:turn,()=>{
    ctx.scale(.96,.96)
    fill('M-18 1Q-30 -39 -3 -46Q24 -48 19 1L11 5Q1 -2 -12 5Z','#15192b',2.5)
    line('M-15 -28Q-13 -40 -4 -42M-12 -8H11M-8 -21H9','#637795',2.7)
    for(const [x,y] of [[-9,-31],[0,-36],[8,-32],[14,-22],[-15,-16],[13,-13],[-12,-24]])oval(x,y,1.3,1.3,'#ebf3ff')
  })
}

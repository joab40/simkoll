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

// Short training fins. The instep and open heel stay centred on the
// ankle. Only the flexible blade foreshortens on the foot facing us.
export function fin({ctx,fill,line,model,gradient},near){
  const dark=model.finColor===1
  const rim=dark?'#3b5273':'#8baace'
  const shine=dark?'#a1c9ea':'#fff'
  const edge='#081c37'
  const face=dark?['#0b1729','#304961','#0a1525']:['#a3bdd7','#f7fcff','#c6d9ee']
  const blade=near?'M-12 17Q1 23 19 14Q27 25 43 35Q47 38 43 41Q26 44 15 53Q12 54 9 51Q-4 38-13 28Z':
    'M-12 17Q8 23 24 14Q40 24 60 29Q64 31 62 34Q51 38 45 47Q42 50 38 48L-12 30Z'
  fill(blade,gradient(3,18,16,52,dark?['#091329','#314e6c','#0c1a31']:['#a7c7e4','#f8ffff','#92b5d5']),1.7)
  line(near?'M-10 27Q4 38 13 51M20 19Q29 30 43 38':'M-8 28Q13 37 41 46M25 18Q42 27 60 32',edge,3.8)
  line(near?'M-7 27Q5 36 14 49M21 21Q30 30 42 37':'M-6 28Q16 37 40 44M26 19Q43 27 58 31','#18d7ea',1.45)
  line(near?'M4 28L17 44M17 25L33 38':'M6 28L36 39M20 25L48 33',rim,1.8)
  // Moulded heel cup, rolled silicone lip, vent and grip on the instep.
  ctx.save()
  if(!near)ctx.transform(1,0,.26,.95,0,0)
  fill('M-13 -2Q0 6 13 -2Q13 8 21 13Q30 19 25 25Q16 33 0 31Q-17 28 -15 19Z',gradient(-15,8,22,4,face),1.7)
  fill('M-13 0Q-7 5 -9 14Q-9 24 8 30Q-14 28 -14 18Z',edge)
  line('M-12 -2Q0 6 13 -2',edge,3.4)
  line('M-9 1Q0 6 11 0',shine,1.25)
  line('M-8 13Q-5 24 6 27','#18d7ea',2)
  fill('M0 11L14 7L4 13ZM3 15L16 11L6 17Z',edge)
  fill('M5 26Q12 19 24 21Q21 27 5 26Z',edge)
  line('M6 25Q12 18 23 20',shine,1.2)
  ctx.restore()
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

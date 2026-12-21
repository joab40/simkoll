// The trim moves with the fabric and is clipped to the selected cut.
export function print({model,line,fill,cloth},upper){
  const [ink,,mid,rim]=cloth
  if(model.pattern===0){
    line('M-34 124L-8 168L-30 170L-2 225M33 223L17 270L39 262L18 331',rim,4)
    line('M-33 213L-19 260L-42 250L-22 306',mid,6)
  }else if(model.pattern===1){
    for(let i=0;i<3;i++)line('M-56 '+(162+i*10)+'q26 -28 55 -5t57 -6M-59 '+(273+i*10)+'q26 -28 55 -5t57 -6',i===1?rim:mid,5)
  }else if(model.pattern===2){
    for(let i=0;i<7;i++){
      const y=135+i*31
      fill('M-52 '+y+'l53 2 -29 34ZM58 '+y+'l-40 23 25 8Z',i%2?mid:rim)
      line('M-42 '+y+'l45 27 49 -20',ink,2)
    }
  }else if(model.pattern===4){
    line('M-33 99L-12 165L-36 247L-23 316M10 150L42 212L5 262L39 332M-53 290L44 195M17 126L-52 179M-23 329L52 222',rim,2.2)
    line('M-42 212L-7 316M-52 270L38 171M4 289L33 321',mid,3)
  }
  if(!upper){
    const seam=model.raceSuit
    if(seam===1)line('M-36 226L-26 327M-28 226L-18 327M34 226L29 327M26 226L21 327',rim,3)
    if(seam===2)line('M-57 252Q0 198 52 255M-57 265Q0 211 52 268',rim,4)
    if(seam===3)line('M-51 220L-44 333M44 219L40 333','#e6fbff',1.8)
  }
}

export function flag({model,fill,line,oval}){
  fill('M0 0H22V15H0Z','#f3ffff',1.1)
  switch(model.avatar){
    case 0:
      fill('M1 1H21V14H1Z','#0a45b0')
      line('M8 1V14M1 7.5H21','#ffde3d',2.8)
      break
    case 1:
      line('M8 1V14M1 7.5H21','#103580',3.6)
      break
    case 2:
      fill('M0 0H22V15H0Z','#009e52')
      fill('M1 7.5L11 1L21 7.5L11 14Z','#ffe121')
      oval(11,7.5,4,4,'#10296c')
      line('M8 6L14 9','#fff',1.25)
      break
    case 3:oval(11,7.5,5,5,'#e5273a'); break
  }
}

export function top(art,pose){
  const {ctx,model,fill,gradient,cloth,jacket,line,at,mesh,skin}=art
  const [ink,shade,mid,rim]=cloth
  const jacketOn=model.suit===3
  const torso='M-17 108Q-9 123 12 108L38 115Q51 132 46 153L38 189L41 221Q-3 228 -45 219Q-37 195 -46 158Q-52 131 -42 116Z'
  if(model.suit===0){
    fill(torso,gradient(-45,140,46,161,[skin.deep,skin.tone,skin.light,skin.mid]),2.4)
    line('M-32 120Q-16 128 0 126M14 126L28 123M-27 157Q4 168 28 158',skin.shadow,2.4)
    fill('M-40 155Q-27 179 -27 213L-41 215Z',skin.shadow)
    line('M-41 212Q1 220 39 212',ink,9)
    line('M-41 210Q1 218 39 210',rim,2)
    return
  }
  fill(torso,gradient(-39,164,45,158,jacketOn?
    ['#acb8df','#f3f5ff','#fff','#b9ceee']:[ink,shade,shade,ink]),2.4)
  ctx.save();ctx.clip(new Path2D(torso))
  if(jacketOn){
    fill('M-49 190L-16 206L-42 180L-23 191L-35 161L-10 190L-19 179L-23 149L-11 161L-10 133L-5 161L-15 194L-11 198L-13 207L-4 206L-40 221Z','#bcc6e5')
    line('M-43 120L-19 122L1 142M38 116L17 124L7 142',jacket,9)
    line('M-41 118L-19 121L-4 135','#fffcf6',2)
    line('M-32 208L-23 178M34 206L29 181','#535778',2.2)
    line('M4 111L7 217','#303653',3)
    line('M7 139L8 149','#d7ad3d',4)
    line('M-44 214Q0 223 42 215','#6b7294',1.6)
  }else{
    fill(torso,mesh)
    print(art,true)
    fill('M-47 144L-18 156L-39 155L-26 188L-15 195L-29 195L-19 208L-34 200L-34 218L-47 225Z',ink)
    line('M-42 116L-20 110Q-3 137 15 110L40 117','#f4faff',3)
    line('M-32 157Q-10 168 22 161M-19 208L19 192','#80b6fc56',2.5)
  }
  ctx.restore()
  if(jacketOn){
    fill('M-17 105L-26 96L-30 110L5 133Q-8 115 -17 105ZM15 103L21 99L27 111L5 133Z','#f3f8ff',2)
    line('M-24 101L-26 109L-8 121M19 104L21 110L15 115',jacket,3.8)
  }
  at(11,135,-3,()=>flag(art))
}

export function sleeve({ctx,fill,line,gradient,model,cloth,jacket},path,a,b,w){
  const long=model.suit===3
  const [ink,shade,,rim]=cloth
  const seam='M'+a(38,-24)+'Q'+a(44,0)+' '+a(38,24)
  ctx.save()
  if(!long)ctx.clip(new Path2D(seam+'L'+a(-30,25)+'L'+a(-30,-25)+'Z'))
  fill(path,gradient(...a(12,-18),...a(12,18),long?
    ['#a5accf','#f4f6ff','#fff','#ced6f2']:[ink,shade,shade,ink]),2.5)
  ctx.clip(new Path2D(path))
  if(long){
    line('M'+a(-14,6)+'Q'+a(9,8)+' '+a(62,11)+'Q'+b(24,16)+' '+w(0,5),jacket,9)
    line('M'+a(34,8)+'L'+a(46,-8)+'L'+a(38,-5)+'M'+b(16,12)+'L'+b(22,-12)+'M'+b(26,-15)+'L'+b(33,8),'#a4b2d8',3)
    line('M'+w(-9,-16)+'L'+w(-9,16),'#232b4b',3)
  }else{
    line('M'+a(-15,8)+'L'+a(43,13),'#f5faff',4)
    line('M'+a(-11,3)+'L'+a(43,7),rim,2)
    line(seam,ink,6)
  }
  ctx.restore()
}

// The trim moves with the fabric and is clipped to the selected cut.
export function print({model,line,fill,cloth,shorts},upper){
  const [ink,,mid,rim]=upper?cloth:shorts
  const pattern=model.design?['bolt','wave','prism','plain','graphite','pixel'].indexOf(model.design.print):model.pattern
  if(pattern===0){
    if(!upper&&model.suit===2){
      line('M-16 245L-41 279L-32 275L-43 314M43 248L27 280L36 276L17 327',rim,2.4)
      line('M-42 291L-36 285M30 302L36 290','#e4fbff',1.8)
    }else{
      line('M-34 124L-8 168L-30 170L-2 225M33 223L17 270L39 262L18 331',rim,4)
      line('M-33 213L-19 260L-42 250L-22 306',mid,6)
    }
  }else if(pattern===1){
    for(let i=0;i<3;i++)line('M-56 '+(162+i*10)+'q26 -28 55 -5t57 -6M-59 '+(273+i*10)+'q26 -28 55 -5t57 -6',i===1?rim:mid,5)
  }else if(pattern===2){
    for(let i=0;i<7;i++){
      const y=135+i*31
      fill('M-52 '+y+'l53 2 -29 34ZM58 '+y+'l-40 23 25 8Z',i%2?mid:rim)
      line('M-42 '+y+'l45 27 49 -20',ink,2)
    }
  }else if(pattern===4){
    line('M-33 99L-12 165L-36 247L-23 316M10 150L42 212L5 262L39 332M-53 290L44 195M17 126L-52 179M-23 329L52 222',rim,2.2)
    line('M-42 212L-7 316M-52 270L38 171M4 289L33 321',mid,3)
  }
  if(pattern===5){
    for(let i=0;i<8;i++)for(let j=0;j<4;j++){
      fill('M'+(-45+12*i)+' '+((upper?158:260)+(j+(i%3))*10)+'h6v6h-6Z',rim)
    }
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
    case 4:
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
  const torso=model.suit===0?
    'M-17 108Q-9 123 12 108L38 115Q51 132 46 153L38 189L41 221Q-3 228 -45 219Q-37 195 -46 158Q-52 131 -42 116Z':
    jacketOn?
      'M-21 102L13 101Q32 109 40 123Q41 134 34 174L39 214L41 224L38 232L39 246Q-2 251 -44 246L-45 235L-48 230Q-44 192 -46 167Q-53 132 -45 115Z':
      'M-17 103Q-9 119 14 103Q48 109 45 131L42 157Q41 171 38 181L34 211L37 229L36 237L39 253Q-3 256 -45 251L-43 238L-46 233Q-39 202 -45 183Q-56 157 -51 134Q-52 115 -36 110Z'
  if(model.suit===0){
    if(model.avatar===4){
      fill(torso,gradient(-44,145,45,158,[skin.deep,skin.mid,skin.tone,skin.mid,skin.shadow]),2.3)
      fill('M-42 145Q-37 159 -12 157L7 151Q20 158 41 147L37 166L26 176L20 194L3 209L15 187L19 170L10 158L1 163L-16 160L-21 182L-15 198L-35 178Z',skin.deep+'88')
      fill('M-35 135L-23 125L-4 129L-18 129ZM9 127L26 122L39 132L26 127Z',skin.light+'85')
      line('M-38 145Q-30 165 0 154L5 150M10 151Q32 162 42 143',skin.ink,1.8)
      line('M-34 119L-7 125M14 123L29 118M6 138L5 149M1 168L-3 176L1 184M2 194L4 195',skin.shadow,2.1)
      fill('M-18 163L-5 167L-13 171L-21 169ZM-17 179L-6 181L-15 186ZM17 166L22 161L20 169L10 175ZM14 177L17 179L9 190Z',skin.shadow+'96')
      line('M-41 211Q0 220 39 212',ink,9)
      line('M0 217L4 213M6 217L10 213',rim,3)
      return
    }
    fill(torso,gradient(-45,140,46,161,[skin.deep,skin.tone,skin.light,skin.mid]),2.4)
    line('M-32 120Q-16 128 0 126M14 126L28 123M-27 157Q4 168 28 158',skin.shadow,2.4)
    fill('M-40 155Q-27 179 -27 213L-41 215Z',skin.shadow)
    line('M-41 212Q1 220 39 212',ink,9)
    line('M-41 210Q1 218 39 210',rim,2)
    return
  }
  const fabric=jacketOn&&!model.design?['#acb8df','#f3f5ff','#fff','#b9ceee']:[ink,shade,mid,shade,ink]
  fill(torso,gradient(-49,164,47,158,jacketOn?fabric:[shade,mid,mid,shade]),2.4)
  ctx.save();ctx.clip(new Path2D(torso))
  if(jacketOn){
    if(model.design)print(art,true)
    // The seams go under the sleeves and the cuffs end inside the pockets.
    fill('M-49 151L-32 166L-27 192L-17 209L-29 201L-20 220L-8 228L-29 222L-45 236Z','#a1b0d7')
    fill('M-40 143L-19 159L-13 185L-20 176L-17 198L-34 171ZM36 153L21 204L34 196L26 213L11 225L34 215L23 231L43 233Z','#d4dcf0')
    fill('M-44 117L-9 134L-23 120L-9 145ZM34 127L29 149L37 140L39 154L43 118Z','#fff')
    line('M-47 176Q-45 141 -32 122L1 143M47 176Q41 136 32 121L8 143',jacket,10)
    line('M-39 154L-30 129L-7 141M31 130L39 153','#fff',1.8)
    line('M-32 222L-22 186M34 224L28 189','#5b6681',3)
    line('M-32 217L-24 185M31 221L26 189','#fff',1.5)
    line('M-46 230Q-6 239 43 232','#8999ba',1.45)
    line('M-46 241L39 243','#fff',2.2)
    line('M5 116L8 187L5 220L6 247','#1b2840',3.3)
    line('M7 139L9 190M8 211L7 225','#888fb8',1.25)
    line('M6 140L7 151','#d7ad3d',3)
  }else{
    fill(torso,mesh)
    if(model.design||model.pattern!==0)print(art,true)
    else fill('M-22 255L16 188L-3 194L32 150L10 188L26 183Z',mid+'44')
    fill('M-49 145Q-30 162 -6 157L-11 177L-5 187L-18 180L-23 205L-31 187L-31 217L-24 209L-22 226L6 218L-30 244L-14 243L-31 255H-52Z',ink+'45')
    fill('M-32 128L-3 120L16 121L38 134L33 159Q20 167 -5 154Q-20 159 -32 152Z',mid+'29')
    fill('M38 169L8 213L24 206L5 227L23 219L35 208ZM-40 229L-32 220L-32 228L-8 218L-23 233Z',mid+'39')
    line('M-44 116L-21 106Q-6 129 16 106L39 116',rim,3)
    line('M-41 137L-33 118L-19 111M35 113Q27 123 31 145Q35 154 43 157','#a2d0fc',1.2)
    line('M-30 159Q-12 165 -6 161M-19 239L12 221M10 233L31 223','#80b6fc60',2.5)
    line('M-44 246Q3 251 39 248',ink,2.8)
  }
  ctx.restore()
  if(jacketOn){
    fill('M-23 98L-15 93Q0 103 11 95L20 100L6 122Z','#16223b')
    fill('M-17 105L-26 96L-30 110L5 133Q-8 115 -17 105ZM15 103L21 99L27 111L5 133Z','#f3f8ff',2)
    line('M-24 101L-26 109L-8 121M19 104L21 110L15 115',jacket,3.8)
  }
  at(jacketOn?14:7,jacketOn?144:133,-2,()=>flag(art))
}

export function sleeve({ctx,fill,line,gradient,model,cloth,jacket},path,a,b,w,side){
  const long=model.suit===3
  const stripe=-side
  const [ink,shade,,rim]=cloth
  const seam='M'+a(38,-30)+'Q'+a(44,0)+' '+a(38,30)
  ctx.save()
  if(!long)ctx.clip(new Path2D(seam+'L'+a(-30,30)+'L'+a(-30,-30)+'Z'))
  fill(path,gradient(...a(12,-18),...a(12,18),long&&!model.design?
    ['#a5accf','#f4f6ff','#fff','#ced6f2']:[ink,shade,cloth[2],shade,ink]),2.5)
  ctx.clip(new Path2D(path))
  if(long){
    fill('M'+b(4,-17)+'L'+b(13,-6)+'L'+b(14,-10)+'L'+b(21,-2)+'L'+b(18,-15)+'Z','#adbadd')
    fill('M'+a(37,-23)+'L'+a(51,3)+'L'+a(44,-5)+'L'+a(45,0)+'Z','#aebbe2')
    line('M'+a(-15,8*stripe)+'Q'+a(9,9*stripe)+' '+a(62,11*stripe)+'Q'+b(24,15*stripe)+' '+w(0,7*stripe),jacket,10)
    fill('M'+a(24,-14)+'L'+a(49,-3)+'L'+a(44,-10)+'L'+a(56,-4)+'L'+a(60,-13)+'Z','#8492bf')
    line('M'+a(34,8)+'L'+a(46,-8)+'L'+a(38,-5)+'M'+b(16,12)+'L'+b(22,-12)+'M'+b(26,-15)+'L'+b(33,8),'#a4b2d8',3)
    line('M'+w(-9,-16)+'Q'+w(-7,1)+' '+w(-9,16),'#232b4b',2.4)
    line('M'+w(-5,-16)+'L'+w(-5,16),'#eaf3ff',5)
  }else{
    line('M'+a(-16,9*stripe)+'Q'+a(6,16*stripe)+' '+a(43,12*stripe),'#f5faff',4)
    line('M'+a(-11,4*stripe)+'Q'+a(6,11*stripe)+' '+a(43,7*stripe),rim,1.4)
    line(seam,ink,6)
  }
  ctx.restore()
}

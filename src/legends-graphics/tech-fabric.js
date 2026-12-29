// One fabric layout for the shop, the five dyed illustrations and the 3D
// athlete. The waist is at y=200. Jammers use the lower half of the sheet.
const ink='#06091e'
const white='#eeffff'
function gradient(c,x,y,u,v,...colors){
  const g=c.createLinearGradient(x,y,u,v)
  colors.forEach((s,i)=>g.addColorStop(i/(colors.length-1),s))
  return g
}

export function paintFabric(c,suit){
  const {id,base,panel,color}=suit
  const path=(d,paint,width=0)=>{
    const p=new Path2D(d)
    if(!width){c.fillStyle=paint;c.fill(p)}
    else {c.strokeStyle=paint;c.lineWidth=width;c.stroke(p)}
  }
  const both=draw=>{
    c.save();draw();c.translate(200,0);c.scale(-1,1);draw();c.restore()
  }
  c.save()
  c.lineJoin='round'
  c.fillStyle=gradient(c,10,384,146,12,base,panel,base)
  c.fillRect(-20,-10,240,420)
  const sheen=gradient(c,8,388,126,37,panel,color,panel,color)
  const body=gradient(c,86,0,90,400,base,base+'d8',base,base+'df')
  const seams=(d,w=2)=>{
    path(d,ink+'b8',w+2.2);path(d,sheen,w)
  }
  switch(id){
    case 'tech-veloce':
      both(()=>{
        path('M-16 0H44Q8 130 69 204Q21 283 47 405H-16Z',sheen)
        path('M-4 35Q20 184 58 211Q9 336 40 410H-4Z',body)
        path('M-4 106L52 216L0 335Z',panel)
        for(let i=0;i<15;i++)path('M0 '+(149+i*9)+'l50 39',color+'62',1.2)
        seams('M36 17Q12 139 71 203Q21 282 48 405',2.4)
        path('M5 372L72 237L23 365Z',sheen)
      })
      path('M43 395Q69 301 104 271Q85 325 92 397L101 336L110 398Q108 301 147 253Q90 283 74 317Z',base+'bb')
      break
    case 'tech-primo':
      path('M-10 2H210V413H-10Z',body)
      both(()=>{
        path('M33 5C90 105 -17 155 82 247Q40 314 22 408H-4V9Z',gradient(c,0,24,88,339,panel,'#155d84',panel))
        for(let j=0;j<39;j++)for(let i=0;i<7;i++){
          const x=i*9+(j%2)*4.5-4,y=12+j*10
          const edge=39+13*Math.cos(y*.024)+10*Math.sin(y*.092)
          if(x<edge)path('M'+x+' '+y+'l4 4 -4 5 -4 -5Z',((i+j)%3?color:panel)+(x>edge-10?'36':'7a'))
        }
        seams('M56 2Q90 63 48 119Q19 178 82 247L27 403',2.5)
        path('M0 148Q48 283 70 284Q25 347 30 406H-3Z',base+'ca')
        path('M0 177L56 280L13 381L34 286Z',sheen)
        path('M-3 358L72 294L44 332Z',color+'aa')
      })
      break
    case 'tech-intent':
      both(()=>{
        path('M-5 0H50L76 93L52 165L79 208L47 316L63 405H-5Z',base)
        path('M0 50L60 100L23 255L54 201L8 380H0Z',panel)
        seams('M53 8L76 94L52 165L79 208L47 316L63 405',3)
        path('M28 247L8 372L44 264L27 301L69 216Z',color)
        path('M58 353L83 264L90 397Z',panel)
      })
      break
    case 'tech-valor':
      path('M-8 0H208V413H-8Z',body)
      both(()=>{
        path('M9 34Q90 135 26 269L-5 358V10Z',panel)
        path('M-4 196Q2 297 64 404H19Q1 285 -4 246Z',sheen)
        seams('M23 2Q83 149 31 246C6 302 64 332 75 405')
        path('M0 220Q37 283 93 284Q29 296 0 237Z',panel)
      })
      break
    case 'tech-venzo':
      for(let j=-1;j<12;j++){
        c.save();c.translate(0,j*41)
        path('M-6 0L45 22L147 -21L208 12V31L158 5L39 26Z',j%3===0?color:base)
        path('M-8 17L45 30L148 -13L210 31',j%2?white+'70':color,1.3)
        c.restore()
      }
      both(()=>{
        path('M-6 10L47 23Q12 143 50 231Q29 301 55 411H-6Z',body)
        seams('M37 78Q12 136 50 231Q29 301 55 411')
      })
      break
    case 'tech-air3':
      both(()=>{
        for(let j=0;j<19;j++)path('M0 '+(j*21)+'q32 53 73 57q-40 6 -73 -34Z',j%3?base+'80':color+'7e')
        path('M10 15C80 117 8 129 80 204C13 272 109 316 52 401Q95 314 54 273L21 400H0Z',base+'a0')
        seams('M36 18C87 87 30 136 80 204C22 277 105 316 52 401',1.5)
      })
      break
    case 'tech-glide':
      both(()=>{
        path('M0 4H36Q82 181 28 303L66 402H0Z',body)
        for(let j=0;j<15;j++){
          path('M-7 '+(130+j*17)+'l71 84',color+'52',1)
          path('M-7 '+(161+j*17)+'l71 -84',color+'52',1)
        }
        seams('M56 19Q76 86 40 152Q90 203 44 311L69 411')
        path('M-2 331L80 253L0 362Z',sheen)
      })
      break
    default: { // GX・SONIC 6. Three distinct tape constructions.
      const cr=id==='tech-cr',nv=id==='tech-nv'
      path('M-8 0H208V413H-8Z',body)
      both(()=>{
        const tape=cr?'M46 9L63 74L28 205L77 289L39 400':
          nv?'M38 5Q92 162 44 222L55 399':'M39 5C63 137 25 113 66 221Q6 247 26 400'
        path(tape,panel,nv?27:18)
        seams(tape,2.1)
        if(nv){
          path('M-3 148L38 228L26 399H-6Z',panel+'ab')
          for(let j=0;j<7;j++)path('M0 '+(258+j*18)+'l41 -42',white+'4d',1.1)
          seams('M23 224L35 414',1.4)
        }else if(cr){
          path('M12 133L15 213L60 289L17 380L31 289L0 237Z',sheen)
          path('M0 345L92 250L7 366Z',panel)
        }else{
          path('M-5 162Q96 263 76 404Q48 292 -5 280Z',panel)
          path('M-5 199Q75 281 77 400Q52 274 -5 237Z',sheen)
          path('M26 388Q27 293 66 282Q47 289 26 388Z',color)
        }
      })
    }
  }
  c.restore()
}

// Map the design to each existing silhouette before the original ink, hands,
// club patches and highlights are composited. No new bitmap per costume.
export function printTech(c,suit,avatar){
  const [x,width,y,hem]=[[340,342,310,980],[310,357,448,960],[330,355,257,952],
    [330,353,486,970],[342,337,332,994]][avatar]
  c.save()
  c.translate(x,y)
  c.scale(width/200,(hem-y)/400)
  paintFabric(c,suit)
  c.restore()
}

export function drawTechProduct(c,item,jammers){
  const {base,panel,color}=item
  const height=jammers?234:425
  c.save()
  c.clearRect(0,0,c.canvas.width,c.canvas.height)
  c.scale(c.canvas.width/226,c.canvas.height/height)
  c.translate(13,jammers?-181:8)
  const stroke=(p,f,w)=>{c.strokeStyle=f;c.lineWidth=w;c.stroke(p)}
  const fill=(p,f)=>{c.fillStyle=f;c.fill(p)}
  const neck='M44 8Q53 3 62 4C69 56 131 56 138 4Q147 3 156 8'
  const top=jammers?'M17 201Q100 211 183 201':neck+
    'Q153 51 176 78C175 116 153 126 170 166Q180 189 183 201'
  const cut=new Path2D(top+'Q201 243 191 310L183 390Q154 399 116 395L105 299Q100 280 95 299L84 395Q46 399 17 390L9 310Q0 243 17 201'+
    (jammers?'Z':'Q20 189 30 166C47 126 25 116 24 78Q47 51 44 8Z'))
  if(!jammers){
    const back=new Path2D('M47 8L61 5Q99 26 140 5L154 8L160 65H41Z')
    fill(back,ink);stroke(back,panel,2)
    stroke(new Path2D('M55 8L122 74M145 8L78 74'),panel,8)
  }
  stroke(cut,ink,6)
  c.save();c.clip(cut)
  paintFabric(c,item)
  // Micro knit, reflected light over the legs, taped edges, bonded waistband.
  for(let y=0;y<408;y+=3){
    stroke(new Path2D('M0 '+y+'l208 -14'),'#c8ebff12',.8)
  }
  fill(cut,gradient(c,2,0,198,0,'#000418ac','#ffffff0a','#ffffff23','#17264309','#03092791','#07102426','#ffffff30','#eefcff08','#040721bc'))
  const seam=new Path2D('M7 221Q56 229 94 295M193 221Q144 229 106 295M100 217V282')
  stroke(seam,ink+'6a',2.4);stroke(seam,white+'30',.85)
  if(jammers){
    const waist=new Path2D('M12 189H191V216Q100 225 12 216Z')
    fill(waist,gradient(c,16,0,186,0,ink,base,panel,base,ink))
    stroke(waist,white+'62',1.3)
    stroke(new Path2D('M6 206Q100 217 194 206'),ink+'91',2)
  }else{
    stroke(new Path2D(neck),color,6)
    stroke(new Path2D('M12 81Q99 119 188 81'),ink+'42',2)
    fill(new Path2D('M31 86Q100 111 169 86Q110 135 31 86Z'),white+'13')
  }
  const cuffs=new Path2D('M7 380Q48 389 91 385M109 385Q155 389 193 380')
  stroke(cuffs,ink+'bb',17);stroke(cuffs,color,2)
  c.textAlign='center';c.font='italic 900 12px Arial,sans-serif'
  c.shadowColor=ink;c.shadowBlur=4;c.fillStyle=white
  c.fillText(item.brand,jammers?145:100,jammers?249:70,51)
  c.restore()
  stroke(cut,gradient(c,36,0,145,400,color,white+'a5',ink,white+'a2',panel),1.7)
  c.restore()
}

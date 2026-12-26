// Painted once per stage. The WebGL pullup scene uses the same view to
// the horizon, with physical flooring and a foreground bar of its own.
export function venueBackdrop(c,w,h,venue){
  c.save()
  c.scale(w/600,h/296)
  c.lineCap=c.lineJoin='round'
  const ink='#10243e',steel='#a3c4d6',sun='#fff6d5',red='#f0442d'
  function stripe(y,end,...colors){
    const g=c.createLinearGradient(0,y,0,end)
    colors.forEach((v,i)=>g.addColorStop(i/(colors.length-1),v))
    return g
  }
  function box(color,x,y,a,b){c.fillStyle=color;c.fillRect(x,y,a,b)}
  function oval(color,x,y,a,b=a){
    c.fillStyle=color;c.beginPath();c.ellipse(x,y,a,b,0,0,Math.PI*2);c.fill()
  }
  function path(color,size,...points){
    c.beginPath()
    for(let i=0;i<points.length;i+=2)c.lineTo(points[i],points[i+1])
    if(size){c.strokeStyle=color;c.lineWidth=size;c.stroke()}
    else {c.fillStyle=color;c.fill()}
  }
  function frame(color,width,...points){
    path('#0b1c3380',width+2,...points);path(color,width,...points)
    c.translate(-.7,-1);path('#ffffff65',1,...points);c.translate(.7,1)
  }
  function city(){
    box(stripe(0,142,'#309ae6','#8cdeff','#ffefc0'),0,0,600,200)
    for(const [x,y] of [[120,54],[473,32],[562,71]]){
      for(let j=0;j<7;j++)oval('#ffffff9a',x+18*j,y-6*Math.sin(j),25,6+j%3*3)
    }
    const glow=c.createRadialGradient(84,26,3,84,26,130)
    glow.addColorStop(0,'#fffde4');glow.addColorStop(1,'#ffffea00')
    box(glow,0,0,220,160)
    for(let i=0;i<12;i++)oval('#629fbc',i*55,137,80,22+10*Math.sin(i))
    for(let i=0;i<18;i++){
      const x=34*i,y=87+(i*19)%35
      box(i%2?'#e4b089':'#f4e3bf',x,y,34,72)
      box('#708599',x+24,y,10,72);box('#495f76',x-1,y-2,36,3)
      for(let b=0;b<6;b++)for(let a=0;a<3;a++)box('#6188a1',x+3+a*7,y+3+8*b,4,5)
    }
    for(let i=0;i<37;i++){
      const x=i*17,y=121+Math.sin(i*7)*12
      box('#566458',x,y,3,48)
      oval('#216e66',x,y+8,15,20);oval('#65a447',x-4,y,13,16);oval('#bad951',x-9,y-7,7,9)
    }
    box(stripe(148,185,'#a4d853','#4c943b'),0,148,600,52)
  }
  function tiles(color){
    box(stripe(192,296,...color),0,192,600,104)
    for(let x=-600;x<=1200;x+=118)path('#08152e66',1,300+(x-300)*.3,192,x,296)
    for(const y of [195,205,222,249,293]){
      box('#0a1c3580',0,y,600,1);box('#ffffff25',0,y+1,600,1)
    }
  }
  function water(x,y,width){
    box(stripe(y,y+44,'#1aa9d3','#22edf1','#0577b4'),x,y,width,44)
    for(let i=0;i<120;i++)box('#eeffff80',x+i*43%(width-12),y+i*13%42,3+i%10,1)
    for(const dy of [7,20,36]){
      for(let i=0;i<width-2;i+=5)box(i%35?'#fff9d8':'#e52a49',x+i,y+dy,4.6,2)
    }
  }
  function machine(x,y,paint){
    oval('#08213c77',x+4,y,43,5)
    frame(paint,6,x-27,y,x-13,y-44,x+12,y-44,x+27,y)
    frame(paint,5,x-8,y-52,x-24,y-73,x-35,y-72)
    frame(paint,5,x+6,y-52,x+24,y-73,x+35,y-72)
    frame(ink,9,x-3,y-53,x+3,y-27,x+17,y-27)
    for(const s of [-1,1]){oval('#23354a',x+s*18,y-53,6,9);oval(steel,x+s*18,y-53,2)}
  }
  if(venue==='outdoor'){
    city()
    water(0,151,226)
    box('#e9dbb9',0,183,600,12)
    box('#43748b',0,111,118,39);box('#1b486a',0,108,122,5)
    for(let i=0;i<8;i++)box('#ffdc73',3+14*i,118,10,16)
    box('#e6c692',142,88,21,65);oval('#ffe3b5',152,88,11,4)
    for(let j=0;j<3;j++){
      const y=95+16*j
      frame('#009f93',10,147,y,177,y,197,y+6,194,y+10,165,y+15,124,y+16,107,y+21)
    }
    for(let x=-70;x<670;x+=12){
      path('#36576655',.7,x,136,x+38,192);path('#36576655',.7,x,136,x-38,192)
    }
    for(let x=14;x<600;x+=55)frame('#516773',2,x,134,x,192)
    frame('#5a7575',2,0,136,600,136)
    tiles(['#66798a','#354460','#1d2b45'])
    for(const [x,y] of [[40,206],[196,195],[554,213]])machine(x,y,red)
    for(const x of [394,468,513]){
      path('#0a1d3190',5,x,212,x+100,241)
      frame(red,8,x,211,x,76)
      box('#ffb061',x-4,83,8,4);box(ink,x-7,208,14,5)
    }
    frame(red,6,394,80,513,80)
    for(let y=98;y<196;y+=14)frame(red,3,468,y,513,y)
    frame(ink,4,394,94,468,94)
    frame(red,6,101,224,112,185,158,181,173,221)
    frame(ink,10,101,185,166,180)
  }else if(venue==='loft'){
    city()
    box('#e2e8de',0,171,600,35)
    box('#37536c',0,180,600,16)
    box('#e2d3b8',445,0,155,192)
    for(let x=0;x<450;x+=88){
      box('#a76d2b',x,0,10,172);box('#fdb833',x,0,7,172);box(sun,x,0,2,172)
      path('#ffffff44',0,x+10,112,x+10,63,x+58,0,x+83,0)
    }
    box('#ffbe43',0,162,450,9);box('#ffc34b',0,0,450,12)
    box('#665841',511,38,77,154);box('#3d7969',516,43,67,149)
    box('#95ca9f',516,43,3,149);box(sun,571,125,9,3)
    tiles(['#59657e','#303f59','#192840'])
    for(let i=-1;i<5;i++){
      const x=i*88
      path('#ffedc440',0,x,192,x+75,192,x+258,296,x+143,296)
    }
    for(const x of [65,445]){
      path('#13213b55',0,x-30,199,x+20,197,x+182,283,x+116,288)
      frame(ink,10,x-26,204,x-18,54,x+16,54,x+22,203)
      frame(ink,8,x-35,205,x+32,205)
      box('#233140',x-12,112,25,81)
      for(let j=0;j<14;j++)box('#657588',x-12,114+5*j,25,1)
      for(const s of [-1,1]){
        frame(steel,2,x+s*8,116,x+s*8,54);oval('#29394b',x+s*14,53,8)
        oval(steel,x+s*14,53,3)
      }
      frame(ink,6,x,60,x,35,x+52,35,x+62,44)
      frame(steel,2,x,59,x+57,41,x+57,73)
      frame(ink,5,x+33,81,x+43,74,x+71,74,x+81,81)
    }
    frame(ink,6,84,222,95,181,164,181,177,222)
    frame('#142c46',12,82,179,174,179)
  }else{
    box(stripe(0,190,'#b3c5ca','#ffedc1','#526074'),0,0,600,193)
    for(let x=-20;x<720;x+=73){
      path('#768393',0,x,0,x+15,0,275+(x-260)*.6,58,265+(x-260)*.6,58)
      path('#fff8e4',5,x,0,265+(x-260)*.6,58)
    }
    for(let x=2;x<600;x+=140){
      box('#75838b',x,20,86,7);box('#fffff2',x,24,85,5)
    }
    box('#242f46',0,105,600,87)
    for(let x=22;x<595;x+=93){
      box('#e8fafa',x,47,78,59)
      for(let j=0;j<4;j++)box('#97b9c9',x+18*j,47,2,59)
    }
    machine(378,104,'#435364');machine(458,104,'#39495b')
    for(let x=0;x<600;x+=8)box('#34465e',x,77,1.4,29)
    frame('#b47741',3,0,76,600,76)
    box('#afb2a4',0,104,600,6)
    tiles(['#725a50','#4b4352','#292f46'])
    for(let j=0;j<4;j++){
      const x=332-12*j,y=137+16*j
      box(stripe(y,y+17,'#24324c','#0c182b'),x,y,559-x,17)
      box('#bfcad4',x,y,559-x,2)
      box('#101e34',451-j*8,y,36,17);box(steel,451-j*8,y+7,36,1.5)
    }
    for(const x of [453,488,551]){
      frame(x===551?'#bb6a38':steel,3,x-29,201,x-29,170,x+3,112,x+3,138)
    }
    oval(ink,570,92,24);oval('#fff7dd',570,92,21)
    for(let i=0;i<12;i++)oval('#334864',570+17*Math.cos(i*Math.PI/6),92+17*Math.sin(i*Math.PI/6),1.3)
    path(ink,2,564,86,570,92,580,80);path(red,1,570,91,570,110)
    box('#ac7948',18,122,181,52)
    for(let i=0;i<9;i++)box('#f3bc75',19,123+i*6,180,3)
    water(0,173,227)
    path('#e7e5d6',0,0,216,227,216,235,222,0,222)
    frame(steel,3,228,217,228,113)
    for(let i=0;i<13;i++){
      const x=18*i,y=111+10*Math.sin(i*Math.PI/13)
      path(i%2?'#72f3ed':sun,0,x,y,x+16,y+1,x+8,y+22)
    }
    for(const x of [41,58])frame(steel,3,x,207,x,175,x+3,170,x+8,170,x+14,175,x+14,223)
  }
  const shade=c.createLinearGradient(0,0,600,0)
  shade.addColorStop(0,'#001c4459');shade.addColorStop(.45,'#07468813');shade.addColorStop(1,'#00103060')
  box(shade,0,0,600,296)
  c.restore()
}

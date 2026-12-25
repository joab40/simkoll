// The same painted club interior is used on the cards, in the training
// centre and as the back wall of the 3D set. Coordinates are in mural units.
export function clubWall(c,w,h,aspect=1){
  c.save()
  c.scale(w/1600,h/640)
  const blue='#163e78',red='#b22e3a',ink='#192e48'
  const box=(color,x,y,a,b)=>{c.fillStyle=color;c.fillRect(x,y,a,b)}
  const round=(color,x,y,r)=>{c.beginPath();c.arc(x,y,r,0,Math.PI*2);c.fillStyle=color;c.fill()}
  const text=(s,x,y,size,color)=>{
    c.font='900 '+size+'px Arial, sans-serif';c.fillStyle=color;c.textAlign='center';c.fillText(s,x,y)
  }
  function gradient(y,end,...colors){
    const g=c.createLinearGradient(0,y,0,end)
    colors.forEach((v,i)=>g.addColorStop(i/(colors.length-1),v))
    return g
  }
  function poly(color,...points){
    c.fillStyle=color;c.beginPath()
    for(let i=0;i<points.length;i+=2)c.lineTo(points[i],points[i+1])
    c.fill()
  }
  box(gradient(0,640,'#6d7987','#cdd5dc','#f8f2de','#ddd8cd','#c3c0bc','#7c8792'),0,0,1600,640)
  for(let i=0;i<20;i++) {
    box('#46546910',0,32*i,1600,1)
    for(let x=i%2*52;x<1600;x+=104)box('#59748a0d',x,32*i,1,32)
  }
  for(const x of [0,400,800,1200]){
    box('#263449',x,0,400,110)
    box(gradient(0,107,'#70b5ec','#ebfeff'),x+6,0,386,102)
    for(let j=0;j<10;j++)box('#4480b85c',x+6+j*38,36+(j*27)%35,35,34)
    poly('#ffffff85',x+140,0,x+245,0,x+145,102,x+40,102)
    for(let j=0;j<4;j++)box('#e4f2f4',x+j*100,0,7,105)
    box('#88a4b9',x,102,400,18);box('#f7ffff',x,107,400,7)
    box('#38495744',x+20,139,356,68)
    box('#8798a3',x+22,130,353,64)
    for(let j=0;j<44;j++)box(gradient(130,192,'#fcffff','#bbc6cd','#e5ecee'),x+24+j*8,132,7,59)
    box('#f3f5ef',x+22,132,353,4)
  }
  box(blue,0,244,1600,19);box(red,0,263,1600,19)
  box('#6e787d',0,614,1600,23);box('#273a4c',0,632,1600,8)
  for(const x of [85,1118]){
    box('#56657555',x-8,322,391,260)
    box('#892031',x,315,378,258)
    box(gradient(319,561,'#8192a3','#d2e0e4','#91a3ae','#43556a'),x+4,321,370,245)
    for(const t of [0,140,270]){
      box('#253858',x+t+13,394,6,171)
      box('#f0efdd',x+t+10,381,5,183)
      box('#35456a',x+t+9,488,12,76)
      box('#3a4b5c',x+t+8,430,89,5)
      round(blue,x+t+31,430,24);round('#8d9da2',x+t+31,430,6)
    }
    for(const t of [0,130]){
      poly('#ffffff30',x+4+t,555,x+4+t,471,x+125+t,321,x+196+t,321)
      box('#576d7f',x+121+t,321,2,245)
    }
    box('#ec5861',x,315,378,3)
  }
  // SAK wall badge, centred above the blue/red band.
  c.save();c.translate(800,263);c.scale(1/aspect,1)
  round('#53627750',0,6,88);round('#fcfcf7',0,0,87)
  c.beginPath();c.arc(0,0,58,0,Math.PI*2);c.strokeStyle=blue;c.lineWidth=3;c.stroke()
  const name='SUNDSVALLS ATLETKLUBB'
  for(let i=0;i<name.length;i++){
    c.save();c.rotate((i-(name.length-1)/2)*.149);text(name[i],0,-64,14,ink);c.restore()
  }
  round(blue,0,-36,11)
  poly(blue,-53,-2,-23,-29,0,-32,23,-29,53,-2,41,0,20,-15,14,0,-14,0,-20,-15,-41,0)
  box(blue,-68,-3,136,6)
  for(const side of [-1,1]){
    box(blue,side*54-3,-13,6,26);box(blue,side*61-2,-10,4,20)
  }
  text('S',-27,26,28,red);text('A',0,42,29,red);text('K',27,26,28,red)
  text('1 9 4 8',0,76,15,red);c.restore()
  // Door and illuminated exit sign.
  box('#667588',480,317,150,318);box('#f1ece3',482,312,144,321)
  box(gradient(320,637,'#384353','#525b64'),490,321,127,311)
  box('#bac0c7',500,463,22,6);box('#f6f7fa',538,364,31,43)
  box('#f9fffd',522,265,68,31);box('#008967',524,267,64,27)
  text('↪ ↓',556,288,23,'#fff')
  for(const x of [445,1090]){
    box(ink,x,225,26,58);round('#071324',x+13,265,9);round('#081426',x+13,238,5)
  }
  // Training board, dial clock, and a box of stacked platforms.
  box('#6d8093',886,318,202,132);box('#ebf0ec',890,322,194,124)
  for(let i=0;i<6;i++)for(let j=0;j<3;j++)
    box([blue,red,'#457068'][j]+'88',901+j*61,341+i*15,23+(j*7+i*13)%24,3)
  c.save();c.translate(1025,256);c.scale(1/aspect,1);c.translate(-1025,-256)
  round(ink,1025,256,33);round('#fafbf0',1025,256,29)
  for(let i=0;i<12;i++){
    c.save();c.translate(1025,256);c.rotate(i*Math.PI/6);box(ink,-1,-27,2,5);c.restore()
  }
  box(ink,1024,236,3,21);box(ink,1011,255,16,3);round(red,1025,256,3);c.restore()
  for(let i=0;i<7;i++){
    box('#70422f',391,501+i*19,110,20);box(gradient(500+i*19,520+i*19,'#ffcb78','#bd7e46'),392,501+i*19,109,17)
    box('#654127',432,505+i*19,30,6)
  }
  for(const x of [655,940,1385,244]){
    box('#273548',x-8,388,16,248)
    for(const [j,color] of ['#f0b622','#1351aa','#be3441'].entries()){
      const y=415+j*83
      c.save();c.translate(x,y);c.scale(1/aspect,1);c.translate(-x,-y)
      round('#16223560',x+8,y+5,42);round('#25344b',x,y,40);round(color,x,y,38)
      round('#08142c35',x,y,31);round(color,x,y,29)
      round('#283348',x,y,10);round('#b6c8cf',x,y,7);round('#14223d',x,y,4)
      text([15,20,25][j],x,y-15,11,'#ffffffdd');text('SAK',x,y+25,9,'#ffffffdd');c.restore()
    }
  }
  for(let i=0;i<7;i++){
    const x=691+i*10
    box('#424f61',x,379,6,246);box('#e0eef4',x,379,2,246)
    box('#596573',x-1,386,8,66);box('#dae9ec',x,386,3,66)
  }
  for(const x of [82,1247]){
    for(const side of [0,180]){
      box('#8b969d',x+side,224,14,410);box('#fffbef',x+side,224,10,410)
      for(let j=0;j<23;j++)round('#43546a',x+side+6,254+j*16,2)
      box(ink,x+side-2,206,16,46)
    }
    box(ink,x-5,215,203,10);box('#fcf6e8',x,240,192,9)
  }
  const shine=c.createLinearGradient(0,0,1600,0)
  shine.addColorStop(0,'#33526a66');shine.addColorStop(.28,'#94d4ff22')
  shine.addColorStop(.6,'#ffd77c08');shine.addColorStop(1,'#94563744')
  box(shine,0,0,1600,640)
  c.restore()
}

export function clubBackdrop(c,w,h){
  const edge=h*.74
  clubWall(c,w,edge)
  c.save()
  const g=c.createLinearGradient(0,edge,0,h)
  g.addColorStop(0,'#d7a162');g.addColorStop(1,'#7d604e')
  c.fillStyle=g;c.fillRect(0,edge,w,h-edge)
  c.translate(w/2,edge)
  for(let i=-1;i<=1;i++){
    c.fillStyle='#19293a'
    c.beginPath()
    for(const [x,y] of [[-.145,.02],[.145,.02],[.24,.26],[-.24,.26]])
      c.lineTo((i*(.31+y*.93)+x)*w,y*h)
    c.fill()
  }
  c.fillStyle='#544f4d';c.fillRect(-w*.1,h*.02,w*.2,h*.25)
  c.restore()
}

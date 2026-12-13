'use strict';
function vehicleMesh(kind){
  const faces=[],face=(col,...pts)=>faces.push([col,pts]);
  function block(x,y,z,w,l,h,top,side,back){
    const p=(i,j,k)=>[x+i*w,y+j*l,z+k*h];
    face(top,p(-1,-1,1),p(1,-1,1),p(1,1,1),p(-1,1,1));
    for(const i of [-1,1]){
      face(side,p(i,-1,0),p(i,-1,1),p(i,1,1),p(i,1,0));
      face(back,p(-1,i,0),p(1,i,0),p(1,i,1),p(-1,i,1));
    }
  }
  const ink='#10202b',slate='#374859',ice='#b9d9de',aqua='#69ffff',gold='#ffac3f';
  if(kind==='tank'){
    block(0,0,-6,20,28,16,'#b6b9a6','#475353','#354038');
    for(const i of [-1,1]){
      block(i*22,0,-8,7,32,17,ink,ink,ink);
      for(let j=-5;j<=5;j++)block(i*22,j*5.7,9,6.6,2.05,1.35,'#687578','#334148','#101a23');
      block(i*17,1,10,4,26,3,'#e8b354','#87622c',slate);
      block(i*16,-28,4,3,1,3,'#ffa644',ink,'#ff5c19');
      for(let j=0;j<4;j++)block(i*7,-24+j*2.1,10,5,.68,1,ink,slate,ink);
    }
    block(0,23,12,3,27,7,'#b1bfb2',slate,ink);block(0,48,12,4,5,8,ink,slate,slate);
    block(0,5,11,14,14,10,'#bbaa81','#67644b','#393f39');
    block(0,4,21,10,10,3,'#e4d6ad',slate,ink);block(-3,4,24,5,6,2,slate,ink,ink);
    block(8,11,23,3,2,3,aqua,ink,aqua);block(0,-9,15,7,.8,2,aqua,ink,aqua);
  }else{
    const sections=[[-47,3],[-35,11],[-20,16],[14,16],[31,14],[42,9],[46,2]];
    const palette=['#c6e7e9','#739faf','#396076','#1f4258','#142735','#142735','#29495e','#3b6981','#70a1b3','#d9eaee'];
    for(let i=0;i<sections.length-1;i++)for(let j=0;j<10;j++){
      const pt=(k,a)=>{const [y,r]=sections[k];return [Math.sin(a*TAU/10)*r,y,Math.cos(a*TAU/10)*r]};
      face(i===4&&j!==0&&j!==9?gold:palette[j],pt(i,j),pt(i,j+1),pt(i+1,j+1),pt(i+1,j));
    }
    for(const i of [-1,1]){
      face(slate,[i*9,15,2],[i*33,8,0],[i*31,0,0],[i*8,-3,3]);
      face(gold,[i*29,9,1],[i*34,8,0],[i*32,0,0],[i*29,1,1]);
      face(ice,[i*6,-27,1],[i*23,-42,0],[i*7,-40,2]);
      block(i*9,-29,-3,4,10,8,slate,ink,aqua);
    }
    block(0,0,13,6,11,12,slate,'#315a68',ink);block(0,4,25,5,5,2,aqua,ice,aqua);
    block(-2,-4,25,1,1,8,ice,slate,slate);block(-2,-2,32,1,3,2,gold,ink,ink);
    face(ice,[0,-25,8],[0,-42,20],[0,-44,2]);
  }
  return faces;
}
function renderCraft(x,y,k,kind,depth,bank,t,swing=0,boost=false){
  const land=kind==='tank',sub=kind==='sub';
  if(land){ctx.save();ctx.translate(x,y+9*k);ctx.scale(k,k*(1-depth*.45));ctx.fillStyle='#130c19a8';ctx.beginPath();ctx.ellipse(0,0,38,39,0,0,TAU);ctx.fill();ctx.restore();}
  if(sub){for(let i=0;i<15;i++){const d=(i*.173+t*1.24)%1;arc(ctx,x+k*(Math.sin(i*31+d*3)*11),y+k*(41-17*depth+d*48),k*(.6+d*2),'#a4efff8e',.9);}}
  ship(x,y,k*(land?1.17:sub?1.26:1),kind,bank*(land?.22:.13*(1-depth))+swing*.16,.99-depth*(land?.46:sub?.56:.67),land?0:-bank*(sub?.28:.56)+swing*(sub?.33:.69),t,0,boost);
}
function terrain(n,t,x,y,w,h){
  const wet=n<8;
  if(wet){
    ctx.save();ctx.globalCompositeOperation='lighter';
    for(let i=0;i<13;i++){
      const sx=x+w*(.18+i*.043+Math.sin(t*.28+i)*.018),dx=(sx-width*.41)*.95;
      const light=ctx.createLinearGradient(sx,0,sx+dx,height*.85);light.addColorStop(0,'#75eaff26');light.addColorStop(1,'#399fff00');
      ctx.fillStyle=light;ctx.beginPath();ctx.moveTo(sx,0);ctx.lineTo(sx+w*.014,0);ctx.lineTo(sx+dx+w*.09,height);ctx.lineTo(sx+dx,height);ctx.fill();
    }
    ctx.restore();
    for(const [u,v,z] of stars){const a=(u+Math.sin(t*.71+u*103)*.011)*width,b=(v+1-(t*(z*.08+.03))%1)%1*height;
      if(z>.82)arc(ctx,a,b,1+u*3,'#adf3ff80',.8);else{ctx.fillStyle='#bdfff780';ctx.fillRect(a,b,1.5,1.5);}}
    const ping=(t%3.6)/3.6;arc(ctx,cx,height*.62,height*ping*.74,`rgba(93,239,250,${.24*(1-ping)})`,1.6);
  }else{
    const horizon=height*.42;
    for(const [u,v,z] of stars){const depth=((v+t*(.29+.14*z))%1)**2,px=cx+(u-.5)*width*depth*2.4,py=horizon+height*depth*.68;
      line(ctx,px,py,px+(u-.5)*depth*25,py+depth*9,n===8?'#fbc3767d':'#a177e970',depth*2+.3);}
    for(let i=0;i<9;i++){const d=((i/9+t*.31)%1)**2;for(const side of [-1,1]){
      const a=cx+side*d*height*1.3,b=horizon+height*d*.64;
      line(ctx,a,b,a,b-height*d*.17,'#1f2431',d*12);line(ctx,a,b-height*d*.17,a,b-height*d*.14,n===8?'#ffc478':'#91ffff',d*8);glow(ctx,a,b-height*d*.17,d*26,n===8?'#ff9034':'#22aaff',.74);
    }}
    ctx.fillStyle='#110d2329';ctx.fillRect(0,0,width,height);
  }
}
const easeFlight=v=>{v=clamp(v,0,1);return v*v*v*(10+v*(-15+6*v))};
const sceneLayer=document.createElement('canvas');
function cameraPlate(stage,is3,p,opacity){
  if(opacity<=0)return;
  const display=ctx,prev=game,cam=[cy,cameraX,cameraY];
  if(sceneLayer.width!==canvas.width||sceneLayer.height!==canvas.height){sceneLayer.width=canvas.width;sceneLayer.height=canvas.height;}
  try{
    if(opacity<1){ctx=sceneLayer.getContext('2d');ctx.setTransform(ratio,0,0,ratio,0,0);}
    game={...prev,is3,p,wave:stage};cy=height*(is3?.435:.5);cameraX=is3?p.x*.46:0;cameraY=is3?p.y*.45-151:0;
    scenery(game.time,stage);
  }finally{ctx=display;game=prev;[cy,cameraX,cameraY]=cam;}
  if(opacity<1){ctx.save();ctx.globalAlpha=opacity;ctx.drawImage(sceneLayer,0,0,width,height);ctx.restore();}
}
function flyCamera(){
  const g=game,f=g.flight,t=clamp(f.age/f.duration,0,1),u=easeFlight(t),amp=Math.sin(Math.PI*u),depth=mix(+f.was3,+f.is3,u),cross=f.old!==f.stage;
  const pan=reducedMotion?0:amp,fade=easeFlight((t-.19)/.62),start=f.origin;
  const sx=cx+start.x*scale*(f.was3?.54*615/510:1),sy=f.was3?height*.435+(start.y*.55+151)*scale*615/510:height*.5+start.y*scale;
  const ex=cx,ey=f.is3?height*.435+151*scale*615/510:height*.5+220*scale;
  const px=mix(sx,ex,u)+pan*Math.sin(t*TAU)*width*.048,py=mix(sy,ey,u)-height*.15*pan;
  const k=scale*(mix(.75,615/510*1.12,depth)+pan*1.2);
  const from=vehicle(f.old),to=vehicle(f.stage);
  ctx.save();ctx.translate(cx,height*.5);ctx.rotate(.032*pan*Math.cos(t*Math.PI));ctx.scale(1+pan*.18,1+pan*.18);ctx.translate(-cx,-height*.5);
  if(fade<1)cameraPlate(f.old,f.was3,start,1);
  cameraPlate(f.stage,f.is3,{x:0,y:f.is3?0:220},fade);
  ctx.restore();
  if(!reducedMotion){
    for(const [v,s,z] of stars){const angle=TAU*v,r=(s+t*.94)%1*width*.8,len=z*pan*height*.105,dx=Math.cos(angle),dy=Math.sin(angle);line(ctx,cx+r*dx,height*.46+r*dy,cx+(r+len)*dx,height*.46+(r+len)*dy,`rgba(199,240,255,${pan*.45})`,z*1.6);}
  }
  const craft=kind=>renderCraft(px,py,k,kind,depth,start.bank*(1-u),g.time,pan*Math.sin(t*TAU),amp>.42);
  if(from===to)craft(from);else{
    const sweep=py+k*110*(2*easeFlight((t-.28)/.44)-1);
    ctx.save();ctx.beginPath();ctx.rect(0,sweep,width,height*2);ctx.clip();craft(from);ctx.restore();
    ctx.save();ctx.beginPath();ctx.rect(0,sweep,width,-height*2);ctx.clip();craft(to);ctx.restore();
    if(t>.28&&t<.72){const color=to==='tank'?'#ffbb53':'#6affff';glow(ctx,px,sweep,k*39,color,.8);line(ctx,px-k*58,sweep,px+k*58,sweep,color,2);}
  }
  const bars=height*.093*amp;ctx.fillStyle='#030710';ctx.fillRect(0,0,width,bars);ctx.fillRect(0,height-bars,width,bars);
  ctx.save();ctx.globalAlpha=amp;ctx.textAlign='center';ctx.font=`600 ${Math.max(13,height*.023)}px Microsoft YaHei`;ctx.fillStyle='#c5fbff';ctx.fillText(cross?`${chapter(f.stage)}   /   ${missions[f.stage].name}   ·   ${craftName(f.stage)}`:f.is3?'进入追尾视角':'进入俯视视角',cx,height-bars*.42);ctx.restore();
}
// Per-scene stereo ambience, separate from the score and action effects.
function stopWorld(){
  const w=audio.world;if(!w)return;audio.world=null;
  const now=audio.context.currentTime;w.bus.gain.cancelScheduledValues(now);w.bus.gain.setTargetAtTime(0,now,.095);
  for(const node of w.voices)node.stop(now+.54);
}
function worldAudio(){
  const ac=audio.context,g=game;if(!ac||muted||ac.state!=='running')return;
  const n=missions[g.wave].art,t=g.time,now=ac.currentTime;
  if(audio.world?.id!==n){
    stopWorld();const bus=ac.createGain();bus.gain.value=0;bus.gain.setTargetAtTime(1,now,.22);bus.connect(audio.master);
    audio.world={id:n,bus,voices:new Set(),last:{},next:0};
  }
  const w=audio.world;
  function voice(type,freq,vol,len,attack=.01,pan=0,delay=0,end=freq){
    const start=now+delay,env=ac.createGain(),pos=ac.createStereoPanner(),tone=['sine','triangle','sawtooth'].includes(type),src=tone?ac.createOscillator():ac.createBufferSource();
    let freqParam;
    if(tone){src.type=type;freqParam=src.frequency;src.connect(env);}
    else{src.buffer=audio.noise;src.loop=true;const filter=ac.createBiquadFilter();filter.type=type;filter.Q.value=type==='bandpass'?1.1:.6;freqParam=filter.frequency;src.connect(filter).connect(env);}
    freqParam.setValueAtTime(freq,start);freqParam.exponentialRampToValueAtTime(end,start+len);
    env.gain.setValueAtTime(.00001,start);env.gain.linearRampToValueAtTime(vol,start+attack);env.gain.exponentialRampToValueAtTime(.00001,start+len);
    pos.pan.value=pan;env.connect(pos).connect(w.bus);w.voices.add(src);src.onended=()=>w.voices.delete(src);
    if(tone)src.start(start);else src.start(start,Math.random()*.98);src.stop(start+len+.02);
  }
  function cycle(id,period,fn,offset=0){const index=Math.floor((t+offset)/period);if(index!==w.last[id]){w.last[id]=index;fn(index);}}
  if(g.flight&&!g.flight.whoosh){g.flight.whoosh=true;voice('bandpass',160,.4,1.95,.93,-.18,0,3500);voice('sine',96,.19,1.64,.82,.15,0,31);}
  if(n===0){cycle('hum',1.1,()=>{voice('sine',58,.11,3.85,.84,-.32,0,53);voice('bandpass',279,.13,4,.9,.37,0,185)});}
  if(n===1||n===4||n===8)cycle('wind',1.27,()=>voice('bandpass',n===4?1150:560,.25,4,.98,random(-.7,.7),0,n===4?470:1240));
  if(n===2||n===3||n===4)cycle('surf',3.1,i=>{
    const side=i%2?.45:-.45;voice('lowpass',375,.88,4.4,1.1,side,0,1540);voice('bandpass',1650,.39,3.5,.58,-side,.85,430);voice('highpass',5200,.066,2.4,.3,side,1.09,8900);
  });
  if(n===3){
    cycle('rain',.65,()=>{voice('highpass',3400,.086,2.7,.61,random(-.64,.64));voice('bandpass',1200,.146,2.8,.45,random(-.65,.65));});
    const bolt=Math.floor((t+.17)/5.7);
    if((t+.17)%5.7<.35&&w.last.bolt!==bolt){w.last.bolt=bolt;const side=noise(bolt,4)-.5;
      voice('lowpass',3950,1.12,.74,.008,side,.16,180);voice('sine',94,.41,1.9,.035,side,.19,28);
      for(let i=0;i<5;i++)voice('lowpass',random(170,450),1.22-i*.132,2.76,.12,side-i*.09,.21+i*.32,62);
    }
  }
  if(n===5){cycle('roar',1.12,()=>voice('lowpass',420,.75,3.24,.73,random(-.45,.45),0,106));cycle('fire',.14,()=>voice('bandpass',random(1600,3200),.09,.095,.004,random(-.85,.85)));}
  if(n===6||n===7){
    cycle('water',.94,()=>{voice('lowpass',310,.62,3.5,.83,random(-.62,.62),0,105);voice('sine',n===6?67:44,.12,3,.58,.2,0,49);});
    cycle('sonar',3.6,()=>{for(let i=0;i<3;i++)voice('sine',n===6?998:724,.162/(1+i*2),1.08,.018,i%2?.37:-.18,i*.31,n===6?973:709);});
    cycle('bubble',.27,()=>{const freq=random(320,1040);voice('sine',freq,.045,.135,.015,random(-.87,.87),0,freq*1.68);});
  }
  if(n===8||n===9){const motion=Math.abs(g.p.bank);cycle('engine',.38,()=>{voice('triangle',53+motion*22,.21,1.33,.17,0,0,47+motion*16);voice('lowpass',240,.45,1.48,.24,.23);});
    cycle('tracks',.139,i=>{voice('bandpass',i%2?660:1030,.28,.123,.008,i%2?.33:-.33,0,210);voice('triangle',146,.076,.074,.008,0,0,61);});
    if(n===9)cycle('city',4.2,()=>voice('triangle',315,.067,3.4,.8,.67,0,517));
  }
}

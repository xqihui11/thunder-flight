'use strict';
function weather(t,stage){
  const g=game,n=missions[stage].art,p=g.p,image=landscapes[stage],rain=n===3,sea=n>=2;
  const dx=-p.x*width*.00008,dy=-p.y*height*.000044;
  const w=Math.max(width,height*1.32)*1.09,h=height*1.09,x=(width-w)/2+dx,y=(height-h)/2+dy;
  if(!image.naturalWidth){ctx.drawImage(backdrop,0,0,width,height);return;}
  ctx.drawImage(image,x,y,w,h);
  if(n>=6){terrain(n,t,x,y,w,h);return;}
  const horizon=y+h*[0,.42,.428,.40,.43,.43][n];
  if(sea){
    for(let i=0;i<68;i++){
      const z=(i/68+t*.083)%1,v=z*z,yy=horizon+(height-horizon)*v;
      const sy=(yy-y)*image.height/h,shift=Math.sin(i*2.4+t*3)*v*9;
      ctx.drawImage(image,0,sy,image.width,2+v*6,x+shift,yy,w,1+height*.006*v);
    }
  }
  ctx.fillStyle=['','#021a3e50','#1a122447','#080f2145','#01172644','#170a1d44'][n];ctx.fillRect(0,0,width,height);
  if(n<=2){const sx=x+w*(n===1?.72:.67),sy=y+h*(n===1?.2:.351);glow(ctx,sx,sy,height*.25,'#ffb563',.43);ctx.save();ctx.translate(sx,sy);ctx.scale(1,.023);glow(ctx,0,0,width*.46,'#ffe5ac',.64);ctx.restore();}
  if(rain&&!reducedMotion){
    const time=(t+.17)%5.7;
    if(time<.33){const pulse=Math.pow(Math.cos(time*18),4)*(1-time/.33);ctx.fillStyle=`rgba(188,221,255,${pulse*.32})`;ctx.fillRect(0,0,width,height);
      const start=width*(.18+.63*noise(Math.floor((t+.17)/5.7),4));let last=start;
      for(let i=1;i<=24;i++){const next=start+width*(noise(i*2,Math.floor((t+.17)/5.7))-.5)*.056+i*1.4;line(ctx,last,(i-1)*horizon/24,next,i*horizon/24,`rgba(166,211,255,${pulse*.42})`,8);line(ctx,last,(i-1)*horizon/24,next,i*horizon/24,'#e5ffff',1.8);last=next;}
    }
  }
  for(const [u,v,z] of stars){
    if(rain){const a=(u+10-t*.18%1)%1*width,b=(v+t*(.88+z*.6))%1*height;line(ctx,a,b,a-5,b+15+z*24,'#c5eaff61',.5+z);continue;}
    if(n===5||n===4){const a=(u+.03*Math.sin(t+z*20))*width,b=(v+10+(n===4?1:-1)*(t*(.035+z*.09)%1))%1*height;line(ctx,a,b,a+1,b+z*5,n===4?'#ddffffab':'#ffb145cf',z*2);}
    if(z<.58)continue;
    const depth=((v+t*(g.is3?.49:.24))%1)**2,xx=cx+(u-.5)*width*(.15+depth*2),yy=horizon+(height-horizon)*depth;
    line(ctx,xx,yy,xx+(u-.5)*depth*49,yy+depth*12,sea?'#ffefda60':'#ffffff77',.5+depth);
  }
  if(!g.is3){const edge=(bounds().x+27)*scale;for(const side of [-1,1]){const q=cx+side*edge;ctx.fillStyle='#030c1c44';ctx.fillRect(q,0,side*width,height);line(ctx,q,0,q,height,'#deffff45');}}
}
// Ten original minor-key motifs. Use the audio clock so frame stalls don't shift the groove.
const tracks=[
 [[0,-5,-2,-7],[0,7,12,14,15,14,7,5]],[[0,3,-2,-5],[12,7,15,19,17,15,14,7]],
 [[0,-2,-5,-4],[7,10,12,7,14,12,10,5]],[[0,0,1,-2],[0,1,7,0,12,13,7,6]],
 [[0,-5,3,-2],[12,19,22,14,15,12,7,10]],[[0,1,-5,-2],[0,7,1,12,7,13,15,7]]
];
tracks.push([[0,3,5,-2],[12,19,14,10,15,14,7,12]],[[0,-2,1,-5],[0,7,10,1,12,7,3,1]],[[0,0,-5,-2],[0,3,7,10,7,5,0,3]],[[0,3,-2,1],[12,19,15,12,14,7,10,3]]);
function musicStep(){
  const ac=audio.context,g=game;if(!ac||muted||ac.state!=='running')return;
  const boss=g.bossSpawned,m=missions[g.wave],dt=15/(m.bpm+(boss?12:0)),[chords,melody]=tracks[m.art];
  if(!audio.music){
    const bus=audio.music=ac.createGain(),echo=ac.createDelay(),tail=ac.createGain();bus.gain.value=.65;bus.connect(audio.master);echo.delayTime.value=.31;tail.gain.value=.17;bus.connect(echo).connect(tail).connect(audio.master);
  }
  if(!g.nextTick||g.nextTick<ac.currentTime-.05)g.nextTick=ac.currentTime+.008;
  while(g.nextTick<ac.currentTime+.14){
    const when=g.nextTick,t=g.beat||0,bar=Math.floor(t/16),s=t%16,root=m.root+chords[bar%4];g.nextTick+=dt;g.beat=(t+1)%128;
    const hz=i=>440*2**((i-69)/12);
    function note(freq,vol,dur,type='triangle',cut=1700,attack=.009,slide=1,pan=0){
      const env=ac.createGain(),filter=ac.createBiquadFilter(),stereo=ac.createStereoPanner();stereo.pan.value=pan;
      const noise=type==='noise',osc=noise?ac.createBufferSource():ac.createOscillator();
      if(noise){osc.buffer=audio.noise;filter.type='highpass';}else{osc.type=type;osc.frequency.setValueAtTime(freq,when);osc.frequency.exponentialRampToValueAtTime(freq*slide,when+dur);}
      filter.frequency.setValueAtTime(cut,when);if(!noise)filter.frequency.exponentialRampToValueAtTime(cut*.42,when+dur);
      env.gain.setValueAtTime(.0001,when);env.gain.exponentialRampToValueAtTime(vol,when+attack);env.gain.exponentialRampToValueAtTime(.0001,when+dur);
      osc.connect(filter).connect(env).connect(stereo).connect(audio.music);osc.start(when);osc.stop(when+dur+.01);
    }
    if(s===0){for(const [i,n] of [0,7,15,26].entries())note(hz(root+n),.085,dt*21,'sawtooth',690+i*180,.29,1,(i-1.5)*.38);}
    if(s%4===0||s===10||boss&&s===15){note(158,.69,.34,'sine',2100,.004,.20);note(0,.13,.043,'noise',3400,.002);}
    if(s===4||s===12||boss&&s===14){note(195,.23,.17,'triangle',2100,.004,.57);note(0,.22,.22,'noise',1400,.003,1,.14);}
    if(s%2||boss)note(0,s%4===3?.068:.041,s===7?.16:.067,'noise',7300,.003,1,s%3?.33:-.31);
    if(s%2===0||s===7||s===15){const bass=hz(root-12+(s===7?12:0));note(bass,.36,dt*2.5,'triangle',550);note(bass*2,.109,dt*1.55,'sawtooth',boss?1160:640);}
    if(s%2===0||boss){const degree=melody[(Math.floor(s/2)+bar*2)%8];note(hz(root+12+degree),.088,dt*2.6,'triangle',3200,.013,1,s%4?.46:-.46);}
    if([0,6,10].includes(s)&&(bar%2||g.is3||boss)){
      const lead=hz(m.root+12+melody[(bar+(s===0?0:s===6?2:3))%8]);
      for(const side of [-1,1])note(lead*(1+side*.003),.061,dt*6,'sawtooth',boss?2600:1460,.046,1,side*.48);
    }
    if(t%64===0||g.flight&&s%4===0)note(0,.095,.86,'noise',4100,.02,1,-.28);
  }
}

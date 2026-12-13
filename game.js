'use strict';
const $ = id => document.getElementById(id);
const canvas = $('view');
let ctx = canvas.getContext('2d', {alpha:false});
const app = $('app');
const dialog = $('dialog');
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
const coarse = matchMedia('(pointer: coarse)').matches;
const clamp = (n, lo, hi) => Math.min(hi, Math.max(lo, n));
const mix = (a,b,t) => a + (b-a)*t;
const random = (a,b) => a + Math.random()*(b-a);
const TAU = 2*Math.PI;
const keys = new Set();
let width, height, ratio, backdrop, scale, cx, cy, cameraX, cameraY;
let selected = 'campaign', state = 'menu', game, previous = 0, uiTime = 0;
let pointer = null;
const shipColors = {player:['#bad9dd','#4b7682','#1d3e55','#8bfff0'], scout:['#eaa899','#944e56','#472a40','#ff9b76'], gunner:['#b9a6e7','#695190','#362c56','#e8a0ff'], heavy:['#e6bc96','#97664b','#493648','#ffc977'], boss:['#ddd1dc','#8c5364','#482e46','#ff816f']};
const weapons = [
  {name:'脉冲双炮', rate:.115, damage:10, color:'#91fff0', speed:1250},
  {name:'扇形散射', rate:.22, damage:8, color:'#ffe3a6', speed:1080},
  {name:'电磁轨炮', rate:.42, damage:54, color:'#a7caff', speed:1800}
];
const missions = [
  {name:'星轨突围',groups:['sss','sgs','gss','shs'],bpm:132,root:45},
  {name:'云顶追逐',groups:['sgss','hgs','gssg','shgs'],bpm:142,root:50},
  {name:'落日海峡',groups:['hsg','gssg','shhs','gsgs'],bpm:146,root:43,boss:'潮汐号'},
  {name:'雷暴锋面',groups:['ggss','shgs','ghsg','sggsh'],bpm:158,root:42},
  {name:'极光冰峡',groups:['hgsg','gsgh','hsgsh','ggshg'],bpm:150,root:47,boss:'极夜号'},
  {name:'日蚀之眼',groups:['hggs','ggshg','hsgsh','ghhsg'],bpm:164,root:41,boss:'断层旗舰'}
];
missions.forEach((m,i)=>m.art=i);
missions.splice(3,0,
 {art:6,name:'珊瑚浅湾',groups:['sgs','shgs','sgsg','ghss'],bpm:128,root:48},
 {art:7,name:'幽蓝深渊',groups:['ghs','sggs','ghsg','shhg'],bpm:138,root:38,boss:'深渊水母'});
missions.splice(6,0,
 {art:8,name:'赤岩峡谷',groups:['shs','ghgs','hsgh','gshg'],bpm:144,root:40},
 {art:9,name:'霓虹围城',groups:['gssg','hgh','ghsg','ghhg'],bpm:154,root:43,boss:'城防巨像'});
const chapter=i=>String(i+1).padStart(2,'0');
const vehicle=i=>[6,7].includes(missions[i].art)?'sub':missions[i].art>=8?'tank':'player';
const craftName=i=>({sub:'潜艇',tank:'坦克',player:'战机'})[vehicle(i)];
const landscapes=missions.map((m,i)=>{if(!i)return null;const img=new Image();img.src='scenes/'+m.art+'.jpg';return img});
const enemyTypes = {s:{type:'scout',hp:28,r:18,fire:1.65,value:100},g:{type:'gunner',hp:48,r:23,fire:1.17,value:160},h:{type:'heavy',hp:100,r:30,fire:1.85,value:260},b:{type:'boss',hp:1150,r:91,fire:.88,value:3000}};
const formationX = [-.70,-.35,0,.35,.70];
function stored(key, fallback) {try {return JSON.parse(localStorage.getItem(key)) ?? fallback;} catch {return fallback;}}
function save(key, value) {try {localStorage.setItem(key,JSON.stringify(value));} catch {}}
let records = stored('thunder-strike-record-v2', {});
if (!records || typeof records !== 'object') records = {};
let muted = stored('thunder-strike-muted-v1', false);
const audio = {context:null, master:null, noise:null, last:{}};
function initAudio() {
  if (muted) return;
  if (!audio.context) {
    const Audio = window.AudioContext || window.webkitAudioContext;
    if (!Audio) return;
    const ac = audio.context = new Audio();
    audio.master = ac.createGain(); audio.master.gain.value = .34;
    const limiter = ac.createDynamicsCompressor(); limiter.threshold.value = -16;
    audio.master.connect(limiter).connect(ac.destination);
    audio.noise = ac.createBuffer(1,ac.sampleRate,ac.sampleRate);
    const samples = audio.noise.getChannelData(0);
    for(let i=0;i<samples.length;i++) samples[i]=random(-1,1);
  }
  if (audio.context.state === 'suspended') audio.context.resume().catch(()=>{});
}
const tones = {
  shot:['triangle',310,132,.08,.095,.075], heavy:['sawtooth',138,46,.19,.24,.15], hit:['triangle',112,55,.12,.13,.065],
  blast:['sine',100,30,.37,.50,.065], damage:['sawtooth',93,39,.37,.4,.22], dash:['triangle',176,630,.24,.20,.16],
  power:['sine',340,960,.25,.32,.09], bomb:['sine',200,24,.75,.65,.2], lock:['sine',740,1050,.11,.1,.4],
  launch:['triangle',95,390,.56,.26,.3], wave:['sine',276,560,.47,.20,.3]
};
function sound(name) {
  const ac = audio.context;
  if (muted || !ac || ac.state !== 'running') return;
  const [shape, from, to, length, vol, gap] = tones[name];
  const now = ac.currentTime;
  if (now-(audio.last[name] ?? -99)<gap) return;
  audio.last[name]=now;
  const oscillator = ac.createOscillator(), gain = ac.createGain();
  oscillator.type=shape; oscillator.frequency.setValueAtTime(from,now);
  oscillator.frequency.exponentialRampToValueAtTime(to,now+length);
  gain.gain.setValueAtTime(.001,now); gain.gain.exponentialRampToValueAtTime(vol,now+.008);
  gain.gain.exponentialRampToValueAtTime(.001,now+length);
  oscillator.connect(gain).connect(audio.master); oscillator.start(now); oscillator.stop(now+length+.01);
  if (['blast','damage','heavy','bomb','dash'].includes(name)) {
    const noise = ac.createBufferSource(), filter=ac.createBiquadFilter(), envelope=ac.createGain();
    noise.buffer=audio.noise; filter.type='lowpass'; filter.frequency.setValueAtTime(name==='dash'?2700:850,now);
    filter.frequency.exponentialRampToValueAtTime(75,now+length);
    envelope.gain.setValueAtTime(vol*.68,now); envelope.gain.exponentialRampToValueAtTime(.001,now+length);
    noise.connect(filter).connect(envelope).connect(audio.master); noise.start(now); noise.stop(now+length);
  }
}
function updateSoundButton(){ $('sound').setAttribute('aria-pressed',String(!muted)); $('sound').querySelector('span').textContent=muted?'关':'开'; }
function selectMode(mode){
  selected=mode;const n=mode==='campaign'?0:Number(mode);
  $('route').textContent=mode==='campaign'?'全十关连续战役':('单关演练 · '+missions[n].name);
  $('record').textContent='最高战绩　'+(records[mode]?.score?.toLocaleString('zh-CN')??'—');
  $('launchText').textContent=mode==='campaign'?'开始战役':'开始演练';
}
function chooseStage(){
  showDialog('选择航线','<p>每关都有俯视弹幕和追尾空战，系统会在交战间隙自动切换镜头。</p>',[['全十关连续战役',()=>{selectMode('campaign');dialog.close()},true],...missions.map((m,i)=>[chapter(i)+' / '+m.name,()=>{selectMode(String(i));dialog.close()}])]);
  $('dialog-actions').classList.add('routes');
  const tiles=$('dialog-actions').children;
  for(let i=0;i<missions.length;i++){
    const url=i?'scenes/'+missions[i].art+'.jpg':backdrop.toDataURL('image/jpeg',.77);
    tiles[i+1].style.backgroundImage='linear-gradient(90deg,#020b1bc9,#02102133),url("'+url+'")';
  }
}
function setState(next){app.classList.toggle('travel',next==='playing'&&!!game?.flight); if(next!=='playing')stopWorld();state=next; app.dataset.state=next; $('hud').hidden=next==='menu'; }
function showDialog(title, content, actions) {
  $('dialog-title').textContent=title; $('dialog-body').innerHTML=content;
  const node=$('dialog-actions'); node.classList.remove('routes');node.replaceChildren();
  for (const [text, callback, primary] of actions) {
    const el=document.createElement('button'); el.textContent=text; el.className=primary?'primary':'utility';
    el.type='button'; el.onclick=callback; node.append(el);
  }
  if (!dialog.open) dialog.showModal();
}
function showHelp(){
  showDialog('操作指南',`<dl><dt>WASD / 方向键</dt><dd>控制载具 · 鼠标或触屏拖动自动射击</dd><dt>空格 / J</dt><dd>主武器射击 · 触屏自动射击</dd><dt>Q</dt><dd>切换双炮、散射、轨炮</dd><dt>Shift</dt><dd>高速闪避 · 短暂无敌</dd><dt>E / K</dt><dd>俯视释放清屏脉冲，追尾锁定后发射导弹</dd><dt>M</dt><dd>音乐与音效开关</dd><dt>Esc / P</dt><dd>暂停</dd></dl><p>击毁敌舰可累积连击。擦过 6 枚敌弹可补充 1 次特殊攻击。拾取绿色修复舱和金色弹药舱补充资源。</p><p>入水自动切换为潜艇，登陆自动切换为坦克。每关中途自动切换视角。追尾时靠近敌机航线，青色锁定环闭合后可追踪目标。</p>`,[['返回机库',()=>dialog.close(),true]]);
}
function start(mode=selected){
  if(dialog.open) dialog.close(); keys.clear(); pointer=null;stopWorld();initAudio();
  const first=mode==='campaign'?0:Number(mode),is3=!!(first%2);
  game={mode,is3,time:0,wave:first,leg:0,flight:null,waveTime:0,nextGroup:1.3,group:0,bossSpawned:false,clearTime:0,
    mods:[],graze:0,beam:null,beamAt:0,p:{x:0,y:is3?0:220,z:is3?100:0,hp:100,ammo:3,weapon:0,fire:0,dash:0,dashTime:0,dx:0,dy:-1,inv:0,bank:0,trail:0},
    enemies:[],shots:[],hostiles:[],drops:[],particles:[],rings:[],score:0,kills:0,combo:0,bestCombo:0,comboTime:0,
    lockTarget:null,lockProgress:0,shake:0,flash:0,hitStop:0,announce:'',announceTime:0,uid:0,ui:0};
  $('touch').querySelector('[data-action=bomb]').textContent=is3?'导弹':'脉冲';
  setState('playing'); announce(chapter(first)+' / '+missions[first].name); updateHud(); sound('launch'); canvas.focus({preventScroll:true});
}
function menu(){if(dialog.open)dialog.close(); keys.clear(); pointer=null; game=null; setState('menu'); selectMode(selected); $('launch').focus();}
function toggleAudio(){muted=!muted;save('thunder-strike-muted-v1',muted);updateSoundButton();if(muted)audio.context?.suspend().catch(()=>{});else{initAudio();sound('power');}}
function pause(){ if(state!=='playing')return; keys.clear(); pointer=null; setState('paused');
  showDialog('行动已暂停','<p>当前关卡已保留，可以随时继续作战。</p>',[['继续作战',resume,true],['重新开始',()=>start(game.mode)],['返回机库',menu]]);
}
function resume(){if(state!=='paused')return; dialog.close(); setState('playing'); keys.clear(); initAudio();}
function finish(won){
  const g=game, old=records[g.mode]||{};
  const best=g.score>(old.score||0); records[g.mode]={score:Math.max(old.score||0,g.score),cleared:!!old.cleared||won}; save('thunder-strike-record-v2',records);
  setState('result'); keys.clear(); pointer=null; updateHud();
  showDialog(won?'行动完成':'载具失联',`<p>${won?(g.mode==='campaign'?'断层核心已摧毁，封锁解除。':'单关演练完成。'):'载具已失去战斗能力。'}${best?' 刷新最高战绩。':''}</p><dl><dt>最终积分</dt><dd>${g.score.toLocaleString('zh-CN')}</dd><dt>击毁目标</dt><dd>${g.kills}</dd><dt>最高连击</dt><dd>${g.bestCombo}</dd><dt>抵达关卡</dt><dd>${g.wave+1} / ${missions.length}</dd></dl>`,[['再次出击',()=>start(g.mode),true],['返回机库',menu]]);
}
function announce(text){game.announce=text; game.announceTime=2;}
function updateHud(){
  const g=game,p=g.p,target=g.enemies.find(e=>e.type==='boss');
  $('hud-mode').textContent=craftName(g.wave)+(g.is3?' / 3D 追尾':' / 2D 俯视');
  $('score').textContent=String(g.score).padStart(6,'0');
  $('wave').textContent=`${chapter(g.wave)} / ${missions[g.wave].name}`;
  $('objective').textContent=target?'摧毁'+missions[g.wave].boss:(g.is3?'锁定追击':'突破弹幕');
  $('hull').style.width=`${p.hp}%`; $('hull').style.background=p.hp<=30?'#ff8070':'#8cfff1'; $('hull-text').textContent=`${Math.ceil(p.hp)}%`;
  $('dash').style.width=`${(1-p.dash/(g.mods.includes(1)?1.32:2.3))*100}%`; $('dash-text').textContent=p.dash>0?`${p.dash.toFixed(1)} s`:'就绪';
  $('weapon').textContent=`${weapons[p.weapon].name} · Q`;
  $('bombs').textContent=`${g.is3?'导弹':'脉冲'} × ${p.ammo} · E`;
  $('announcement').textContent=g.announceTime>0?g.announce:'';
  $('announcement').style.opacity=clamp(g.announceTime*2,0,1);
  $('boss').hidden=!target;
  if(target){$('boss-name').textContent=missions[g.wave].boss+(target.phase===2?' / 核心暴走':' / 护卫阵列');$('boss-fill').style.width=`${target.hp/target.max*100}%`;}
  $('combo').hidden=g.combo<2; $('combo').textContent=`×${g.combo} 连击`;
  $('lock').hidden=g.lockProgress<.99;
  $('charge').textContent='擦弹 '+ '◆'.repeat(g.graze)+'◇'.repeat(6-g.graze);
  $('tips').hidden=g.time>8||coarse;
}
$('stages').onclick=chooseStage;
$('launch').onclick=()=>start(); $('help').onclick=showHelp; $('pause').onclick=pause;
$('sound').onclick=toggleAudio;
dialog.addEventListener('cancel',event=>{event.preventDefault(); if(state==='paused')resume(); else if(state==='menu')dialog.close(); else if(state==='result')menu();});
const controlCodes = new Set(['KeyW','KeyA','KeyS','KeyD','ArrowUp','ArrowLeft','ArrowDown','ArrowRight','Space','KeyJ','KeyQ','KeyE','KeyK','ShiftLeft','ShiftRight','Escape','KeyP']);
window.addEventListener('keydown',e=>{
  if(e.ctrlKey||e.metaKey||e.altKey)return;
  if(e.code==='KeyM'&&!e.repeat){toggleAudio();return;}
  if(state==='menu'&&!dialog.open&&!e.repeat){
    if(e.code==='Enter'&&(!['BUTTON','A'].includes(document.activeElement?.tagName)||document.activeElement===$('launch'))){e.preventDefault();start();return;}
  }
  if(state!=='playing')return;
  if(controlCodes.has(e.code)) e.preventDefault();
  if(!e.repeat&&(e.code==='Escape'||e.code==='KeyP')){pause();return;}
  keys.add(e.code);
  if(!e.repeat){if(e.code==='KeyQ') action('weapon'); if(e.code==='ShiftLeft'||e.code==='ShiftRight') action('dash'); if(e.code==='KeyE'||e.code==='KeyK') action('bomb');}
});
window.addEventListener('keyup',e=>keys.delete(e.code));
window.addEventListener('blur',()=>{keys.clear();pointer=null;if(state==='playing')pause();});
document.addEventListener('visibilitychange',()=>{if(document.hidden&&state==='playing')pause();});
canvas.addEventListener('pointerdown',e=>{
  if(state!=='playing'||(!e.isPrimary)||e.button!==0)return;
  initAudio(); canvas.setPointerCapture(e.pointerId);
  const offset=e.pointerType==='touch'?42:0;
  pointer={id:e.pointerId,x:e.clientX,y:e.clientY-offset,offset};
});
canvas.addEventListener('pointermove',e=>{if(pointer?.id===e.pointerId){pointer.x=e.clientX;pointer.y=e.clientY-pointer.offset;}});
for(const event of ['pointerup','pointercancel','lostpointercapture'])canvas.addEventListener(event,e=>{if(pointer?.id===e.pointerId)pointer=null;});
for(const el of document.querySelectorAll('[data-action]')) el.onclick=()=>{initAudio();action(el.dataset.action);};
selectMode(selected); updateSoundButton();

function moveVector(){return [(keys.has('KeyD')||keys.has('ArrowRight')?1:0)-(keys.has('KeyA')||keys.has('ArrowLeft')?1:0),(keys.has('KeyS')||keys.has('ArrowDown')?1:0)-(keys.has('KeyW')||keys.has('ArrowUp')?1:0)];}
function action(kind){
  if(state!=='playing'||game.death||game.flight)return;
  const g=game,p=g.p;
  if(kind==='weapon'){p.weapon=(p.weapon+1)%weapons.length;p.fire=Math.min(p.fire,.08);sound('power');}
  if(kind==='dash'&&p.dash<=0){
    let [dx,dy]=moveVector();
    if(!dx&&!dy&&pointer){const target=pointerWorld();dx=target.x-p.x;dy=target.y-p.y;}
    if(Math.hypot(dx,dy)<1){dy=-1;dx=0;}
    const length=Math.hypot(dx,dy); p.dx=dx/length;p.dy=dy/length;p.dash=g.mods.includes(1)?1.32:2.3;p.dashTime=.23;p.inv=Math.max(p.inv,.38);sound('dash');
    ring(p.x,p.y,p.z,17,105,.35,'#a5ffff');
  }
  if(kind==='bomb'&&p.ammo>0){
    p.ammo--; sound('bomb'); g.shake=12; g.flash=.28; ring(p.x,p.y,p.z,16,g.is3?310:850,.65,'#8effeb');
    if(g.is3){
      g.hostiles=g.hostiles.filter(b=>Math.hypot(b.x-p.x,b.y-p.y)<270&&Math.abs(b.z-p.z)<420?false:true);
      const target=g.lockProgress>=.99?g.lockTarget:null;
      for(const side of [-1,1])g.shots.push({x:p.x+side*20,y:p.y,z:p.z+20,vx:side*120,vy:0,vz:920,r:18,damage:88,color:'#ffe29a',life:2.2,missile:true,target});
    }else{g.hostiles.length=0;for(const enemy of g.enemies)damageEnemy(enemy,92);}
  }
}
function bounds(){
  if(game.is3) return {x:Math.min(295, width/scale*.32),y:205};
  return {x:Math.min(445,width/scale*.46),y:328};
}
function pointerWorld(){
  if(!pointer)return game.p;
  if(!game.is3)return{x:(pointer.x-cx)/scale,y:(pointer.y-cy)/scale};
  const k=project(0,0,game.p.z).k;
  return{x:(pointer.x-cx)/k+cameraX,y:(pointer.y-cy)/k+cameraY};
}
function playerFire(){
  const g=game,p=g.p,w=weapons[p.weapon];
  const spread=p.weapon===0?[[-13,0],[13,0]]:p.weapon===1?[[-16,-.28],[-8,-.14],[0,0],[8,.14],[16,.28]]:[[0,0]];
  for(const [offset,angle] of spread){
    let vx=Math.sin(angle)*w.speed,vy=g.is3?0:-Math.cos(angle)*w.speed,vz=g.is3?Math.cos(angle)*w.speed:0;
    const target=g.is3&&g.lockProgress>=.99?g.lockTarget:null;
    if(target){const dz=Math.max(100,target.z-p.z-24);vx+=clamp((target.x-p.x-offset)/dz,-.6,.6)*w.speed;vy=clamp((target.y-p.y)/dz,-.6,.6)*w.speed;}
    g.shots.push({x:p.x+offset,y:p.y+(g.is3?0:-23),z:p.z+(g.is3?24:0),vx,vy,vz,r:p.weapon===2?9:5,damage:w.damage*(g.mods.includes(0)?1.35:1),color:w.color,life:g.is3?1.8:.9,assist:target,pierce:p.weapon===2?2:0});
  }
  p.fire=w.rate*(g.mods.includes(3)?.73:1); sound(p.weapon===2?'heavy':'shot');
}
function spawnEnemy(code, index, count){
  const g=game, config=enemyTypes[code], boss=code==='b', bound=bounds();
  const slot=count===1?0:count===5?formationX[index]:(index/(count-1)-.5)*1.38;
  const h=boss?[0,0,610,0,720,0,0,820,970,1450][g.wave]:Math.round(config.hp*(1+g.wave*.068)*(g.is3?.85:1));
  const x=slot*bound.x;
  const y=g.is3?(boss?0:((index+g.group)%3-1)*78):-425-index*25;
  g.enemies.push({id:++g.uid,...config,hp:h,max:h,x,y,z:g.is3?1450+index*85:0,homeX:x,homeY:y,
    age:0,seed:x*.005+g.group*.9,fire:config.fire+index*.34,flash:0,phase:1,lastHit:-99});
}
function spawnWaves(dt){
  const g=game,m=missions[g.wave],limit=g.leg?m.groups.length:2;g.waveTime+=dt;
  if(g.group<limit&&g.waveTime>=g.nextGroup){
    const group=m.groups[g.group++];[...group].forEach((code,i)=>spawnEnemy(code,i,group.length));g.nextGroup=g.waveTime+(g.is3?3.85:3.35);
  }
  if(g.group<limit||g.enemies.length){g.clearTime=0;return;}
  g.clearTime+=dt;
  if(g.clearTime<1.05)return;
  if(!g.leg){g.leg=1;flyTo(g.wave,!g.is3);return;}
  if(m.boss&&!g.bossSpawned){g.bossSpawned=true;spawnEnemy('b',0,1);g.clearTime=0;announce('警告 / '+m.boss);sound('wave');return;}
  if(g.mode!=='campaign'||g.wave===missions.length-1){finish(true);return;}
  g.p.hp=Math.min(100,g.p.hp+32);g.p.ammo=Math.min(6,g.p.ammo+2);
  if([1,4,7,8].includes(g.wave))refit();else flyTo(g.wave+1,!!((g.wave+1)%2));
}
function flyTo(stage,is3){
  app.classList.add('travel');const g=game;$('announcement').textContent='';g.flight={stage,is3,age:0,was3:g.is3,old:g.wave,duration:reducedMotion?.85:stage===g.wave?2.15:2.65,origin:{...g.p}};g.clearTime=g.waveTime=0;g.nextGroup=.55;
  g.hostiles=[];g.shots=[];g.particles=[];g.rings=[];g.drops=[];g.lockTarget=null;g.lockProgress=0;g.beam=null;g.announceTime=0;
  pointer=null;sound('dash');
}
function transit(dt){
  const g=game,f=g.flight,p=g.p;f.age+=dt;
  if(f.age>=f.duration*.5&&!f.changed){
    f.changed=true;g.is3=f.is3;p.x=0;p.y=f.is3?0:220;p.z=f.is3?100:0;p.bank=0;p.fire=0;p.dash=p.dashTime=0;p.inv=.8;
    if(g.wave!==f.stage){g.wave=f.stage;g.group=g.leg=0;g.bossSpawned=false;g.beamAt=0;g.beat=0;g.combo=0;}
    $('touch').querySelector('[data-action=bomb]').textContent=g.is3?'导弹':'脉冲';sound('launch');
  }
  if(f.age>=f.duration){app.classList.remove('travel');g.flight=null;announce(f.old===g.wave?(g.is3?'3D / 追尾视角':'2D / 纵向弹幕'):chapter(g.wave)+' / '+missions[g.wave].name);}
}
function enemyFire(e){
  const g=game,p=g.p;
  const color=e.type==='gunner'?'#ed92ff':e.type==='boss'?'#ff846e':'#ffb16e';
  if(g.is3){
    const dz=p.z-e.z;
    if(dz>-180||dz< -1200)return;
    const speed=e.phase===2?650:495;
    const time=-dz/speed;
    const count=e.type==='boss'?(e.phase===2?7:5):e.type==='gunner'?3:1;
    for(let i=0;i<count;i++){
      const spread=i-(count-1)/2;
      g.hostiles.push({x:e.x,y:e.y,z:e.z-15,vx:(p.x-e.x+spread*52)/time,vy:(p.y-e.y+(e.type==='boss'?Math.sin(g.time*4+i)*60:0))/time,vz:-speed,r:e.type==='heavy'?14:10,color,life:4,damage:e.type==='boss'?16:12});
    }
  }else{
    if(e.y< -310||e.y>280)return;
    const aim=Math.atan2(p.y-e.y,p.x-e.x), pattern=e.type==='boss';
    const count=pattern?(e.phase===2?13:9):e.type==='gunner'?5:e.type==='heavy'?3:1;
    const speed=(pattern?270:220)+g.wave*8;
    for(let i=0;i<count;i++){
      const offset=i-(count-1)/2;
      const angle=pattern&&e.phase===2?g.time*1.65+i*TAU/count:aim+offset*(pattern?.21:.19);
      g.hostiles.push({x:e.x,y:e.y+(pattern?26:9),z:0,vx:Math.cos(angle)*speed,vy:Math.sin(angle)*speed,vz:0,r:pattern?7:5.5,color,life:4,damage:pattern?15:12});
    }
  }
}
function updateEnemies(dt){
  const g=game;
  for(const e of g.enemies){
    if(e.dead)continue;
    e.age+=dt;e.flash=Math.max(0,e.flash-dt);e.fire-=dt;
    const boss=e.type==='boss', heavy=e.type==='heavy', gunner=e.type==='gunner';
    if(boss&&e.hp<e.max*.49&&e.phase===1){e.phase=2;g.flash=.2;g.shake=10;announce('旗舰核心 / 暴走');sound('wave');}
    if(boss&&e.age>3)updateBeam(e,dt);
    const sway=Math.sin(e.age*(boss?.8:gunner?2.05:1.7)+e.seed);
    e.x=clamp(e.homeX+sway*(boss?166:gunner?73:41),-bounds().x,bounds().x);
    if(g.is3){
      e.z=boss?Math.max(650,e.z-dt*250):e.z-dt*(heavy?175:gunner?207:242);
      e.y=e.homeY+Math.sin(e.age*1.62+e.seed)*(boss?90:34);
      if(e.z< -85)e.dead=true;
      if(!boss&&Math.abs(e.z-g.p.z)<37&&distance(e,g.p)<e.r+19){damagePlayer(22);damageEnemy(e,45);}
    }else{
      const stop=boss?-248:-168+Math.sin(e.seed)*42;
      if(boss)e.y=Math.min(stop,e.y+dt*132);
      else if(gunner&&e.age<3.3)e.y=Math.min(stop,e.y+dt*147);
      else e.y+=dt*(heavy?116:gunner?154:179);
      if(e.y>464)e.dead=true;
      if(!boss&&distance(e,g.p)<e.r+16){damagePlayer(21);damageEnemy(e,44);}
    }
    if(e.fire<=0&&!e.dead){enemyFire(e);e.fire=e.phase===2?.56:e.type==='boss'&&g.is3?1.12:enemyTypes[boss?'b':heavy?'h':gunner?'g':'s'].fire;}
  }
}
function updateLock(dt){
  const g=game,p=g.p;
  if(!g.is3)return;
  let target=null,best=Infinity;
  for(const e of g.enemies){
    if(e.dead||e.z-p.z<110||e.z-p.z>1700)continue;
    const lateral=distance(e,p);
    if(lateral<e.r+62+(e.z-p.z)*.035&&lateral+(e.z-p.z)*.03<best){target=e;best=lateral+(e.z-p.z)*.03;}
  }
  if(target!==g.lockTarget){g.lockTarget=target;g.lockProgress=0;}
  if(target){const before=g.lockProgress;g.lockProgress=Math.min(1,before+dt*2.35);if(before<1&&g.lockProgress===1)sound('lock');}
}
function distance(a,b){return Math.hypot(a.x-b.x,a.y-b.y);}
function advance(unit,dt){unit.x+=unit.vx*dt;unit.y+=unit.vy*dt;unit.z+=unit.vz*dt;unit.life-=dt;}
function shotHits(b,e,dt){
  const dx=b.vx*dt,dy=b.vy*dt,dz=b.vz*dt;
  const length=dx*dx+dy*dy+dz*dz;
  const t=length?clamp(((b.x-e.x)*dx+(b.y-e.y)*dy+(b.z-e.z)*dz)/length,0,1):0;
  return Math.hypot(b.x-e.x-t*dx,b.y-e.y-t*dy,b.z-e.z-t*dz)<b.r+e.r;
}
function updateShots(dt){
  const g=game,p=g.p;
  for(const b of g.shots){
    if(b.assist&&!b.assist.dead&&b.assist.z>b.z+20){
      const target=b.assist,flight=(target.z-b.z)/b.vz;
      b.vx=mix(b.vx,clamp((target.x-b.x)/flight,-600,600),dt*5);
      b.vy=mix(b.vy,clamp((target.y-b.y)/flight,-600,600),dt*5);
    }
    if(b.missile){
      const e=b.target;
      if(e&&!e.dead&&e.z>b.z-40){const t=Math.max(.09,(e.z-b.z)/b.vz); b.vx=mix(b.vx,clamp((e.x-b.x)/t,-530,530),dt*8);b.vy=mix(b.vy,clamp((e.y-b.y)/t,-530,530),dt*8);}
      else b.vx*=Math.max(0,1-dt*4);
      if(Math.random()<.75)particle(b.x,b.y,b.z,random(-24,24),random(-23,23),-60,.24,'#ffc995',random(2,5));
    }
    advance(b,dt);
    for(const e of g.enemies){
      if(e.dead||b.hit?.has(e.id)||!shotHits(b,e,dt))continue;
      damageEnemy(e,b.damage);burst(b.x,b.y,b.z,b.color,b.missile?14:4,b.missile?195:82);
      if(b.missile){ring(b.x,b.y,b.z,3,105,.4,'#ffd8a3');g.shake=Math.max(g.shake,8);sound('blast');}
      if(!b.pierce){b.life=0;break;}
      (b.hit??=new Set()).add(e.id);b.pierce--;
    }
  }
  for(const b of g.hostiles){
    advance(b,dt);
    if(!b.grazed&&p.inv<=0&&Math.abs(b.z-p.z)<34&&distance(b,p)>b.r+14&&distance(b,p)<b.r+34){
      b.grazed=true;g.graze++;g.score+=20;burst(p.x,p.y,p.z,'#a2fff5',3,70);
      if(g.graze>=6){g.graze=0;p.ammo=Math.min(6,p.ammo+1);sound('power');ring(p.x,p.y,p.z,15,85,.44,'#ffe79b');}
    }
    if(Math.abs(b.z-p.z)<34&&distance(b,p)<b.r+13){b.life=0;damagePlayer(b.damage);}
  }
  g.shots=g.shots.filter(b=>b.life>0);g.hostiles=g.hostiles.filter(b=>b.life>0&&(!g.is3||b.z> -115));
}
function damageEnemy(e,amount){
  if(e.dead)return;
  const g=game;e.hp=Math.max(0,e.hp-amount);e.flash=.095;sound('hit');
  if(e.hp>0){if(amount>=50){g.shake=Math.max(g.shake,2.5);g.hitStop=Math.max(g.hitStop,.013);}return;}
  e.dead=true;g.kills++;if(g.mods.includes(4)&&g.kills%3===0)g.p.hp=Math.min(100,g.p.hp+6);g.combo++;g.bestCombo=Math.max(g.bestCombo,g.combo);g.comboTime=4.4;
  const boss=e.type==='boss';
  g.score+=Math.floor(e.value*(1+Math.min(g.combo-1,15)*.07));
  burst(e.x,e.y,e.z,'#ffd3a0',boss?100:21,boss?425:240);
  burst(e.x,e.y,e.z,shipColors[e.type][3],boss?64:9,boss?270:133);
  ring(e.x,e.y,e.z,e.r*.3,e.r*(boss?4:2.8),boss?.92:.39,'#ffb485');
  g.shake=Math.max(g.shake,boss?21:5);g.hitStop=Math.max(g.hitStop,boss?.12:.028); g.flash=Math.max(g.flash,boss?.41:.055);sound('blast');
  if(boss){g.hostiles.length=0;g.beam=null;return;}
  if(g.kills%5===0||e.type==='heavy'&&Math.random()<.43){
    const kind=g.p.hp<62||g.kills%10===0?'repair':'ammo';
    g.drops.push({x:e.x,y:e.y,z:e.z,kind,life:6,age:0});
  }
}
function damagePlayer(damage){
  const g=game,p=g.p;
  if(p.inv>0||p.hp<=0)return;
  p.hp=Math.max(0,p.hp-Math.ceil(damage*(g.mods.includes(2)?.68:1)));p.inv=1.05;g.combo=0;g.comboTime=0;g.shake=15;g.flash=.27;g.hitStop=.058;
  burst(p.x,p.y,p.z,'#ff947c',p.hp===0?60:19,230);ring(p.x,p.y,p.z,9,85,.36,'#ff957e');sound('damage');
  if(p.hp===0)g.death=.85;
}
function updateDrops(dt){
  const g=game,p=g.p;
  for(const d of g.drops){
    d.life-=dt;d.age+=dt;
    if(g.is3)d.z-=dt*285;else d.y+=dt*103;
    const near=Math.abs(d.z-p.z)<180&&distance(d,p)<135;
    if(near){d.x=mix(d.x,p.x,dt*4.2);d.y=mix(d.y,p.y,dt*5.5);if(g.is3)d.z=mix(d.z,p.z,dt*3);}
    if(p.hp>0&&Math.abs(d.z-p.z)<35&&distance(d,p)<36){
      if(d.kind==='repair')p.hp=Math.min(100,p.hp+26);else p.ammo=Math.min(6,p.ammo+1);
      d.life=0;g.score+=50;sound('power');ring(p.x,p.y,p.z,7,58,.33,d.kind==='repair'?'#82ffb5':'#ffdf91');
    }
  }
  g.drops=g.drops.filter(d=>d.life>0&&d.z> -150&&d.y<450);
}
function particle(x,y,z,vx,vy,vz,life,color,size){
  if(game.particles.length>=1000)return;
  game.particles.push({x,y,z,vx,vy,vz,life,max:life,color,size});
}
function burst(x,y,z,color,count,speed){
  for(let i=0;i<count;i++){
    const angle=random(0,TAU), v=random(speed*.14,speed);
    particle(x,y,z,Math.cos(angle)*v,Math.sin(angle)*v,game.is3?random(-speed,speed):0,random(.16,.68),color,random(1,5.8));
  }
}
function ring(x,y,z,from,to,life,color){game.rings.push({x,y,z,from,to,life,max:life,color});}
function updateEffects(dt){
  const g=game;
  for(const q of g.particles){advance(q,dt);q.vx*=1-dt*2;q.vy*=1-dt*2;}
  for(const r of g.rings)r.life-=dt;
  g.particles=g.particles.filter(q=>q.life>0);g.rings=g.rings.filter(r=>r.life>0);
  g.shake=Math.max(0,g.shake-dt*36);g.flash=Math.max(0,g.flash-dt*1.1);
}
function update(dt){
  const g=game,p=g.p;
  updateEffects(dt);
  if(g.hitStop>0){g.hitStop-=dt;return;}
  g.time+=dt;musicStep();if(g.flight){transit(dt);return;}g.announceTime-=dt;g.comboTime-=dt;
  if(g.comboTime<0)g.combo=0;
  if(g.death){g.death-=dt;if(g.death<=0)finish(false);return;}
  p.inv-=dt;p.dash=Math.max(0,p.dash-dt);p.dashTime-=dt;p.fire-=dt;
  let [dx,dy]=moveVector();
  if(pointer){const target=pointerWorld();dx=clamp((target.x-p.x)*.039,-1,1);dy=clamp((target.y-p.y)*.039,-1,1);}
  const length=Math.max(1,Math.hypot(dx,dy));
  const kind=vehicle(g.wave),speed=p.dashTime>0?1250:(g.is3?435:475)*(kind==='tank'?.83:kind==='sub'?.92:1);
  const bound=bounds();
  p.x=clamp(p.x+(p.dashTime>0?p.dx:dx/length)*speed*dt,-bound.x,bound.x);
  p.y=clamp(p.y+(p.dashTime>0?p.dy:dy/length)*speed*dt,g.is3?-bound.y:-313,bound.y);
  p.bank=mix(p.bank,dx,Math.min(1,dt*9));
  p.trail-=dt;
  if(p.trail<=0){
    p.trail=.026;
    for(const side of [-1,1])particle(p.x+side*13,p.y+(g.is3?11:27),p.z-12,random(-26,26),g.is3?random(-20,20):random(80,170),g.is3?random(-620,-300):0,p.dashTime>0?.37:.18,kind==='tank'?'#de9f68':kind==='sub'?'#a6efff':side===1?'#75fff2':'#739bff',p.dashTime>0?5:2);
  }
  updateLock(dt);
  if(p.fire<=0&&(pointer||coarse||keys.has('Space')||keys.has('KeyJ')))playerFire();
  updateEnemies(dt);updateShots(dt);updateDrops(dt);
  g.enemies=g.enemies.filter(e=>!e.dead);
  if(p.hp>0)spawnWaves(dt);
}
// Procedural scenery is generated once per viewport, without remote assets.
const render=document.createElement('canvas');
const sky=render.getContext('2d');
let seed=92469;
function rng(){seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296;}
const field=Float32Array.from({length:65536},rng);
function noise(x,y){
  const a=Math.floor(x),b=Math.floor(y),u=x-a,v=y-b,f=u*u*(3-2*u),s=v*v*(3-2*v);
  const i=(b&255)*256,j=((b+1)&255)*256,k=a&255,l=(a+1)&255;
  return mix(mix(field[i+k],field[i+l],f),mix(field[j+k],field[j+l],f),s);
}
function cloud(x,y){let f=0,w=.5;for(let i=0;i<7;i++){f+=noise(x,y)*w;const a=x;x=1.7*x-1.21*y+23;y=1.21*a+1.7*y+39;w*=.55;}return f;}
function glow(c,x,y,r,color,amount=1){
  if(r<=0)return;const grad=c.createRadialGradient(x,y,0,x,y,r);grad.addColorStop(0,color);grad.addColorStop(.32,color+'66');grad.addColorStop(1,color+'00');
  c.save();c.globalAlpha*=amount;c.globalCompositeOperation='lighter';c.fillStyle=grad;c.fillRect(x-r,y-r,r*2,r*2);c.restore();
}
function line(c,x,y,X,Y,color,w=1){c.beginPath();c.moveTo(x,y);c.lineTo(X,Y);c.strokeStyle=color;c.lineWidth=w;c.stroke();}
function arc(c,x,y,r,color,w=1,a=0,b=TAU){c.beginPath();c.arc(x,y,r,a,b);c.lineWidth=w;c.strokeStyle=color;c.stroke();}
function makeSky(){
  seed=1819;
  const w=render.width=Math.min(1550,Math.round(width*ratio),Math.round(1650*width/height)),h=render.height=Math.round(w*height/width);
  const pixels=sky.createImageData(w,h),data=pixels.data;
  const px=w*.92,py=h*1.27,R=h*.97;
  for(let j=0,i=0;j<h;j++)for(let k=0;k<w;k++,i+=4){
    const u=(k-w*.63)/h,v=j/h,dx=(k-px)/R,dy=(j-py)/R,d=Math.sqrt(dx*dx+dy*dy);
    let r,g,b;
    if(d<1){
      const z=Math.sqrt(1-d*d),lat=dy+.39*dx+.23*z;
      const n=cloud(dx*6+z*3,lat*24+noise(dx*10,dy*10)*1.8);
      const ridge=Math.pow(d,66),s=Math.max(0,-dx*.52-dy*.63-z*1.14);
      const land=clamp((n-.52)*6,0,1),lit=s*(.28+land*.74);
      r=3+lit*110+ridge*91;g=9+lit*155+ridge*166;b=19+lit*196+ridge*210;
    }else{
      const t=cloud(u*4+21,v*4+13),s=cloud(u*9+t*3,v*8+t*1.3);
      const lane=Math.exp(-Math.abs(v-.38+u*.46+(t-.5)*.67)*5),f=lane*(.2+s*s*3)*.66;
      const warm=clamp(.53+u*1.4-v*.74,0,1),rim=Math.exp((1-d)*42);
      r=2+12*t+f*(14+warm*187)+rim*59;g=6+16*t+f*(74+warm*27)+rim*118;b=15+24*t+f*(119-warm*53)+rim*155;
    }
    const grain=(rng()-.5)*6;data[i]=r+grain;data[i+1]=g+grain;data[i+2]=b+grain;data[i+3]=255;
  }
  sky.putImageData(pixels,0,0);
  for(let i=0;i<w*h/460;i++){
    const x=rng()*w,y=rng()*h;if(Math.hypot(x-px,y-py)<R)continue;
    const radius=Math.pow(rng(),8)*1.45+.3;
    sky.fillStyle=`rgba(210,234,255,${.23+rng()*.72})`;sky.fillRect(x,y,radius,radius);
    if(radius>1.64)glow(sky,x,y,6,'#96dfff',.48);
  }
  const x=px-R*.36,y=py-R*Math.sqrt(1-.36*.36);
  glow(sky,x,y,h*.29,'#ff9a54',.58);glow(sky,x,y,h*.117,'#ffe2ad',.96);glow(sky,x,y,h*.042,'#fff6ef',1);
  sky.save();sky.translate(x,y);sky.scale(1,.012);glow(sky,0,0,h*.66,'#ffe3c2',.9);sky.restore();
  backdrop=render;
}
function resize(){width=innerWidth;height=innerHeight;ratio=Math.min(devicePixelRatio||1,1.65,Math.sqrt(3800000/(width*height)));canvas.width=Math.round(width*ratio);canvas.height=Math.round(height*ratio);ctx.setTransform(ratio,0,0,ratio,0,0);scale=height/810;cx=width*.5;cy=height*.5;cameraX=cameraY=0;makeSky();}
function project(x,y,z){
  if(!game?.is3)return{x:cx+x*scale,y:cy+y*scale,k:scale};
  const k=scale*615/Math.max(90,410+z);
  return{x:cx+(x-cameraX)*k,y:cy+(y-cameraY)*k,k};
}
const stars=Array.from({length:250},()=>[rng(),rng(),rng()]);
function scenery(t,stage=game?.wave){
  const menuView=state==='menu';
  if(!menuView&&stage>0){weather(t,stage);return;}
  ctx.drawImage(backdrop,0,0,width,height);
  if(!menuView){ctx.fillStyle='#01091b77';ctx.fillRect(0,0,width,height);}
  if(game?.is3){
    for(let i=0;i<11;i++){
      const z=(i*260+2860-t*360%2860)%2860-300;
      const a=project(-720,355,z),b=project(720,355,z),c=project(720,-355,z),d=project(-720,-355,z);
      ctx.save();ctx.globalAlpha=clamp((2500-z)/2300,0,1)*.55;
      for(const [u,v] of [[a,b],[b,c],[c,d],[d,a]]){
        const x=mix(u.x,v.x,.145),y=mix(u.y,v.y,.145);
        line(ctx,u.x,u.y,v.x,v.y,'#56748d',Math.max(2,13*a.k));line(ctx,u.x,u.y,v.x,v.y,'#152539',Math.max(1,10*a.k));line(ctx,u.x,u.y,x,y,'#69ebff',2.7*a.k);
      }ctx.restore();
    }
  }
  for(const [u,v,size] of stars){
    let x,y,X,Y;
    if(game?.is3){
      const depth=(size*2700+2700-(t*520)%2700)%2700-290;
      const a=project((u-.5)*2900,(v-.5)*2100,depth),b=project((u-.5)*2900,(v-.5)*2100,depth+30);
      x=a.x;y=a.y;X=b.x;Y=b.y;
    }else{x=u*width;y=(v*height+t*(menuView?4:86)*(1+size*2))%height;X=x+(menuView?1:0);Y=y+(menuView?1:1+size*6);}
    line(ctx,x,y,X,Y,`rgba(204,233,255,${.18+size*.55})`,.48+size*.98);
  }
  if(!menuView&&!game.is3){
    const edge=bounds().x*scale+27*scale;
    for(const side of [-1,1]){
      const x=cx+edge*side;ctx.fillStyle='#01061173';ctx.fillRect(x,0,side*width,height);line(ctx,x,0,x,height,'#719cb655');
      for(let i=-1;i<18;i++){const y=(i+t*1.55%1)*height/16;line(ctx,x,y,x+side*10,y+7,'#8bd4e568',1.4);}
    }
  }
}
// Local ship coordinates: starboard, forward, up. Faces are projected and depth sorted.
const models={};
function makeModel(type){
  const mesh=[],hero=type==='player',boss=type==='boss',heavy=type==='heavy';
  const [light,mid,dark,accent]=shipColors[type];
  const steel=hero?'#e2e9eb':light,ink='#0b1827',slate='#294054',trim=hero?'#f07337':accent;
  function face(col,...pts){mesh.push([col,pts]);}
  function hull(sections,top,flank,base){
    for(let n=1;n<sections.length;n++){
      const [x,y,w,h,lo]=sections[n-1],[X,Y,W,H,L]=sections[n];
      for(const s of [-1,1]){
        face(s===1?top:flank,[x,y,h],[x+s*w*.67,y,h*.79],[X+s*W*.67,Y,H*.79],[X,Y,H]);
        face(s===1?flank:base,[x+s*w*.67,y,h*.79],[x+s*w,y,lo],[X+s*W,Y,L],[X+s*W*.67,Y,H*.79]);
      }
      if(n===1)face(base,[x-w,y,lo],[x-w*.67,y,h*.79],[x,y,h],[x+w*.67,y,h*.79],[x+w,y,lo]);
    }
  }
  for(const side of [-1,1]){
    const m=(col,...points)=>face(col,...points.map(([x,y,z])=>[x*side,y,z]));
    const end=boss?66:heavy?49:type==='gunner'?53:hero?48:40;
    const tip=hero?-26:boss?4:heavy?9:type==='gunner'?30:17;
    m(ink,[5,26,0],[end,tip,-2],[end-3,tip-10,-3],[17,-32,-4],[4,-26,0]);
    m(side===1?steel:light,[7,28,1],[end,tip,0],[end-3,tip-6,-1],[18,-21,1],[9,-16,3]);
    m(side===1?light:mid,[7,28,1],[end,tip,0],[24,tip+4,2],[10,-9,4]);
    m(dark,[16,-14,2],[end-1,tip-4,0],[end-4,tip-9,-1],[14,-27,1]);
    m(mid,[19,-11,2.2],[end-6,tip-3,1],[end-10,tip-6,0],[20,-19,2]);
    m(trim,[end-11,tip+8,1.2],[end-3,tip+2,1],[end-4,tip-6,.2],[end-10,tip-4,.4]);
    m(ink,[end-2,tip+8,1],[end+1,tip+10,1],[end+1,tip-9,0],[end-3,tip-7,1]);
    m(accent,[end,tip+11,1],[end+1.4,tip+10,1],[end+1,tip-2,1],[end,tip-1,1]);
    if(hero){
      m('#faf6ea',[9,22,2],[27,1,1.9],[26,-2,2],[10,14,3]);
      m(slate,[19,5,3],[32,-10,2],[29,-11,2],[18,-1,3]);
      for(let i=0;i<4;i++)m(ink,[22+i*1.7,-8-i*1.5,3],[23+i*1.7,-8-i*1.5,3],[23+i*1.7,-13-i*1.4,3],[22+i*1.7,-13-i*1.4,3]);
    }
    const x=side*15;
    hull([[x,-34,5.5,4,-5],[x,-24,7.7,8,-4],[x,1,6.6,6,-3],[side*11,22,2,2,-1]],light,mid,dark);
    m(ink,[10,-33,4],[20,-33,4],[20,-29,6],[10,-29,6]);
    for(let i=0;i<3;i++)m(dark,[10,-26+i*3,8.2],[19,-26+i*3,7.1],[19,-24+i*3,7.6],[10,-24+i*3,8.4]);
    m(side===1?mid:slate,[14,-31,6],[22,-34,22],[22,-28,21],[14,-7,6]);
    m(trim,[19,-30,16],[22,-34,22],[22,-28,21],[20,-23,17]);
    m(light,[14,-7,6],[22,-28,21],[20,-20,14]);
    if(boss||heavy){
      hull([[side*34,-32,8,5,-7],[side*34,-9,13,11,-6],[side*35,24,10,8,-4],[side*32,38,6,3,-3]],mid,light,dark);
      m(accent,[28,25,8],[40,25,7],[39,32,5],[28,30,6]);
    }
    if(boss){
      hull([[side*52,-22,9,6,-4],[side*55,7,12,9,-4],[side*58,32,3,5,-1]],light,mid,dark);
      m(trim,[44,4,10],[63,5,9],[61,10,9],[46,9,10]);
    }
  }
  hull([[0,-30,7,6,-5],[0,-10,11,10,-6],[0,17,9,9,-5],[0,32,5,6,-3],[0,hero?61:39,.25,0,0]],steel,light,mid);
  hull([[0,-5,5,11,8],[0,6,6.5,16,8],[0,16,5.5,14,8],[0,26,1,8,6]],hero?'#123b53':dark,ink,mid);
  face(hero?'#83e0ed':accent,[0,6,16.3],[4.4,6,13.1],[3.8,16,11.5],[0,21,11]);
  face(hero?'#336682':trim,[0,6,16.2],[-4,6,13],[-3.6,16,11.4],[0,21,11]);
  face(trim,[-2,33,6],[2,33,6],[1,43,4],[-1,43,4]);
  face(ink,[-4,-28,7],[4,-28,7],[3,-9,10.5],[-3,-9,10.5]);
  face(accent,[-.9,-26,8],[.9,-26,8],[.7,-11,11],[-.7,-11,11]);
  return mesh;
}
for(const type in shipColors)models[type]=makeModel(type);
models.sub=vehicleMesh('sub');models.tank=vehicleMesh('tank');
function ship(x,y,size,type,angle,pitch,roll,t,flash=0,boost=false){
  const special=type==='tank'||type==='sub',hero=type==='player'||special,menuView=state==='menu',c=Math.cos(angle),s=Math.sin(angle),cr=Math.cos(roll),sr=Math.sin(roll),h=Math.sqrt(1-pitch*pitch);
  const transform=([X,Y,Z])=>{
    const u=X*cr-Z*sr,v=Z*cr+X*sr,q=Y*c-u*s,depth=q*h-v*pitch;
    const k=275/(275+depth);return [(u*c+Y*s)*k,(-q*pitch-v*h)*k,depth];
  };
  ctx.save();ctx.translate(x,y);ctx.scale(size,size);
  const accent=shipColors[special?'player':type][3];
  const engines=[];
  if(!special)for(const side of [-1,1]){
    const a=transform([side*15,-34,0]),b=transform([side*15,-(boost?97:menuView?89:65)-Math.sin(t*55)*3,0]);
    engines.push(a);
    ctx.save();ctx.globalCompositeOperation='lighter';const trail=ctx.createLinearGradient(a[0],a[1],b[0],b[1]);
    trail.addColorStop(0,'#ffffff');trail.addColorStop(.15,hero?'#54eaff':accent);trail.addColorStop(1,hero?'#1d6aff00':accent+'00');
    const dx=b[0]-a[0],dy=b[1]-a[1],d=Math.hypot(dx,dy),nx=-dy/d*4,ny=dx/d*4;
    ctx.fillStyle=trail;ctx.beginPath();ctx.moveTo(a[0]-nx,a[1]-ny);ctx.lineTo(b[0],b[1]);ctx.lineTo(a[0]+nx,a[1]+ny);ctx.fill();
    line(ctx,...a.slice(0,2),...b.slice(0,2),trail,1.2);ctx.restore();
  }
  const faces=models[type].map(([color,points])=>{const verts=points.map(transform);return [color,verts,verts.reduce((a,b)=>a+b[2],0)/verts.length];});
  faces.sort((a,b)=>b[2]-a[2]);ctx.lineJoin='round';
  for(const [color,verts] of faces){
    ctx.beginPath();for(const [u,v] of verts)ctx.lineTo(u,v);ctx.closePath();ctx.fillStyle=flash>0?'#fff1cf':color;ctx.fill();
    ctx.strokeStyle=menuView?'#07192e80':color;ctx.lineWidth=menuView?.135:.36;ctx.stroke();
    if(menuView){const [[a,b],[A,B]]=verts;line(ctx,a,b,A,B,'#ffffff5a',.16);}
  }
  if(special){for(const side of [-1,1]){const [u,v]=transform([side*(type==='sub'?10:17),type==='sub'?-34:-28,7]);glow(ctx,u,v,8,type==='sub'?'#39eaff':'#ff7033',.9);}}
  if(hero)for(const [u,v] of engines){glow(ctx,u,v,13,'#168eff',.88);glow(ctx,u,v,6,'#39e7ff',1);line(ctx,u-2.8,v,u+2.8,v,'#eeffff',1.25);}
  else{const [u,v]=transform([0,10,17]);glow(ctx,u,v,17,accent,.88);arc(ctx,u,v,4,'#fff2c8',1.8);}
  ctx.restore();
}
function hangar(t){
  const narrow=width<720;
  const x=width*(narrow?.65:.725),y=height*(narrow?.27:.465)+Math.sin(t*1.1)*5;
  const size=Math.min(width*(narrow?.00615:.00422),height*(narrow?.0038:.0076));
  ctx.save();ctx.translate(x,y);
  const r=size*56;
  for(let i=0;i<4;i++)arc(ctx,0,0,r+i*2,'#a4dfea42',i===2?1.3:.45,i*.9+.45,i*.9+1.1);
  for(let i=0;i<120;i++){
    const a=i*TAU/120+t*.015,dx=Math.cos(a),dy=Math.sin(a),l=i%10?3:10;
    line(ctx,dx*r,dy*r,dx*(r+l),dy*(r+l),'#c0e6f55c',.9);
  }
  ctx.restore();
  ship(x,y,size,'player',1.02+Math.sin(t*.24)*.09,.82,Math.sin(t*.56)*.07-.08,t);
}
function targetBrackets(x,y,r,color){
  for(const a of [-1,1])for(const b of [-1,1]){
    line(ctx,x+r*a,y+r*b,x+r*a*.52,y+r*b,color,1.7);line(ctx,x+r*a,y+r*b,x+r*a,y+r*b*.52,color,1.7);
  }
}
function drawEnemy(e){
  const g=game,pos=project(e.x,e.y,e.z),{x,y,k}=pos;
  const boss=e.type==='boss',r=e.r*k;
  const yaw=Math.PI+Math.cos(e.age*1.7+e.seed)*.11;
  ship(x,y,r/(boss?56:36)*(g.is3&&!boss?1+clamp((e.z-250)/900,0,.88):1),e.type,yaw,g.is3?.61:.97,Math.sin(e.age*1.5)*.23,g.time,e.flash);
  if(e.hp<e.max&&!boss){line(ctx,x-r,y-r-6,x+r,y-r-6,'#180a1b',4);line(ctx,x-r,y-r-6,x-r+2*r*e.hp/e.max,y-r-6,'#ff987d',2);}
  if(g.is3&&e.z>g.p.z+60){
    const lock=g.lockTarget===e,rad=Math.max(14,r+6);
    targetBrackets(x,y,rad+1.4,'#130c23a0');targetBrackets(x,y,rad,lock?'#80fff1':'#ffa27ba6');
    if(lock)arc(ctx,x,y,rad+5,'#8ffff0',2,-Math.PI/2,-Math.PI/2+TAU*g.lockProgress);
  }
  if(e.fire<.31&&e.z<1200)glow(ctx,x,y,Math.max(r,12),'#ff5a2c',.58);
}
function drawBolt(b,hostile){
  const {x,y,k}=project(b.x,b.y,b.z),r=Math.max(hostile?3:1.4,k*b.r);
  if(x< -80||y< -80||x>width+80||y>height+80)return;
  const len=hostile?.053:b.missile?.094:.032;
  const tail=project(b.x-b.vx*len,b.y-b.vy*len,b.z-b.vz*len);
  ctx.save();ctx.lineCap='round';
  line(ctx,x,y,tail.x,tail.y,b.color+'55',r*1.7);line(ctx,x,y,tail.x,tail.y,b.color,r*.76);line(ctx,x,y,tail.x,tail.y,'#fffdea',r*.32);
  glow(ctx,x,y,r*3.5,b.color,.85);
  if(hostile){arc(ctx,x,y,r*1.16,'#490f23',Math.max(1.3,r*.32));arc(ctx,x,y,r*.82,'#ff472e',r*.54);arc(ctx,x,y,r*.57,'#fff5b5',r*.72);}
  ctx.restore();
}
function drawBattle(){
  const g=game,p=g.p;
  drawBeam();
  for(const d of g.drops){
    const {x,y,k}=project(d.x,d.y,d.z),r=Math.max(8,13*k),color=d.kind==='repair'?'#85ffb5':'#ffdb79';
    glow(ctx,x,y,r*2.2,color,.68);arc(ctx,x,y,r,color,2);line(ctx,x-r*.5,y,x+r*.5,y,'#ffffff',3);
    if(d.kind==='repair')line(ctx,x,y-r*.5,x,y+r*.5,'#ffffff',3);else arc(ctx,x,y,r*.55,'#ffffff',1.7);
  }
  for(const b of g.shots)drawBolt(b,false);
  for(const e of [...g.enemies].sort((a,b)=>b.z-a.z)) drawEnemy(e);
  const pos=project(p.x,p.y,p.z);
  if(p.hp>0){
    ctx.save();if(p.inv>0&&Math.floor(g.time*15)%2)ctx.globalAlpha=.46;
    renderCraft(pos.x,pos.y,pos.k*(g.is3?1.12:.75),vehicle(g.wave),+g.is3,p.bank,g.time,0,p.dashTime>0);ctx.restore();
    if(p.inv>0)arc(ctx,pos.x,pos.y,34*pos.k,'#8ffff5a8',2);
    if(!g.is3){arc(ctx,pos.x,pos.y,4,'#feffff',2);arc(ctx,pos.x,pos.y,6,'#063b53',1);}
    else{
      const a=project(p.x,p.y,g.lockTarget?.z??830),x=a.x,y=a.y;
      arc(ctx,x,y,16,'#e7fff8cf',1.6);arc(ctx,x,y,2,'#e7fff8',2);
      for(let i=0;i<4;i++){const u=Math.sin(i*Math.PI/2),v=Math.cos(i*Math.PI/2);line(ctx,x+u*10,y+v*10,x+u*23,y+v*23,'#aafff3',1.5);}
    }
  }
  for(const b of g.hostiles)drawBolt(b,true);
  ctx.save();ctx.globalCompositeOperation='lighter';
  for(const q of g.particles){
    const {x,y,k}=project(q.x,q.y,q.z),r=Math.max(.6,q.size*k),a=q.life/q.max;
    ctx.globalAlpha=a;line(ctx,x,y,x-q.vx*.033*k,y-q.vy*.033*k+1,q.color,r*.69);
    if(q.size>4.3)glow(ctx,x,y,r*3,q.color,.65);
  }
  for(const q of g.rings){
    const {x,y,k}=project(q.x,q.y,q.z),a=q.life/q.max,r=mix(q.to,q.from,a*a)*k;
    ctx.globalAlpha=a;arc(ctx,x,y,r,q.color,Math.max(1,3*k*a));arc(ctx,x,y,r*.93,q.color+'66',7*k*a);glow(ctx,x,y,r,q.color,.6*a);
  }
  ctx.restore();
  if(!reducedMotion&&g.flash>0){ctx.fillStyle=p.inv>.8?`rgba(255,50,18,${g.flash})`:`rgba(208,242,255,${g.flash*.63})`;ctx.fillRect(0,0,width,height);}
}
function draw(){
  const t=game?game.time:reducedMotion?0:uiTime;
  cameraX=game?.is3?game.p.x*.46:0;cameraY=game?.is3?game.p.y*.45-151:0;
  cy=height*(game?.is3?.435:.5);
  ctx.save();
  if(game&&!reducedMotion&&game.shake>0){const s=game.shake*scale;ctx.translate((Math.random()-.5)*s,(Math.random()-.5)*s);}
  if(game?.flight)flyCamera();else {scenery(t);if(game)drawBattle();else hangar(t);}ctx.restore();
}
function tick(now){
  const dt=Math.min(.08,Math.max(0,(now-previous)*.001));previous=now;uiTime+=dt;
  if(state==='playing'){
    const steps=Math.ceil(dt*120);for(let i=0;i<steps&&state==='playing';i++)update(dt/steps);
    if(state==='playing')worldAudio();game.ui-=dt;if(game.ui<=0){updateHud();game.ui=.06;}
  }
  if(state==='playing'||state==='menu')draw();
  requestAnimationFrame(tick);
}
resize();draw();requestAnimationFrame(tick);
let resizeTimer;addEventListener('resize',()=>{clearTimeout(resizeTimer);resizeTimer=setTimeout(()=>{resize();draw();},100);});
function refit(){
  const g=game;
  keys.clear();pointer=null;setState('refit');sound('wave');
  const options=[['超载线圈','主武器伤害提升 35%'],['相位引擎','闪避冷却缩短至 1.32 秒'],['偏转护甲','承受的伤害降低约 30%'],['极速供能','主武器开火间隔缩短 27%'],['回收系统','每击毁 3 架敌机修复 6 点机体']];
  const ids=[0,1,2,3,4].filter(i=>!g.mods.includes(i));
  for(let n=ids.length-1;n>0;n--){const j=Math.floor(Math.random()*(n+1));[ids[n],ids[j]]=[ids[j],ids[n]];}
  const choice=ids.slice(0,3);
  showDialog('战地改装',`<p>第 ${g.wave+1} 关完成，已补给机体和弹药。选择一项强化，持续至本次作战结束。</p>`,choice.map(id=>[options[id].join('　'),()=>{
    g.mods.push(id);dialog.close();setState('playing');keys.clear();sound('power');flyTo(g.wave+1,!!((g.wave+1)%2));updateHud();
  }]));
}
function updateBeam(e,dt){
  const g=game;
  if(!g.beam&&g.time>g.beamAt){g.beam={x:g.p.x,life:1.65};g.beamAt=g.time+(e.phase===2?3.3:5.2);sound('lock');}
  const b=g.beam;if(!b)return;
  b.life-=dt;
  if(b.life<.52){
    if(!b.fired){b.fired=true;g.shake=9;sound('heavy');}
    if(Math.abs(g.p.x-b.x)<38)damagePlayer(25);
  }
  if(b.life<=0)g.beam=null;
}
function drawBeam(){
  const g=game,b=g.beam;if(!b)return;
  const firing=b.life<.52;
  const {x,k}=project(b.x,0,g.p.z);
  ctx.save();ctx.fillStyle=firing?'#ff663c99':`rgba(255,69,22,${.1+.06*Math.sin(g.time*25)})`;
  ctx.fillRect(x-38*k,0,76*k,height);
  for(const sign of [-1,1])line(ctx,x+sign*38*k,0,x+sign*38*k,height,'#ff7753',2);
  if(firing){line(ctx,x,0,x,height,'#ff9b60',55*k);line(ctx,x,0,x,height,'#fff4da',27*k);}
  else{ctx.fillStyle='#ffdca2';ctx.textAlign='center';ctx.font='bold 14px sans-serif';ctx.fillText('⚠ 避让',x,height*.36);}
  ctx.restore();
}

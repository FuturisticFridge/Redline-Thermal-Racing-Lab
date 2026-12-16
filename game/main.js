"use strict";
const $=id=>document.getElementById(id);
const money=x=>'$'+Math.round(x).toLocaleString('en-US');
const paint=['#ec2826','#ff9625','#1d88fa','#10d6ad','#f3f4f8','#a073ff'];
const paintNames=['Rosso','Papaya','Cobalt','Jade','Pearl','Violet'];
const weather=['sun','rain','night','snow'];
const R=racing(THREE,Lab);
const runs=[];
let data,b=Lab.defaultBuild(),car,roads,page,tab=0,started=false,toastTimer,drive=null,graphicsOK=true;
let soundOn=true,audioReady=false,showTray=false,letteringTimer;
function send(type,details={}) {
  if(parent!==window) parent.postMessage({isStreamlitMessage:true,type:'streamlit:'+type,...details},'*');
}
function toast(text){
  $('toast').textContent=text; $('toast').classList.add('visible');
  clearTimeout(toastTimer); toastTimer=setTimeout(()=>$('toast').classList.remove('visible'),3100);
}
function soundIcon(){
 const label=soundOn?'Mute sound':'Turn on sound';
 for(const el of document.querySelectorAll('#sound,[data-action="sound"]')) {
   el.innerHTML=icon(soundOn?'sound':'mute');el.title=label;el.setAttribute('aria-label',label);
 }
}
function armSound(){
 audioReady=RaceAudio.enable(soundOn);
 if(!audioReady){
   soundOn=false;toast('Sound unavailable in this browser.');
 }
 soundIcon();
}
function uiSound(name,value,delay=0){
 if(!soundOn)return;
 if(!audioReady)armSound();
 if(soundOn)RaceAudio.ui(name,value,delay);
}
function soundToggle(){
 soundOn=!soundOn;
 armSound();
 uiSound('button');
 if(page!=='race') toast(soundOn?'Sound on':'Sound off');
}
function soundStep(sim){RaceAudio.update(soundOn?sim:null);}
function flipView(on){
 showTray=on;
 $('inspectView').hidden=tab!==2;
 $('inspectView').textContent=on?'Show exterior':'View cooling loop';
 $('livery').hidden=on;
 $('stage').classList.toggle('inspecting',on);
 if(graphicsOK) World.inspect(on);
}
function pick(k,v,undo=false){
 if(b[k]===v){uiSound('button');return;}
 clearTimeout(letteringTimer);
 const before=car,part=data.parts.includes(k);
 const delay=part&&graphicsOK?World.installDelay?.(k)||0:0;
 if(part&&tab===2)showTray=true;
 b[k]=v;
 if(!data.engine[b.engine].battery)b.plate=0;
 garage(k!=='level',k);
 uiSound(k==='level'?'button':k,v,delay);
 if(part)Presentation.install(k,before,car,delay,undo);
 else Presentation.clearInstall();
 Presentation.stats(before,car);
 document.querySelector(`[data-pick="${k}"][data-value="${v}"],[data-pick="${k}"][role="switch"]`)?.classList.add('installed');
}
function option(k,v,label,cl=''){
 const on=b[k]===v;
 return `<button class="choice ${on?'chosen ':''}${cl}" data-pick="${k}" data-value="${v}" aria-pressed="${on}">${label}</button>`;
}
function label(title,note=''){
 return `<div class="partLabel"><span>${title}</span><span>${note}</span></div>`;
}
function powerPanel(){
 const electric=b.engine>=3;
 const detail=car.compressor?car.compressor+' · '+car.pickup.toFixed(2)+' s response':car.ev?'Instant torque':car.hasBoost?car.boostSeconds+' s nitrous':'Naturally aspirated';
 return `<div class="partGroup">${label('Power plant',detail)}
  <div class="choiceRow family">${[0,1].map(i=>`<button data-family="${i}" class="choice ${i===+electric?'chosen':''}" aria-pressed="${i===+electric}">${icon(i?'bolt':'engine',18)}${i?'Electrified':'Gasoline'}</button>`).join('')}</div>
  <div class="powerChoices">${data.engine.map((p,i)=>{
   if(electric!==(i>=3))return '';
   return option('engine',i,`${powerIcon(i)}<div><b>${p.name}${p.nitrous?`<span class="nitroTag" title="Hold E for up to ${p.nitrous} seconds of nitrous each lap">N₂O ${p.nitrous}s</span>`:''}</b><small>${p.kw} kW <em></em> ${p.torque} N·m <em></em> ${p.kg} kg</small></div><span class="cost">${money(p.cost)}</span><span class="radio">${b.engine===i?icon('check',13):''}</span>`,'plant');
  }).join('')}</div></div>
  <div class="partGroup driveGroup">${label('Drivetrain',money(car.drive.cost)+' · '+car.drive.kg+' kg')}
    <div class="choiceRow">${data.drive.map((p,i)=>option('drive',i,driveIcon(i)+p.name,'drive')).join('')}</div>
  </div>`;
}
function row(k,title,caption,values) {
 return `<div class="partGroup">${label(title,money(car[k].cost)+' · '+car[k].kg+' kg')}<div class="choiceRow">${data[k].map((p,i)=>option(k,i,`<span>${values?values(p,i):p.name}</span><small>${money(p.cost)}</small>`,'hardware')).join('')}</div><div class="partHint">${caption}</div></div>`;
}
function switchRow(k,title,help,disabled=false){
 const p=car[k];
 return `<button class="switchRow" role="switch" aria-checked="${!!b[k]}" data-pick="${k}" data-value="${1-b[k]}" ${disabled?'disabled':''}>
   <span><b>${title}</b><small>${help}</small></span><span class="cost">${disabled?'':(b[k]?'':'+')+money(data[k][1].cost)}</span><span class="switch"></span></button>`;
}
function panel(){
 if(!tab)return powerPanel();
 if(tab===1) return row('front','Front wing',`${Math.round(100*car.front.intake)}% intake factor · ${car.front.lift.toFixed(2)} m² downforce area`)
  +row('rear','Rear wing',`${car.rear.lift.toFixed(2)} m² downforce area · ${car.rear.drag.toFixed(3)} m² added drag area`)
  +row('body','Chassis material',`${car.body.kg} kg structure · ${Math.round(car.mass)} kg race mass`)
  +`<p class="insight">${icon('wing',23)}<span>More front downforce improves grip but cuts airflow to the radiator. Keep both wings balanced for cornering.</span></p>`;
 if(tab===3){
  const tireHint=['Fastest on dry roads. Grip drops as the tread wears.','Lasts longest. Less traction in rain and snow.','Best in rain or snow. Wears quickly on dry roads.'][b.tires];
  const diffHint=['Free cornering, less drive out of bends.','Balances turning grip with traction on exit.','Strong launch, more resistance in turns.'][b.diff];
  return row('tires','Tires',`${Math.round(car.weatherGrip*100)}% grip factor here · ${tireHint}`)
    +row('brakes','Brakes',`${(car.brakes.force/1000).toFixed(1)} kN · Fade above ${car.brakes.fade} °C${b.brakes===2?' · Reduced bite when cold':''}`)
    +row('diff','Differential',diffHint)
    +`<p class="insight">${icon('tire',23)}<span>At 100 km/h, this setup needs about <b>${Math.round((100/3.6)**2/(2*Math.min(Lab.grip(car,0),car.brakes.force/car.mass)))} m</b> to stop on ${car.track.road.toLowerCase()} with warm brakes, ignoring drag and downforce.</span></p>`;
 }
 return row('pump','Coolant pump',`${car.pump.name} · ${car.pump.rpm.toLocaleString('en-US')} rpm · ${car.pump.watts} W`,p=>p.flow+' L/min')
   +row('tank','Reservoir',`${car.coolant.toFixed(2)} kg coolant with 2 L in the pipes and jacket`,p=>p.litres+' L')
   +row('rad','Radiator',`${car.rad.area.toFixed(3)} m² face · rated UA ${car.rad.ua.toLocaleString('en-US')} W/K`)
   +switchRow('fan','Electric fan',b.fan?'1.9 m³/s assist · 780 W':'Passive ram air only')
   +switchRow('plate','Accumulator cold plate',car.bat?(b.plate?'15% of flow through battery':'Battery cooled by air'):'Available on electrified cars',!car.bat);
}
function locationInfo(t,i) {
 return `<div class="conditions"><span>${icon(weather[i])}${t.temp}°C</span><span>${icon('drop')}${t.rh}% RH</span><span>${icon('road')}${t.road}</span></div>`;
}
function garage(redraw=true,changedKey=null){
 car=Lab.design(data,b);
 const left=car.budget-car.cost, i=b.track, t=car.track;
 $('level').value=String(b.level);
 $('lettering').value=b.name;
 $('money').innerHTML=`<div class="budget ${left<0?'over':''}"><div><strong>${money(car.cost)}</strong><span> / ${money(car.budget)}</span><b>${money(Math.abs(left))} ${left<0?'over':'left'}</b></div><div class="bar"><i style="width:${Math.min(100,car.cost/car.budget*100)}%"></i></div></div>`;
 document.querySelectorAll('[data-tab]').forEach(el=>{const i=+el.dataset.tab;el.classList.toggle('active',i===tab);el.setAttribute('aria-pressed',i===tab);});
 const y=$('parts').scrollTop;
 $('parts').innerHTML=panel();$('parts').scrollTop=y;
 $('launch').innerHTML=left<0?`<button class="primary outlined" data-action="fit">Fit starter setup ${icon('reset')}</button>`
  :`<button class="primary" data-action="grid"><span class="startFinish"></span>Start race ${icon('arrow',26)}</button>`;
 $('paints').innerHTML=paint.map((p,i)=>option('paint',i,`<span style="background:${p}"></span><span class="sr">${paintNames[i]} paint</span>`,'swatch')).join('');
 const rated=Lab.rates(car,Lab.begin(car),30,car.maxP);
 const stats=[['power','Rated power',car.engine.kw,'kW','Peak shaft power before drivetrain and accessory losses'],
  ['mass','Race mass',Math.round(car.mass),'kg','Includes driver, wheels, chassis, all selected parts, coolant and starting fuel'],
  ['heat','Heat load',(rated.qIn/1000).toFixed(1),'kW','Full-load heat input to the thermal system, including pump heating'],
  ['flow','Coolant flow',car.pump.flow,'L/min','Total flow before the optional accumulator branch']];
 $('stats').innerHTML=stats.map(([ic,n,v,u,h])=>`<div class="stat" title="${h}"><span>${icon(ic,16)}${n}</span><b>${v} <small>${u}</small></b></div>`).join('');
 $('location').innerHTML=`<div class="locationArt art${i}">${trackMap(roads[i])}</div>
  <div class="locationText"><span>${flag(i)}${t.country} <em></em> ${(roads[i].length/1000).toFixed(2)} km</span><b>${t.name}</b></div>
  ${locationInfo(t,i)}<span class="locationChange">Change ${icon('next',16)}</span>`;
 if(redraw&&graphicsOK) {
   try{World.showCar($('canvasHost'),car,paint[b.paint],changedKey);}
   catch(error){
     console.error(error);
     graphicsOK=false;
     $('canvasHost').innerHTML='<div class="graphicsNote"><h2>3D view unavailable</h2><p>Open the app in a browser with WebGL to drive. You can still configure a car and use the Engineering test bench here.</p></div>';
   }
 }
 flipView(tab===2 && showTray);
 if(!graphicsOK) $('launch').innerHTML='<button class="primary" data-page="engineering">Open test bench</button>';
}
function navigate(next){
 if(next==='race'&&!graphicsOK){toast('Use a WebGL browser for the 3D race.');return;}
 if(next==='race'&&car.cost>car.budget){navigate('garage');toast('Choose a build within budget.');return;}
 if(page==='circuits')Presentation.closeRoute();
 if(page==='garage')Presentation.clearInstall();
 if(page==='race') {HUD.close();soundStep(null);drive=null;}
 if(page==='engineering'||page==='results')LabUI.close();
 if(page==='garage' && next!=='garage') World.hide();
 page=next;
 const active=next==='results'?'engineering':next;
 document.querySelectorAll('#pages > section').forEach(e=>e.hidden=e.id!==active);
 document.body.classList.toggle('driving',page==='race');
 document.querySelectorAll('nav button').forEach(e=>{
   e.classList.toggle('active',e.dataset.page===active);
   if(e.dataset.page===active)e.setAttribute('aria-current','page');else e.removeAttribute('aria-current');
 });
 if(page==='garage') garage();
 if(page==='circuits') Presentation.routePage();
 if(page==='race') {
  drive=R.start(car,roads[b.track]);drive.gridCamera=1;
  World.track($('roadHost'),drive,paint[b.paint]);
  HUD.open(drive);soundIcon();$('race').focus({preventScroll:true});
 }
 if(active==='engineering') {
   const go=(target,build)=>{
     if(build && typeof build.engine==='number'){b={...build};car=Lab.design(data,b);}
     navigate(target);
   };
   LabUI.open($('engineering'),{car,runs,mode:page,onSave:saveRun,onGarage:build=>go('garage',build),
     onRace:build=>go('race',build),onCircuits:()=>navigate('circuits')});
 }
 $('pages').scrollTop=0;$(active).scrollTop=0;
}
function saveRun(run){
 runs.unshift(run);if(runs.length>20)runs.pop();
 const {hot,water,cell,heat,out,time,work,aux,peak,fuelUsed,electricJ}=run.heat;
 const {name,...build}=run.build;
 send('setComponentValue',{value:{kind:run.kind,id:run.id,build,hot,water,cell,heat,out,time,work,aux,peak,fuelUsed,electricJ},dataType:'json'});
 navigate('results');
}
function showHelp(){
 $('guide').innerHTML=`<div class="dialogHead"><div><div class="kicker">Redline &nbsp; / &nbsp; AME 310</div><h2>Driving guide</h2></div><button class="iconBtn" data-action="dismiss" aria-label="Close guide">${icon('close')}</button></div>
  <p>Set a budget and fit the car in the garage. Choose <b>Handling</b> to match tires, brakes and differential to the road. <b>Cooling</b> flips the car to show the loop. Choose <b>Start race</b> to set 1, 2 or 3 laps against three rivals.</p>
  <div class="keys"><span><kbd>W</kbd> / <kbd>↑</kbd> Throttle</span><span><kbd>S</kbd> / <kbd>↓</kbd> Brake</span><span><kbd>A</kbd><kbd>D</kbd> Steer</span><span><kbd>P</kbd> Pause</span><span><kbd>1</kbd>–<kbd>3</kbd> Power map</span><span><kbd>T</kbd> Auto drive</span><span><kbd>Shift</kbd> Drift</span><span><kbd>E</kbd> Nitrous boost</span></div>
  <p>Choose your line, lift before turns and brake when prompted. <b>Steering assist</b> starts off. Enable it on the grid or in the pause menu for help following the road. Eco, Sport and Max apply 52%, 77% or 100% throttle. Auto drive handles the race while you watch the heat balance. Use a driving key or on-screen pedal to take over.</p>
  <p>Above 30 km/h, hold <kbd>Shift</kbd> while turning to drift. Release it to regain grip. Sliding scrubs speed and wears tires. The rear-wheel-drive setup slides most easily.</p>
  <p>Hold <kbd>E</kbd> or the N₂O gauge for up to <b>4 s</b> on the flat-six or <b>8 s</b> on the V12 and hybrid V8. The bottle refills at the start of each lap. Rivals can drift and use their own engines’ boost. It commands full throttle and raises available torque and power by 35%. Use it on the straights. Braking or overheating stops the spray. Release E to conserve the bottle.</p>
  <p>The flat-six supercharger responds quickly to throttle. Give the V12 turbos time to build pressure after lifting. Watch their gauges under the speedometer.</p>
  <p>Press <kbd>C</kbd> to cycle the pump between 100%, 60% and 80% speed. Press <kbd>F</kbd> to switch an installed fan on or off. Both work in auto drive.</p>
  <p>The grid defaults to <b>10× fuel mass</b> to make the handling change noticeable in a short race. Choose <b>1×</b> for actual fuel mass. Heat and energy always follow actual consumption. Brakes heat up and tires wear each lap. As temperatures climb, look for red screen edges and smoke. Above a thermal limit, power falls. More than 7 °C over for a cumulative 3 s causes shutdown. Cool below all limits to recover. Use <b>Engineering</b> for controlled tests, equations and comparison runs.</p>
  <div class="credits">Jackson Hogue &amp; Thomas Goeyardi · Engineering Thermodynamics</div>`;
 $('guide').showModal();
}
async function fullScreen(){
 try{if(document.fullscreenElement)await document.exitFullscreen();else await document.documentElement.requestFullscreen();}
 catch{toast('Use your browser’s full-screen control to expand the app.');}
}
function bind(){
 document.querySelectorAll('[data-icon]').forEach(e=>e.innerHTML=icon(e.dataset.icon));
 soundIcon();$('help').onclick=showHelp;$('fullscreen').onclick=fullScreen;$('sound').onclick=soundToggle;
 $('inspectView').onclick=()=>{Presentation.clearInstall();flipView(!showTray);};
 $('lettering').oninput=e=>{
   b.name=e.target.value.trim()||'Penkova'; car.b.name=b.name;
   clearTimeout(letteringTimer);
   letteringTimer=setTimeout(()=>{if(graphicsOK&&page==='garage')World.showCar($('canvasHost'),car,paint[b.paint]);},140);
 };
 $('lettering').onblur=e=>{e.target.value=b.name;};
 $('lettering').onkeydown=e=>{if(e.key==='Enter')e.target.blur();};
 $('level').onchange=e=>pick('level',+e.target.value);
 // Capture before a panel or dialog replaces its own buttons.
 document.addEventListener('click',e=>{
   const btn=e.target.closest('button');
   if(!btn||btn.disabled||btn.id==='sound')return;
   const a=btn.dataset;
   if(a.action==='sound'||a.pick||a.family!==undefined||a.pad||a.track!==undefined||a.choose!==undefined||a.action==='undo')return;
   const back=a.action==='dismiss'||a.page==='garage'||btn.classList.contains('backBtn');
   uiSound(back?'back':a.page||a.tab!==undefined||a.action==='grid'||a.race==='go'||a.race==='pause'||btn.id==='help'?'menu':'button');
 },true);
 document.addEventListener('click',e=>{
   const btn=e.target.closest('button');
   if(!btn||btn.disabled)return;
   const a=btn.dataset;
   if(a.page){navigate(a.page);return;}
   if(a.tab!==undefined){
     Presentation.clearInstall();tab=+a.tab;showTray=tab===2; $('parts').scrollTop=0;garage(false);
     if(!GameMotion.matches)$('parts').animate([{opacity:.45,translate:'0 6px'},{opacity:1,translate:'0 0'}],{duration:200,easing:'ease-out'});
     if(matchMedia('(max-width:880px) and (min-height:590px)').matches){
       $('garage').scrollTop=$('setup').getBoundingClientRect().top-$('garage').getBoundingClientRect().top+$('garage').scrollTop-$('stage').offsetHeight;
     }
     return;
    }
   if(a.family!==undefined){if(+a.family!==+(b.engine>=3))pick('engine',+a.family*3);else uiSound('button');return;}
   if(a.pick){pick(a.pick,+a.value);return;}
   if(a.track!==undefined||a.choose!==undefined){Presentation.chooseRoute(+(a.track??a.choose));return;}
   switch(a.action){
    case 'undo':Presentation.undo();break;
    case 'fit':Presentation.clearInstall();b={...Lab.defaultBuild(),level:b.level,track:b.track,name:b.name,laps:b.laps,fuelScale:b.fuelScale,paint:b.paint,engine:0,body:0,front:0,rear:0};garage();break;
    case 'resetView':World.reset();break;
    case 'grid':navigate('race');break;
    case 'sound':soundToggle();break;
    case 'dismiss':$('guide').close();break;
    case 'full':fullScreen();break;
   }
 });
 document.addEventListener('keydown',e=>{if(page==='race' && e.code==='Escape')e.preventDefault();});
}
function boot(args){
 if(!started){
  data=args.catalog;
  roads=data.tracks.map(t=>R.circuit(t));
  bind();navigate('garage');$('loading').hidden=true;started=true;
 }
 const audit=args.audit;
 if(audit){
   const run=runs.find(r=>r.id===audit.id);
   if(run){run.audit=audit;if(page==='results'||page==='engineering')LabUI.audit(audit);}
 }
}
window.addEventListener('message',e=>{
 if(e.source===parent && e.data?.type==='streamlit:render') {
   try{boot(e.data.args);}catch(err){console.error(err);$('loading').innerHTML='<strong>REDLINE</strong><span>Garage could not load. Refresh the app to retry.</span>';}
 }
});
send('componentReady',{apiVersion:1});
send('setFrameHeight',{height:800});
// Slow browser startup may deliver the first message before Streamlit binds its frame.
const retryReady=setInterval(()=>{
 if(started)clearInterval(retryReady);
 else send('componentReady',{apiVersion:1});
},1200);

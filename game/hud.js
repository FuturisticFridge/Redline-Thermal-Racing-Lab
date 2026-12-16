/* Browser-local controls and telemetry. Physics always runs at 60 steps/s. */
const HUD=(()=>{
 let sim,phase,frame,keys,held,elapsed,acc,last,clock=0,lastPaint=0,autoUsed,throttleIndex=2;
 let pumpAngle=0,fanAngle=0,pipePhase=0,finishTime=0,lastCue=null;
 const buttons={KeyW:'gas',ArrowUp:'gas',KeyS:'brake',ArrowDown:'brake',KeyA:'left',ArrowLeft:'left',KeyD:'right',ArrowRight:'right',Space:'brake',ShiftLeft:'drift',ShiftRight:'drift',KeyE:'boost'};
 const maps=['Eco','Sport','Max'];
 const time=t=>Math.floor(Math.round(t*100)/6000)+':'+(Math.round(t*100)%6000/100).toFixed(2).padStart(5,'0');
 const kw=w=>(w/1000).toFixed(1);
 function loopSVG(c){
   const blades=Array.from({length:5},(_,i)=>`<path transform="rotate(${i*72})" d="M0 0Q-4-10 4-10Q10-7 3-3Z" fill="currentColor"/>`).join('');
   const fins=Array.from({length:6},(_,i)=>`<path d="M${169+i*5} 18v25"/>`).join('');
   const lines='M23 25V13Q23 7 29 7H177Q183 7 183 13V48Q183 54 177 54H29Q23 54 23 48Z';
   return `<svg id="liveLoop" viewBox="0 0 245 75" aria-label="Cooling circuit. Pump, powerplant, radiator and reservoir.">
    <g fill="none" stroke-linecap="round" stroke-linejoin="round">
      <path d="${lines}" stroke="#315e74" stroke-width="5"/>
      <path id="hotPipe" d="M77 7H177Q183 7 183 13V31" stroke="#ef7056" stroke-width="5"/>
      <path id="livePipe" d="${lines}" stroke="#fff" stroke-width="2.6" stroke-dasharray="3 13"/>
      ${c.b.plate?'<path d="M60 54v-18h67v18" stroke="#87bdde" stroke-width="3" stroke-dasharray="7 3"/><rect x="81" y="28" width="26" height="16" rx="3" fill="#202736" stroke="#f3c757"/><path d="M87 32v8m5-8v8m5-8v8m5-8v8" stroke="#f3c757" stroke-width="2"/>':''}
      <g fill="#17202b" stroke-width="1.7">
       <circle cx="23" cy="31" r="14" stroke="#77cbf9"/>
       <rect x="59" y="0.9" rx="3" width="38" height="14" stroke="#ff8766"/>
       <path stroke="#ff8766" d="M66 5v6m6-6v6m6-6v6m6-6v6m6-6v6"/>
       <rect x="165" y="14" width="33" height="33" rx="3" stroke="#8fd5f8"/>
       <g stroke="#78accf">${fins}</g>
       <rect x="74" y="47" rx="3" width="40" height="14" stroke="#76cafa"/>
       <rect x="77" y="${54-c.b.tank*2}" rx="1" width="34" height="${4+c.b.tank*2}" fill="#55bfff"/>
      </g>
      <g transform="translate(23 31)" color="#94e4ff"><g id="impeller">${blades}</g></g>
      <path id="airflow" d="M147 24h16m-16 7h16m-16 7h16m38-14h31m-31 7h31m-31 7h31" stroke="#96dafe" stroke-dasharray="5 6" stroke-width="2"/>
      ${c.b.fan?`<circle cx="213" cy="31" r="12" fill="#17202b" stroke="#c1d6e2"/><g transform="translate(213 31)" color="#bbd4eb"><g id="fanRotor">${blades}</g></g>`:''}
    </g><g fill="#c2d0df" font-family="Inter" font-size="9.7" font-weight="550" text-anchor="middle">
     <text x="23" y="68">Pump</text><text x="94" y="73">${c.tank.litres} L tank</text>
     <text x="78" y="24">${c.ev?'Motor':'Engine'}</text><text x="185" y="68">${c.rad.name} rad</text>
    </g></svg>`;
 }
 function controls(){
   return `<div class="rTools">
     <button class="iconBtn" data-action="sound"></button>
     <button class="iconBtn" data-action="full" title="Full screen" aria-label="Full screen">${icon('full')}</button>
     <button class="iconBtn" data-race="pause" title="Pause (P)" aria-label="Pause">${icon('pause')}</button></div>`;
 }
 function render(){
   const {c,road}=sim,t=c.track;
   $('overlay').innerHTML=`<div id="tint"></div>
    <div id="wreck" hidden role="status"><div class="endMessage"><small id="endCause"></small><strong>Game over</strong><span id="finalLimit"></span></div></div>
    <div class="rPanel rLap"><span class="place"><b id="rPos">4</b> / 4</span><div><div class="rSmall">${flag(c.b.track)} <span class="rName">${t.name}</span> <span id="lapCount"></span></div><b id="rTime">0:00.00</b> <span class="rTarget">/ ${c.target} s</span></div><div class="pro"><i id="rProgress"></i></div></div>
    <div class="rAir rPanel">${icon(weather[c.b.track],18)} ${t.temp} °C &nbsp;·&nbsp; ${t.rh}% RH &nbsp;·&nbsp; ${t.road}</div>
    <div class="rMission" id="rGoal"></div>
    ${controls()}<div class="rMap">${trackMap(road,true)}</div>
    <div id="rFlag"></div><div id="rLights" hidden role="status"></div><div id="victory" hidden></div>
    <div class="rPanel rThermal">
      <div class="rSmall">Cooling loop <span id="rFlow">${c.pump.flow} L/min</span></div>${loopSVG(c)}
      <div class="rLine"><span>Plant</span><b id="rPlant">—</b><span>Fluid</span><b id="rWater">—</b></div>
      ${c.bat?'<div class="rLine"><span>Pack</span><b id="rCell">—</b><span id="plateFlux"></span></div>':''}
      <div class="rLine balanceRow"><span>Q̇ in</span><b id="qIn"></b><span>Q̇ out</span><b id="qOut"></b></div>
      <div class="rLine rAux"><span>C</span><b id="rVelocity"></b><span>Aux.</span><b id="rAux"></b></div>
      <div class="auxControls">
        <button data-race="pump" title="Cycle pump speed (C)"><kbd>C</kbd> Pump <span id="rPumpDuty"></span></button>
        <button data-race="fan" title="Toggle installed fan (F)" ${c.b.fan?'':'disabled'}><kbd>F</kbd> <span id="rFanDuty"></span></button>
      </div>
    </div>
    <div id="rControls" class="rPanel">
      <button data-pad="drift" id="rDrift" title="Hold Shift and turn above 30 km/h" aria-label="Hold to drift"><kbd>Shift</kbd> Drift</button>
      <button id="autopilot" data-race="auto" title="Toggle auto drive (T)">Auto drive</button>
      <div>${maps.map((m,i)=>`<button data-map="${i}" title="Power map ${i+1}">${m}</button>`).join('')}</div>
    </div>
    <div class="rPanel rDash">
      ${c.hasBoost?`<button id="rBoost" data-pad="boost" title="Hold E for nitrous boost" aria-label="Hold for nitrous boost">
        <span><kbd>E</kbd> N₂O <span id="boostStatus">Ready</span></span><b id="reserve"></b><i id="nitrousBar"></i>
      </button>`:''}
      <div class="rSmall"><span id="rpm">—</span><span id="revs"></span></div>
      <div class="tach"><i id="rRev"></i></div>
      <div class="rSpeed"><strong id="kph">0</strong><span>km/h</span><b id="rGear">1</b></div>
      ${c.compressor?`<div class="spoolRead"><span>${c.compressor}</span><i><b id="spoolBar"></b></i><strong id="spoolPct"></strong></div>`:''}
      <div class="rLine"><span>P shaft</span><b id="shaft">0 W</b></div>
      <div class="rLine"><span id="rHotLabel">${c.ev?'Motor':'Engine'}</span><b id="rTemp"></b></div>
      <div class="tempBar"><i id="rTempBar"></i></div>
      <div id="rStress" class="rLine" hidden><span>Thermal stress</span><b id="rSeconds"></b></div>
      <div class="rLine rExtra"><span>${c.ev?'Energy':'Fuel '+c.fuelScale+'×'}</span><b id="rFuel"></b><span>Mass</span><b id="rMass"></b></div>
      ${c.ev?'':'<div class="fuelMeter"><i><b id="fuelPct"></b></i><span id="massLost"></span></div>'}
      <div class="rLine rExtra"><span>Wear</span><b id="rWear"></b><span>Brake</span><b id="rBrake"></b></div>
    </div>
    <div id="rPads">${['left','right','brake','gas'].map((k,i)=>`<button data-pad="${k}" aria-label="${k}">${icon(['back','arrow','down','up'][i],24)}</button>`).join('')}</div>`;
   document.querySelectorAll('[data-pad]').forEach(btn=>{
    btn.addEventListener('pointerdown',e=>{
      e.preventDefault();btn.setPointerCapture(e.pointerId);
      setKey(btn.dataset.pad,true);
    });
    const up=()=>setKey(btn.dataset.pad,false);
    btn.addEventListener('pointerup',up);
    btn.addEventListener('lostpointercapture',up);
    btn.addEventListener('pointercancel',up);
    btn.addEventListener('contextmenu',e=>e.preventDefault());
   });
   sync();
   paintHud();
 }
 function menu(paused=false,adjusting=false){
   const t=sim.c.track, c=sim.c;
   $('overlay').classList.add('veiled');
   $('raceMenu').hidden=false;
   $('raceMenu').innerHTML=`<div class="brief ${adjusting?'adjusting':''}">
     <div class="kicker">${flag(c.b.track)} ${t.country} &nbsp; / &nbsp; ${(sim.total/1000).toFixed(2)} km</div>
     <h1>${paused?'Race paused':t.name}</h1>
     ${locationInfo(t,c.b.track)}
     ${paused?`<p class="spec">Lap ${sim.lap} / ${c.b.laps} · ${time(sim.heat.time)} elapsed</p>`:
      `<div class="lapSelector"><span>Race length</span>${[1,2,3].map(n=>`<button data-laps="${n}" aria-pressed="${c.b.laps===n}">${n} lap${n>1?'s':''}</button>`).join('')}</div>`}
     ${paused||c.ev?'':`<div class="lapSelector fuelMode"><span>Fuel mass</span>${[1,10].map(n=>`<button data-fuel-scale="${n}" aria-pressed="${c.fuelScale===n}">${n}×</button>`).join('')}</div>
       <div class="fuelHint">${c.fuelScale===1?'Tank mass follows actual consumption.':'10× tank depletion. Heat and energy stay at 1×.'}</div>`}
     <div class="briefGoal"><b>${t.challenge} &nbsp;·&nbsp; ${c.target} s</b><p>${[t.goal,`Spend less than ${c.secondaryTarget} seconds off the asphalt.`,`Use less than ${c.secondaryTarget/1000} kJ of pump and fan work.`,`Spend less than ${c.secondaryTarget} seconds off the road.`][c.b.track]}</p></div>
     <div class="gridSpec"><b>${c.engine.name} <span>${c.torque} N·m</span></b>
      <small>${c.drive.name} · ${sim.mass.toFixed(1)} kg · ${c.ev?c.engine.kw+" kW":(c.fuel-Lab.tankDraw(c,sim.heat)).toFixed(1)+" kg fuel"}</small></div>
     <div class="guideKeys"><span><kbd>W</kbd> Throttle</span><span><kbd>S</kbd> Brake</span><span><kbd>A</kbd> <kbd>D</kbd> Steer</span></div>
     <div class="extraKeys"><span><kbd>Shift</kbd> Drift while turning</span>${c.hasBoost?`<span><kbd>E</kbd> N₂O · ${sim.boostLeft.toFixed(1)} s${paused?'':' / lap'}</span>`:''}</div>
     <button class="assist" data-race="assist" role="switch" aria-checked="${sim.assist}">Steering assist<span class="assistance">${sim.assist?'On':'Off'}</span><span class="switch"></span></button>
     <div class="startRow"><button class="primary" data-race="go">${paused?'Resume':'Drive'} ${icon('arrow',23)}</button>
       <button class="backBtn" data-race="${paused?'restart':'demo'}">${paused?'Restart':'Auto drive'}</button></div>
     <div class="briefFoot"><button data-page="garage">${icon('back',17)} Garage</button><button data-page="circuits">Change route</button></div>
   </div>
    <aside class="rivalList ${adjusting?'adjusting':''}"><header>${paused?'Race status':'Rivals'}<span>N₂O ${paused?'left':'/ lap'}</span></header>
    ${sim.rivals.slice().sort((a,b)=>b.s-a.s).map(r=>`<div><strong style="--team:${r.color}">${r.number}</strong><span>${r.name}<small>${r.c.engine.name}</small></span><b>${r.retired?'OUT':r.finished?'FIN':r.c.hasBoost?(paused?r.boostLeft.toFixed(1):r.c.boostSeconds)+' s':'—'}</b></div>`).join('')}</aside>`;
 }
 function sync(){
   $('autopilot').classList.toggle('engaged',sim.auto);
   $('autopilot').setAttribute('aria-pressed',sim.auto);
   $('autopilot').textContent=sim.auto?'Auto on':'Auto drive';
   document.querySelectorAll('[data-map]').forEach((el,i)=>{
     el.classList.toggle('engaged',i===throttleIndex);el.setAttribute('aria-pressed',i===throttleIndex);
   });
   sim.throttleMap=[.52,.77,1][throttleIndex];
   $('rPumpDuty').textContent=Math.round(sim.pump*100)+'%';
   $('rFanDuty').textContent=sim.c.b.fan?(sim.fan?'Fan on':'Fan off'):'No fan';
   $('rFlow').textContent=+(sim.c.pump.flow*sim.pump).toFixed(1)+' L/min';
 }
 function cooling(key){
   if(phase!=='running'&&phase!=='countdown')return;
   if(key==='pump')sim.pump=sim.pump===1 ? .6 : sim.pump===.6 ? .8 : 1;
   if(key==='fan'&&sim.c.b.fan)sim.fan=1-sim.fan;
   sync();
 }
 function paintHud(){
   const {s,v,c,heat:h,road,rivals,position}=sim,r=h.r;
   const lim=Lab.limit(c,h),rpm=Lab.revs(c,v),colors=lim.value>0?'#ff4d3e':lim.value>-8?'#ffbf56':'#80e7ca';
   if(c.compressor){
     $('spoolBar').style.width=(sim.spool*100)+'%';
     $('spoolPct').textContent=Math.round(sim.spool*100)+'%';
   }
   const drifting=sim.drift>.12;
   $('rDrift').classList.toggle('sliding',drifting);
   $('rDrift').setAttribute('aria-pressed',drifting);
   if(c.hasBoost){
     const active=sim.boost>0, empty=sim.boostLeft<1e-8, locked=lim.value>0;
     $('rBoost').classList.toggle('firing',active);
     $('rBoost').classList.toggle('locked',!active&&(locked||empty));
     $('rBoost').setAttribute('aria-pressed',active);
     $('reserve').textContent=sim.boostLeft.toFixed(1)+' s';
     $('nitrousBar').style.width=100*sim.boostLeft/c.boostSeconds+'%';
     $('boostStatus').textContent=active?'Boost':empty?'Empty':locked?'Too hot':'Ready';
   }
   $('lapCount').textContent='Lap '+sim.lap+' / '+c.b.laps;
   $('rFuel').textContent=c.ev?(h.electricJ/3.6e6).toFixed(2)+' kWh':(c.fuel-Lab.tankDraw(c,h)).toFixed(2)+' kg';
   if(!c.ev){
     const loss=Lab.tankDraw(c,h),left=1-loss/c.fuel;
     $('fuelPct').style.width=left*100+'%';
     $('fuelPct').classList.toggle('low',left<.2);
     $('massLost').textContent='−'+loss.toFixed(2)+' kg';
   }
   $('rMass').textContent=sim.mass.toFixed(1)+' kg';
   $('rWear').textContent=Math.round(sim.wear*100)+'%';
   $('rWear').style.color=sim.wear>.65?'#ffbf56':'';
   $('rBrake').textContent=Math.round(sim.rotor)+' °C';
   $('rBrake').style.color=sim.rotor>c.brakes.fade?'#ff715a':'';
   $('rPos').textContent=position;$('rTime').textContent=time(h.time);
   $('rGoal').textContent=[h.cut>0?'Power cut · '+h.cut.toFixed(1)+' s':'Target · No power cut',
     'Off road · '+sim.off.toFixed(1)+' / '+c.secondaryTarget+' s','Cooling · '+(h.aux/1000).toFixed(1)+' / '+c.secondaryTarget/1000+' kJ',
     'Off road · '+sim.off.toFixed(1)+' / '+c.secondaryTarget+' s'][c.b.track];
   $('rGoal').classList.toggle('missed',!Lab.score(c,h,sim.off).secondary);
   $('rProgress').style.width=100*Lab.clamp(s/sim.total,0,1)+'%';
   $('rpm').textContent=Math.round(rpm.rpm).toLocaleString('en-US')+' RPM';
   $('revs').textContent=(rpm.rpm/60).toFixed(1)+' rev/s';
   $('rRev').style.width=100*rpm.rpm/c.engine.rpm+'%';
   $('kph').textContent=Math.round(v*3.6);$('rGear').textContent=c.ev?'D':rpm.gear;
   $('shaft').textContent=Math.round(r.shaft).toLocaleString('en-US')+' W';
   // Keep the powerplant readout on the left. Highlight the limiting node
   // on the right when coolant or battery approaches a tighter limit.
   const node=lim.value>-9 ? lim.part:'Powerplant';
   const [component,temp,ceiling]=node==='Coolant'?['Coolant',h.water,98]:
     node==='Accumulator'?['Pack',h.cell,55]:[c.ev?'Motor':'Engine',h.hot,c.engine.limit];
   $('rHotLabel').textContent=component;
   $('rTemp').textContent=Math.round(temp)+' / '+ceiling+' °C';$('rTemp').style.color=colors;
   $('rTempBar').style.background=colors;$('rTempBar').style.width=Lab.clamp(temp/ceiling*100,0,100)+'%';
   $('rStress').hidden=h.danger<=0;
   $('rSeconds').textContent=h.danger.toFixed(1)+' / 3.0 s';
   $('rSeconds').style.color=lim.value<0?'#80e7ca':'#ff9067';
   $('rPlant').textContent=h.hot.toFixed(1)+'°';$('rWater').textContent=h.water.toFixed(1)+'°';
   if(c.bat){
     $('rCell').textContent=h.cell.toFixed(1)+'°';
     $('plateFlux').textContent=c.b.plate?(r.plate>0?'To loop ':'To pack ')+kw(Math.abs(r.plate))+' kW':'Air cooled';
   }
   $('qIn').textContent=kw(r.qIn)+' kW';$('qOut').textContent=kw(r.qOut)+' kW';
   $('rVelocity').textContent=r.velocity.toFixed(2)+' m/s';$('rAux').textContent=Math.round(r.parasitic)+' W';
   $('hotPipe').setAttribute('stroke',h.hot>c.engine.limit?'#ff2a1c':h.hot>70?'#ff9456':'#63cdee');
   $('impeller').setAttribute('transform','rotate('+(pumpAngle%360)+')');
   if(c.b.fan)$('fanRotor').setAttribute('transform','rotate('+(fanAngle%360)+')');
   $('livePipe').style.strokeDashoffset=-pipePhase;
   $('airflow').style.strokeDashoffset=-clock;
   [sim,...rivals].forEach((o,i)=>updateLiveMarker(road,o,i));
   const warning=lim.value>0, emergency=lim.value>7;
   $('tint').style.setProperty('--heat',sim.stress.toFixed(3));
   $('tint').classList.toggle('boosting',sim.boost>0);
   let tip='';
   if(emergency)tip=lim.part+' shutdown in '+Math.max(0,3-h.danger).toFixed(1)+' s';
   else if(warning)tip=lim.part+' hot · '+Math.round(lim.scale*100)+'% power';
   else if(sim.lastLapAt && h.time-sim.lastLapAt<2.6)tip='Lap '+(sim.lap-1)+' · '+time(sim.lapTimes[sim.lap-2])+(sim.lastRefill>.04?' · N₂O +'+sim.lastRefill.toFixed(1)+' s':'');
   else if(sim.grass)tip='Off road · steer '+(sim.u>0?'left':'right');
   else if(sim.rotor>c.brakes.fade+12)tip='Brake fade · lift early';
   else if(keys.drift && !drifting)tip=v<8.3?'Drift above 30 km/h':'Steer to drift';
   else if(sim.slip>.2)tip='Grip limit · lift';
   else if(v>sim.advice+1.5)tip='Brake · '+Math.round(sim.advice*3.6)+' km/h';
   else if(lim.value>-5)tip=lim.part+' hot · ease off';
   else if(sim.heat.time<5 && v<2&&!sim.auto)tip='Hold W or ↑ to accelerate';
   else if(drifting)tip='Drifting';
   else if(sim.boost>0)tip='Nitrous boost';
   else if(!sim.assist&&!sim.auto){
     const k=road.at(s+v*.62).k;
     if(Math.abs(k)>.005)tip=k>0?'Turn right →':'← Turn left';
   }
   $('rFlag').textContent=tip;$('rFlag').className=warning?'red':tip==='Nitrous boost'||tip.includes('N₂O')?'cyan':tip==='Drifting'?'amber':'';
 }
 function lights(cue){
   const box=$('rLights');
   if(cue===lastCue)return;
   lastCue=cue;
   box.hidden=!cue;
   $('overlay').classList.toggle('starting',!!cue);
   if(!cue)return;
   const go=cue==='GO',lit=go?3:4-Number(cue);
   box.className=go?'green':'';
   box.innerHTML=`<div class="lightStrip" aria-hidden="true">${[1,2,3].map(n=>`<i class="${n<=lit?'on':''}"></i>`).join('')}</div><b>${cue}</b>`;
   RaceAudio.cue(cue);
 }
 function go(auto){
   armSound();
   if(phase==='paused'){phase=elapsed<2.25?'countdown':'running';}
   else{
     phase='countdown';elapsed=0;acc=0;sim.auto=!!auto;autoUsed=!!auto;sync();
     lights('3');
   }
   $('raceMenu').hidden=true;$('overlay').classList.remove('veiled');
   $('race').focus({preventScroll:true});last=performance.now();
 }
 function pause(){
   if(phase==='paused'){go();return;}
   if(phase!=='running'&&phase!=='countdown')return;
   phase='paused';keys={};held.clear();soundStep(null);
   lights(null);menu(true);
 }
 function setKey(k,down){
   if(!sim||phase==='failure'||phase==='finish')return;
   if(k==='boost' && (!sim.c.hasBoost || !sim.boostLeft)){
     if(down && phase==='running')toast(sim.c.hasBoost?(sim.lap<sim.c.b.laps?'Nitrous refills next lap.':'Nitrous empty.'):'Nitrous is fitted to the flat-six, V12 and hybrid V8.');
     keys.boost=false;return;
   }
   keys[k]=down;
   if(down&&sim.auto){sim.auto=false;sync();}
   if(k==='gas'&&down&&phase==='grid')go(false);
 }
 function changeAuto(){
   sim.auto=!sim.auto;autoUsed=autoUsed||sim.auto;keys={};held.clear();sync();
 }
 function key(e){
   if(phase==='finish'){
     if(e.type==='keydown'&&!e.repeat&&['Enter','Space'].includes(e.code)){e.preventDefault();record();}
     return;
   }
   if(!sim || phase==='failure' || (e.type==='keydown' && (e.metaKey||e.ctrlKey||e.altKey)))return;
   const k=buttons[e.code],down=e.type==='keydown';
   if(k){
    if((k==='drift'||k==='boost') && phase!=='running'&&phase!=='countdown')return;
    if(e.code==='Space' && e.target.tagName==='BUTTON' && phase!=='running')return;
    e.preventDefault();if(e.repeat)return;
    if(down)held.add(e.code);else held.delete(e.code);
    if(phase!=='paused')setKey(k,Array.from(held).some(key=>buttons[key]===k));
   }else if(down&&!e.repeat){
    if(e.code==='KeyP'||e.code==='Escape'){uiSound(phase==='paused'?'back':'menu');pause();}
    if(['KeyT','KeyC','KeyF','Digit1','Digit2','Digit3'].includes(e.code))uiSound('button');
    if(e.code==='KeyT'&&phase==='running')changeAuto();
    if(e.code==='KeyC')cooling('pump');
    if(e.code==='KeyF')cooling('fan');
    if(e.code==='Enter'&&phase==='grid'&&e.target.tagName!=='BUTTON')go(false);
    if(['Digit1','Digit2','Digit3'].includes(e.code)){throttleIndex=Number(e.code.slice(-1))-1;sync();}
   }
 }
 function action(e){
   const btn=e.target.closest('button');if(!btn||!sim||phase==='failure')return;
   const d=btn.dataset;
   if(phase==='finish'){if(d.race==='results')record();return;}
   if((d.laps||d.fuelScale) && phase==='grid'){
     if(d.laps)b.laps=+d.laps;
     else b.fuelScale=+d.fuelScale;
     car=Lab.design(data,b);
     Object.assign(sim,R.start(car,sim.road),{assist:sim.assist});
     render();menu(false,true);soundIcon();return;
   }
   if(d.map!==undefined){throttleIndex=+d.map;sync();}
   switch(d.race){
     case 'pump':case 'fan':cooling(d.race);break;
     case 'go':go(false);break;
     case 'demo':go(true);break;
     case 'assist':sim.assist=!sim.assist;btn.setAttribute('aria-checked',sim.assist);btn.querySelector('.assistance').textContent=sim.assist?'On':'Off';break;
     case 'auto':changeAuto();break;
     case 'pause':pause();break;
     case 'restart':navigate('race');return;
   }
   if(phase==='running')$('race').focus({preventScroll:true});
 }
 function record(){
   const {c,heat,position,off}=sim;
   saveRun({id:'race-'+Date.now(),kind:'race',build:{...c.b},car:c,heat,position,off,
     auto:autoUsed,score:Lab.score(c,heat,off),length:sim.total,
     lapBoost:[...sim.lapBoost],lapTimes:[...sim.lapTimes],
     rivals:sim.rivals.map(r=>({name:r.name,color:r.color,engine:r.c.engine.name,drift:r.driftTime,
       boost:r.c.hasBoost?r.boostUsed:null,peak:r.heat.peak,finished:r.finished,retired:r.retired,distance:r.s})),
     contacts:sim.contacts,assist:sim.assist,wear:sim.wear,
     peakBrake:sim.peakBrake,driftTime:sim.driftTime,boostUsed:sim.boostUsed,boostAdded:sim.boostAdded,boostLeft:sim.boostLeft,spool:sim.spool});
 }
 function finish(){
   phase='finish';finishTime=0;keys={};held.clear();soundStep(null);
   const {c,heat,position,off}=sim,won=position===1,goal=Lab.score(c,heat,off).success;
   const pane=$('victory');
   pane.innerHTML=`<div class="finishTitle">
     <div class="finishBand"><i></i><span>${flag(c.b.track)} ${c.track.name}</span><i></i></div>
     <h2>${won?'Victory':'Finish'}<b>P${position}</b></h2>
     <div class="finishReadout"><strong>${time(heat.time)}</strong>
       <span class="${goal?'met':''}">${goal?icon('check',16):icon('flag',16)} ${goal?'Mission passed':'Mission missed'}</span></div>
     </div>
     <button data-race="results">Race debrief ${icon('arrow',19)}</button>`;
   $('overlay').classList.add('finished');pane.hidden=false;
   $('race').focus({preventScroll:true});
   RaceAudio.cue('finish');
 }
 function rollOut(dt){
   // A slow-motion shot. Coasting is strictly visual, leaving lap splits,
   // competitors, temperatures and the audited race clock at the line.
   finishTime+=dt;
   const reduced=GameMotion.matches;
   if(finishTime>=(reduced?1.4:2.85)){record();return false;}
   if(!reduced){
     const ease=Math.min(1,finishTime/2.85),tau=finishTime*(.36-.11*ease);
     function coast(o){
       const v=o.v*(1-.25*tau);
       return {...o,s:o.s+o.v*tau*(1-.125*tau),v,du:o.du*(1-ease),accel:0,
         steer:o.steer*(1-ease),drift:o.drift*(1-ease),boost:0,brake:0,throttle:0};
     }
     World.raceFrame({...coast(sim),rivals:sim.rivals.map(coast),finishShot:ease},dt*(.36-.22*ease));
   }
   return true;
 }
 function burnout(){
   phase='failure';held.clear();keys={};sim.boost=0;
   const {heat:h,c}=sim;
   const [name,reading,limit]=h.reason==='Coolant'?['Coolant',h.water,98]:
     h.reason==='Accumulator'?['Accumulator',h.cell,55]:[c.ev?'Motor':'Engine',h.hot,c.engine.limit];
   $('endCause').textContent=name+' failure';
   $('finalLimit').textContent=reading.toFixed(1)+' °C  /  '+limit+' °C limit';
   $('tint').classList.remove('boosting');
   $('wreck').hidden=false;
   $('overlay').classList.add('failed');
   RaceAudio.cue('burst');
 }
 function animate(now){
   if(!sim)return;
   const dt=Lab.clamp((now-last)/1000,0,.25);last=now;
   if(phase==='finish'){
     if(rollOut(dt))frame=requestAnimationFrame(animate);
     return;
   }
   if(phase==='failure'){
     // Physics and the recorded race clock stop at failure. Only the short
     // effects sequence advances before we open the engineering debrief.
     sim.burst=Math.min(2.8,sim.burst+Math.min(dt,.1));
     World.raceFrame(sim,dt);
     if(sim.burst>=2.8){record();return;}
   }
   if(phase==='countdown'){
     elapsed+=dt;
     const cue=elapsed>=2.25?'GO':String(3-Math.floor(elapsed/.75));
     lights(cue);
     sim.gridCamera=Math.max(0,1-elapsed/2.25);
     if(cue==='GO')phase='running';
     else World.raceFrame(sim,dt);
   }
   if(phase==='running'){
     acc+=dt;
     while(acc>=1/60&&!sim.end){
       const lap=sim.lap;
       R.tick(sim,keys,1/60);acc-=1/60;
       if(sim.lap!==lap && sim.lastRefill>0){
         uiSound('refill');
         if(!GameMotion.matches)
           $('rBoost').animate([{boxShadow:'0 0 25px #59d6ff',backgroundColor:'#1773a3'},{boxShadow:'0 0 0 transparent'}],{duration:950});
       }
       clock+=sim.heat.r.volume*15/60;
       pumpAngle+=sim.heat.r.pumpRPM*.105/60;fanAngle+=sim.heat.r.fanRPM*.115/60;
       pipePhase+=sim.heat.r.velocity*17/60;
     }
     World.raceFrame(sim,dt);
     soundStep(sim);
     if(now-lastPaint>40||sim.end){paintHud();lastPaint=now;}
     if(sim.heat.time>.72)lights(null);
     if(sim.end){
       if(sim.burst!==null)burnout();
       else if(sim.heat.failed){RaceAudio.cue('fail');record();return;}
       else finish();
     }
   }
   frame=requestAnimationFrame(animate);
 }
 function blur(){
   keys={};held?.clear();
   if(sim&&(phase==='running'||phase==='countdown'))pause();
 }
 function open(state){
   pumpAngle=fanAngle=pipePhase=0;lastCue=null;
   sim=state;phase='grid';keys={};held=new Set();elapsed=acc=clock=lastPaint=0;throttleIndex=2;autoUsed=false;
   render();menu();last=performance.now();
   window.addEventListener('keydown',key);window.addEventListener('keyup',key);window.addEventListener('blur',blur);
   $('race').addEventListener('click',action);
   frame=requestAnimationFrame(animate);
 }
 function close(){
   cancelAnimationFrame(frame);window.removeEventListener('keydown',key);window.removeEventListener('keyup',key);
   window.removeEventListener('blur',blur);$('race').removeEventListener('click',action);
   $('overlay').classList.remove('failed','finished','starting');$('overlay').replaceChildren();$('raceMenu').replaceChildren();sim=null;
   World.hide();
 }
 return {open,close};
})();

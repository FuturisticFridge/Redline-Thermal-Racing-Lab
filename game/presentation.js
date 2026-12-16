// Follow the device until the player makes an explicit in-game choice.
// Embedded browsers may request reduced motion even on a gaming PC.
const GameMotion=(()=>{
 const system=matchMedia('(prefers-reduced-motion: reduce)');
 const preference=new EventTarget(),key='redline-motion';
 let enabled=null;
 try{
   const value=localStorage.getItem(key);
   if(value==='on'||value==='off')enabled=value==='on';
 }catch{} // Storage can be disabled in embedded browsers.
 function refresh(){
   const on=enabled??!system.matches;
   preference.matches=!on;
   document.documentElement.classList.toggle('motion',on);
   const button=document.getElementById('motion');
   button.setAttribute('aria-checked',String(on));
   button.title='Toggle installation animations, camera moves and menu effects';
   button.innerHTML=icon('orbit',17)+' Motion '+(on?'on':'off');
   preference.dispatchEvent(new Event('change'));
 }
 document.getElementById('motion').onclick=()=>{
   enabled=preference.matches;
   try{localStorage.setItem(key,enabled?'on':'off');}catch{}
   refresh();
   Presentation.clearInstall();
 };
 system.addEventListener?.('change',()=>{if(enabled===null)refresh();});
 refresh();
 return preference;
})();

/* Visual feedback only. Race timing and the heat balance run in the solver. */
const Presentation=(()=>{
 const quiet=GameMotion;
 const parts={engine:'Power plant',drive:'Drivetrain',body:'Chassis',front:'Front wing',rear:'Rear wing',
   tires:'Tires',diff:'Differential',brakes:'Brakes',pump:'Pump',tank:'Reservoir',rad:'Radiator',fan:'Fan',plate:'Cold plate'};
 let timers=[],previous=null,selectedRoute=null,routeTimer=0;
 function clearInstall(){
   for(const id of timers)clearTimeout(id);
   timers=[];previous=null;
   $('stage').classList.remove('working');
   $('installStrip').hidden=true;
 }
 function delta(amount,label){
   const sign=amount>0?'+':amount<0?'−':'';
   return sign+(label==='cost'?money(Math.abs(amount)):Math.abs(amount).toFixed(1)+' kg');
 }
 function install(k,oldCar,newCar,delay,undo){
   clearInstall();
   const host=$('installStrip'),mount=newCar[k];
   const removed=(k==='fan'||k==='plate')&&!newCar.b[k];
   if(!undo)previous={k,value:oldCar.b[k],plate:oldCar.b.plate};
   const duration=quiet.matches?0:delay*1000+(k==='engine'?1240:k==='front'||k==='rear'?1460:1060);
   const title=k==='tank'?mount.litres+' L':k==='pump'?mount.flow+' L/min':mount.name;
   const price=newCar.cost-oldCar.cost, mass=Math.round((newCar.mass-oldCar.mass)*10)/10;
   host.innerHTML=`<div class="socket">${icon('reset',20)}</div><div class="fitting"><small></small>
    <b>${title}</b></div><div class="fitDelta"><span>${delta(price,'cost')}</span><span>${delta(mass,'mass')}</span></div>
    ${undo?'':'<button data-action="undo" title="Restore the previous part">Undo</button>'}
    <div class="fitBar"><i></i></div>`;
   const status=host.querySelector('small');
   const say=action=>status.textContent=action+' · '+parts[k];
   function seated(){
     host.classList.add('seated');
     host.querySelector('.socket').innerHTML=icon('check',20);
     say(undo?'Restored':removed?'Removed':'Installed');
   }
   host.classList.remove('seated');
   host.style.setProperty('--install-time',duration+'ms');
   host.hidden=false;$('stage').classList.add('working');
   if(duration){
     say(removed?'Removing':'Changing');
     if(!removed)timers.push(setTimeout(()=>say('Fitting'),delay*1000+500));
     timers.push(setTimeout(seated,duration));
   }else seated();
   timers.push(setTimeout(clearInstall,duration+3200));
 }
 function undo(){
   if(!previous||page!=='garage')return;
   const {k,value,plate}=previous;
   if(k==='engine')b.plate=plate;
   pick(k,value,true);
 }
 function stats(before,after){
   if(quiet.matches||!before)return;
   const indices=[before.engine.kw!==after.engine.kw,before.mass!==after.mass,
     before.engine!==after.engine||before.pump!==after.pump,before.pump!==after.pump];
   const ratio=x=>Math.min(100,x.cost/x.budget*100);
   $('money').querySelector('.bar i').animate([{width:ratio(before)+'%'},{width:ratio(after)+'%'}],{duration:420,easing:'ease-out'});
   $('stats').querySelectorAll('b').forEach((el,i)=>{
     if(indices[i])el.animate([{color:'#ffbe72',translate:'0 4px'},{color:'#fff',translate:'0 0'}],{duration:670,easing:'ease-out'});
   });
 }
 const distance=i=>(roads[i].length/1000).toFixed(2)+' km';
 function routePage(){
   selectedRoute=null;
   const host=$('circuits');
   host.innerHTML=`<div class="atlas">
     <header class="atlasHead"><div><div class="kicker">World series</div><h1>Select route</h1></div>
       <button class="backBtn" data-page="garage">${icon('back')} Garage</button></header>
     <div class="atlasGrid">
       <div class="routeFocus" id="routeFocus"></div>
       <div class="routeOptions" aria-label="Available routes">${data.tracks.map((t,i)=>`
       <button class="routeOption art${i}" data-track="${i}" aria-pressed="${b.track===i}">
         <span class="routePhoto">${trackMap(roads[i])}</span>
         <span class="routeDetails"><span>${flag(i)} ${t.country} <em></em> ${distance(i)}</span><b>${t.name}</b>
         <span class="miniClimate">${icon(weather[i],16)} ${t.temp} °C <em></em> ${t.rh}% RH <em></em> ${t.road}</span>
         <span class="mobileMission">${t.challenge} · ${t.target} s<br>${t.goal}</span></span>
         <span class="routeTick">${i===b.track?icon('check',17):icon('next',17)}</span>
       </button>`).join('')}</div>
     </div></div>`;
   for(const el of host.querySelectorAll('[data-track]')){
     const index=+el.dataset.track;
     el.onpointerenter=e=>{if(e.pointerType==='mouse')preview(index,true);};
     el.onfocus=()=>preview(index,true);
     el.onkeydown=e=>{
       if(!['ArrowUp','ArrowDown','ArrowRight','ArrowLeft'].includes(e.key))return;
       e.preventDefault();
       const offset=['ArrowDown','ArrowRight'].includes(e.key)?1:-1;
       host.querySelector(`[data-track="${(index+offset+data.tracks.length)%data.tracks.length}"]`).focus();
     };
   }
   preview(b.track,false);
 }
 function preview(i,play){
   if(selectedRoute===i||routeTimer)return;
   const t=data.tracks[i];
   if(play&&matchMedia('(min-width:841px)').matches)uiSound('nav');
   selectedRoute=i;
   for(const el of $('circuits').querySelectorAll('[data-track]'))el.classList.toggle('highlight',+el.dataset.track===i);
   $('routeFocus').innerHTML=`<div class="panorama art${i}">
     <div class="routeSky"></div>
     <div class="mapLabel">${flag(i)} ${t.country} <em></em> ${distance(i)}</div>
     <div class="mapPlot">${trackMap(roads[i])}</div>
     <div class="mapCaption"><h2>${t.name}</h2>${locationInfo(t,i)}</div>
    </div><div class="routeMission">
     <div><div class="kicker">Mission &nbsp;/&nbsp; per lap</div><h3>${t.challenge}<span>${t.target} s</span></h3>
       <p>${t.goal}</p></div>
     <button class="primary" data-choose="${i}">Use route ${icon('arrow',21)}</button></div>`;
 }
 function closeRoute(){
   clearTimeout(routeTimer);routeTimer=0;selectedRoute=null;
   $('circuits').classList.remove('depart');
 }
 function chooseRoute(i){
   if(routeTimer||page!=='circuits')return;
   preview(i,false);
   uiSound('map',i);
   const host=$('circuits');
   host.classList.add('depart');
   function arrive(){
     if(page!=='circuits')return;
     b.track=i;navigate('garage');
     $('location').classList.remove('routed');void $('location').offsetWidth;$('location').classList.add('routed');
   }
   if(quiet.matches)arrive();
   else routeTimer=setTimeout(arrive,465);
 }
 return {clearInstall,install,undo,stats,routePage,closeRoute,chooseRoute};
})();

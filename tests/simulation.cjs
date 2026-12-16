/* Repeatable, headless tests of the same solver used by the game. */
const assert = require("node:assert/strict");
const fs = require("node:fs");
const m = require("../game/model.js");
const race = require("../game/race.js");
const catalog = JSON.parse(fs.readFileSync(0,"utf8"));
const builds = change => m.design(catalog,{...m.defaultBuild(),level:0,...change});
const roads = catalog.tracks.map(t=>race.circuit(t));
const out = [];
const dt = 1/60;
function near(value,expected,tolerance=1e-8) {
  assert(Math.abs(value-expected)<tolerance,`${value} differs from ${expected}`);
}
function log(c,h,kind,state,rival=false) {
  const {hot,water,cell,heat,time,work,aux,peak,fuelUsed,electricJ}=h;
  assert(Math.abs(heat-h.out-m.stored(c,h)) < .001);
  const input=work/c.engine.eta+(c.ev?0:2400*time);
  const fuelShare=c.ev?0:c.bat?0.77:1;
  assert(Math.abs(fuelUsed*43e6-input*fuelShare)<.001);
  assert(Math.abs(electricJ-input*(1-fuelShare))<.001);
  assert(rival || h.history.length>0);
  assert(h.history.every((row,i,rows)=>row.length===18 && row.every(Number.isFinite) &&
    (!i || (row[0]>rows[i-1][0] && row[16]>=rows[i-1][16] && row[17]>=rows[i-1][17]))));
  const tankDraw=kind==='race'?m.tankDraw(c,h):0;
  const finishMass=kind==='race'?state.mass:c.mass;
  near(tankDraw,kind==='race'?Math.min(c.fuel,fuelUsed*c.b.fuelScale):0);
  near(finishMass,c.mass-tankDraw);
  out.push({kind,id:"sample-"+out.length,build:c.b,hot,water,cell,heat,out:h.out,time,
    work,aux,peak,cut:h.cut,failed:h.failed,fuelUsed,electricJ,gridMass:c.mass,cost:c.cost,
    tankDraw,finishMass,rival});
}
function bench(c,v,load,step=dt) {
  const s=m.begin(c);
  for(let i=0;i<Math.round(60/step)&&!s.failed;i++) m.bench(c,s,step,v,load);
  return s;
}
for(let engine=0;engine<6;engine++)for(let track=0;track<4;track++)for(let kit of [0,2]){
  const c=builds({track,engine,pump:kit,tank:kit,rad:kit,fan:kit/2,plate:engine>=3?kit/2:0});
  const s=bench(c,12.5,1);
  assert(s.time<=60.001 && s.time>0);
  if(s.failed)assert(s.cut>=3-1e-8 && s.danger>=3-1e-8);
  log(c,s,'bench');
}
const c=builds({});
assert.equal(m.defaultBuild().fuelScale,10);
assert.equal(builds({engine:5}).torque,825);
// A fixed load below derating isolates ram air. At higher loads the thermal
// controller changes actual power, so a fixed throttle may give unequal heat.
const low=bench(c,45/3.6,.35), high=bench(c,207/3.6,.35);
const half=bench(c,45/3.6,.35,dt/2);
assert(Math.abs(low.peak-half.peak)<.05);
assert(low.cut===0 && high.cut===0);
assert(Math.abs(low.heat-high.heat)<.001 && high.out>low.out && low.peak>high.peak);
const limited=bench(c,45/3.6,.45),clear=bench(c,207/3.6,.45);
assert(limited.cut>0 && clear.cut===0 && limited.work<clear.work);
for(const sample of [low,high,limited,clear])log(c,sample,'bench');
assert.equal(m.aux(c,.5,0),c.pump.watts/8);
assert.equal(m.effectiveness(2,2,2),.5);
assert(m.rates(c,low,20,50000).rad>m.rates(c,low,5,50000).rad);
assert(m.rates(c,low,20,50000).gen<m.rates(c,low,20,150000).gen);
assert(m.rates(c,low,0,0,1,1).rad>m.rates(c,low,0,0,1,0).rad);
assert(m.rates(builds({front:2}),low,42,50000).rad<m.rates(c,low,42,50000).rad);
assert(m.grip(builds({front:2,rear:2}),52)>m.grip(c,52));
assert(m.grip(builds({track:3}),20)<m.grip(c,20));
assert(builds({body:2}).mass<c.mass && builds({body:2}).cost>c.cost);
assert(builds({tank:2}).coolant>c.coolant);
const ev=builds({engine:4,plate:1});
assert(m.rates(ev,{...low,cell:25},10,0).plate<0);
assert(m.rates(ev,{...low,cell:95},10,0).plate>0);
assert.equal(builds({engine:0,plate:1}).b.plate,0);
assert(Math.abs(m.limit(c,{...low,hot:c.engine.limit+5}).scale-.65)<1e-10);
assert.equal(m.limit(c,{...low,hot:c.engine.limit+20}).scale,.20);
assert.equal(m.limit(c,{...low,water:99}).part,'Coolant');
assert.equal(m.limit(ev,{...m.begin(ev),cell:56}).part,'Accumulator');

// Hold each temperature excess independently to test the protection timer.
const stress=m.begin(c);
function hold(excess,ticks) {
  for(let i=0;i<ticks;i++) {
    stress.hot=c.engine.limit+excess;
    m.bench(c,stress,dt,30,.5);
  }
}
hold(9,120);assert(Math.abs(stress.danger-2)<1e-8);
hold(4,45);assert(Math.abs(stress.danger-2)<1e-8);
hold(-2,60);assert(Math.abs(stress.danger-1.4)<1e-8);
hold(9,95);assert(!stress.failed);
hold(9,1);assert(stress.failed && stress.reason==='Powerplant');

// Surface, tire wear, load sensitivity and differential settings.
for(let track=0;track<4;track++){
  const wet=m.grip(builds({track,tires:2}),30);
  const soft=m.grip(builds({track,tires:0}),30);
  assert([1,3].includes(track)?wet>soft:soft>wet);
}
assert(m.grip(c,30,{wear:1})<m.grip(c,30,{wear:0}));
assert(m.grip(c,30,{mass:c.mass+120})<m.grip(c,30));
assert(m.grip(builds({diff:2}),30)<m.grip(builds({diff:0}),30));
function sample(car,v,brake,rotor,turn=0) {
  const st={mass:car.mass,slip:0,wear:0,rotor,peakBrake:rotor}, h=m.begin(car);
  st.v=m.dynamics(car,h,v,1-brake,brake,turn,false,dt,1,1,st);
  return st;
}
const launch=sample(c,3,0,30);
assert(launch.v>sample({...c,torque:c.torque*.2},3,0,30).v);
assert(launch.mass<c.mass && launch.wear>0);
assert.equal(sample(ev,3,0,30).mass,ev.mass);
// Use a warm engine and high grip to isolate the hybrid's torque ceiling at
// low speed. At high speed the same engine must respect its power rating.
{
  const v8=builds({engine:5,body:0,drive:2,tires:0});
  function shaftAt(speed,excess) {
    const h=m.begin(v8);
    h.hot=v8.engine.limit+excess;
    m.dynamics(v8,h,speed,1,0,0,false,dt);
    return h.r.shaft;
  }
  const speed=3, rise=.78+.22*speed/19, derate=1-.07*3;
  near(shaftAt(speed,3)-m.aux(v8),825*v8.engine.ratio*rise*derate*speed/.345);
  near(shaftAt(55,0),360000);
}
const brakes=builds({brakes:0}), carbon=builds({brakes:2});
const normal=sample(brakes,45,1,100),faded=sample(brakes,45,1,brakes.brakes.fade+180);
assert(normal.peakBrake>100 && faded.brakeFactor<normal.brakeFactor && faded.v>normal.v);
assert(sample(carbon,45,1,10).brakeFactor<sample(carbon,45,1,200).brakeFactor);

// Isolated standing start followed by a full stop on the dry straight.
function sprint(options) {
  const st=race.start(builds(options),roads[0]);
  st.rivals=[];
  function reach(speed){
    while(st.v*3.6<speed && st.heat.time<12)race.tick(st,{gas:true},dt);
    assert(st.v*3.6>=speed);
    return st.heat.time;
  }
  const launch=reach(60),fast=reach(150);
  const line=st.s;
  while(st.v>0 && st.heat.time<20)race.tick(st,{brake:true},dt);
  assert.equal(st.v,0);
  return {launch,fast,stop:st.s-line};
}
for(const pair of [[0,3],[1,4]]){
  const [gas,motor]=pair;
  assert(catalog.engine[motor].torque>catalog.engine[gas].torque);
  assert(sprint({engine:motor}).launch<sprint({engine:gas}).launch);
}
const steel=sprint({body:0}),light=sprint({body:2});
assert(steel.stop>light.stop+3 && steel.fast>light.fast+.4);

// Isolate powertrain transients from traffic and cornering on a long straight.
// These use the production race tick, including keyboard input gates.
function straight(spec,v=55) {
  const st=race.start(builds(spec),{length:2000,at:()=>({k:0})});
  st.rivals=[];st.v=v;st.u=0;
  return st;
}
function holdKeys(st,keys,ticks=1) {
  for(let i=0;i<ticks;i++) race.tick(st,keys,dt);
  return st;
}
// Changing the demonstration payload changes the launch mass and acceleration.
// A single step at identical speed and throttle isolates the energy rates from
// the different trajectories that follow. EVs have no liquid fuel payload.
for(const fuelScale of [null,0,2,1.1,true,'10'])assert.throws(()=>builds({fuelScale}),RangeError);
for(let engine=0;engine<6;engine++){
  const [real,demo]=[1,10].map(fuelScale=>holdKeys(straight({engine,fuelScale}),{gas:true}));
  const ev=engine===3||engine===4;
  near(demo.c.mass-real.c.mass,ev?0:13.5);
  for(const k of ['electricJ','fuelUsed','work','heat','out','hot','water','cell']){
    near(real.heat[k],demo.heat[k]);
  }
  near(real.c.mass-real.mass,real.heat.fuelUsed);
  near(demo.c.mass-demo.mass,demo.heat.fuelUsed*10);
  near(m.tankDraw(demo.c,demo.heat),demo.c.mass-demo.mass);
  near(m.tankDraw(demo.c,{fuelUsed:1e4}),demo.c.fuel);
  if(ev)assert(real.v===demo.v && demo.heat.fuelUsed===0);
  else assert(real.v>demo.v && demo.mass>real.mass && demo.heat.fuelUsed>0);
}
const compressorTests=[];
for(const [engine,rise,fall,min] of [[1,.14,.085,.78],[2,.83,.42,.62]]) {
  const st=straight({engine});
  assert.equal(st.c.pickup,rise);
  holdKeys(st,{gas:true},12);
  const loaded=st.spool,expected=1-Math.exp(-.2/rise);
  assert(Math.abs(loaded-expected)<1e-9);
  assert(Math.abs(st.heat.r.shaft/st.c.maxP-(min+(1-min)*expected))<1e-9);
  holdKeys(st,{},6);
  assert(Math.abs(st.spool-loaded*Math.exp(-.1/fall))<1e-9);
  compressorTests.push({engine,loaded,lifted:st.spool});
}
const boostTests=[],capacity=[0,4,8,0,0,8];
function checkBottle(st) {
  const seconds=capacity[st.c.b.engine];
  assert(st.boostLeft>=0 && st.boostLeft<=seconds);
  assert(st.boostUsed>=0 && st.boostUsed<=st.lap*seconds+1e-8);
  assert(st.boostAdded>=0 && st.boostAdded<=(st.lap-1)*seconds+1e-8);
  near(st.boostUsed+st.boostLeft,seconds+st.boostAdded);
}
for(let engine=0;engine<6;engine++){
  const spec={engine,laps:3,front:0,pump:2,tank:2,rad:2};
  const seconds=capacity[engine];
  const st=straight(spec);
  assert.equal(st.c.hasBoost,seconds>0);
  assert.equal(st.c.boostSeconds,seconds);
  assert.equal(st.boostLeft,seconds);
  assert.deepEqual([st.boostAdded,st.boostUsed,st.lastRefill],[0,0,0]);
  if(!seconds) {
    st.s=st.road.length-.01;
    holdKeys(st,{boost:true});
    assert(st.boost===0&&st.throttle===0&&st.lap===2&&st.lastRefill===0);
    checkBottle(st);
    continue;
  }
  // One second of spray, a lift, then hold E across a partial refill.
  const plain=holdKeys(straight(spec),{gas:true},60);
  holdKeys(st,{boost:true},60);
  assert(st.throttle===1 && st.boost===1);
  near(st.boostUsed,1);near(st.boostLeft,seconds-1);
  assert(st.v>plain.v && st.heat.heat>plain.heat.heat && st.heat.fuelUsed>plain.heat.fuelUsed);
  assert(Math.abs(st.heat.work/plain.heat.work-1.35)<1e-7);
  assert(Math.abs(st.heat.heat-st.heat.out-m.stored(st.c,st.heat))<.001);
  assert(Math.abs(st.heat.work/st.c.engine.eta+2400*st.heat.time-
    st.heat.fuelUsed*43e6-st.heat.electricJ)<.001);
  const result={engine,seconds,plain:plain.v,boosted:st.v,workRatio:st.heat.work/plain.heat.work};
  const saved=st.boostLeft;
  holdKeys(st,{},10);
  assert(st.boost===0&&st.boostLeft===saved);
  st.s=st.road.length-.01;
  holdKeys(st,{boost:true});
  assert(st.lap===2 && st.boost===1 && st.boostLeft===seconds);
  near(st.lastRefill,1+dt);near(st.boostAdded,1+dt);near(st.boostUsed,1+dt);
  result.partial=st.lastRefill;
  checkBottle(st);
  holdKeys(st,{boost:true},seconds*60);
  assert(st.lap===2 && st.boostLeft===0 && !st.end);
  checkBottle(st);
  holdKeys(st,{boost:true});
  assert(st.boost===0&&st.boostLeft===0&&st.throttle===0);
  // Empty on the second crossing, then finish while spraying. The final
  // line ends the race without creating another reserve.
  st.s=2*st.road.length-.01;
  holdKeys(st,{boost:true});
  assert(st.lap===3 && st.boostLeft===seconds && st.boost===0);
  near(st.lastRefill,seconds);near(st.boostAdded,1+dt+seconds);
  st.s=3*st.road.length-.01;
  holdKeys(st,{boost:true});
  assert(st.end && !st.heat.failed && st.lap===3);
  near(st.boostUsed,1+2*dt+seconds);near(st.boostLeft,seconds-dt);
  near(st.lastRefill,seconds);near(st.boostAdded,1+dt+seconds);
  checkBottle(st);
  boostTests.push({...result,used:st.boostUsed,added:st.boostAdded,left:st.boostLeft});
  const last=straight(spec);
  last.boostLeft=dt/3;last.boostUsed=seconds-last.boostLeft;
  holdKeys(last,{boost:true});
  near(last.boost,1/3);near(last.boostUsed,seconds);checkBottle(last);
  // Braking, automatic driving, and thermal derating cannot use the bottle.
  const locked=straight(spec);
  holdKeys(locked,{boost:true,brake:true});
  assert(locked.boost===0&&locked.boostLeft===seconds);
  locked.auto=true;locked.s=locked.road.length-.01;
  holdKeys(locked,{boost:true});
  assert(locked.boost===0&&locked.boostLeft===seconds&&locked.boostUsed===0);
  assert(locked.lap===2 && locked.lastRefill===0 && locked.boostAdded===0);
  const limits={hot:locked.c.engine.limit,water:98};
  if(locked.c.bat)limits.cell=55;
  for(const [node,limit] of Object.entries(limits)) {
    const hot=straight(spec);
    hot.heat[node]=limit+1;holdKeys(hot,{boost:true});
    assert(hot.boost===0&&hot.boostLeft===seconds&&hot.boostUsed===0);
    hot.heat[node]=limit;holdKeys(hot,{boost:true});
    assert(hot.boost===1);near(hot.boostUsed,dt);checkBottle(hot);
  }
  // On snow, available grip caps force. Excess spin still draws shaft power.
  const snow={...spec,track:3,tires:0};
  const free=holdKeys(straight(snow,19),{gas:true});
  const spinning=holdKeys(straight(snow,19),{boost:true});
  assert(Math.abs(spinning.v-free.v)<1e-8 && spinning.heat.work>free.heat.work);
}
const driftTests=[];
for(const drive of [0,1,2]){
  const clean=holdKeys(straight({drive},30),{left:true},45);
  const slide=holdKeys(straight({drive},30),{left:true,drift:true},45);
  assert(slide.driftSide===-1 && slide.driftTime>0 && clean.driftTime===0);
  assert(slide.v<clean.v && slide.wear>clean.wear);
  driftTests.push({drive,intensity:slide.drift,wear:slide.wear/clean.wear});
  holdKeys(slide,{right:true,drift:true},6);
  assert(slide.drift<driftTests[drive].intensity);
  holdKeys(slide,{},100);
  assert(slide.drift===0&&slide.driftSide===0);
}
const noDrift={right:true,drift:true};
assert.equal(holdKeys(straight({},8),noDrift,30).drift,0);
assert.equal(holdKeys(straight({},30),{drift:true},30).drift,0);
assert.equal(holdKeys(Object.assign(straight({},30),{auto:true}),noDrift,30).drift,0);
const curve=straight({},30);
curve.road.at=()=>({k:.01});
assert(holdKeys(curve,{drift:true},20).driftTime>0);
// Driver steering and Auto are separate. On the same bend, the unassisted
// car runs wide with the wheel straight; the assisted car tracks the road.
const bend=assist=>{
  const st=straight({},30);
  assert.equal(st.assist,false);assert.equal(st.auto,false);
  st.assist=assist;st.road.at=()=>({k:.01});
  holdKeys(st,{},60);
  assert.equal(st.auto,false);assert.equal(st.throttle,0);
  return st;
};
const freeLine=bend(false),aidedLine=bend(true);
assert(freeLine.u<-1 && Math.abs(aidedLine.u)<.1);
const automated=race.start(c,roads[0],true);
assert(automated.auto && !automated.assist);
holdKeys(automated,{},15);
assert(automated.v>0 && !automated.assist);
automated.auto=false;
holdKeys(automated,{});
assert(!automated.assist && automated.throttle===0);

// Mission limits accumulate across laps. Exactly at a strict limit is a miss.
for(const laps of [0,4,5,1.5,true,"2"])assert.throws(()=>builds({laps}),RangeError);
for(const laps of [1,2,3])for(let track=0;track<4;track++) {
  const car=builds({track,laps}), heat=m.begin(car);
  assert.equal(car.target,car.track.target*laps);
  assert.equal(car.secondaryTarget,[0,4,60000,3][track]*laps);
  assert.equal(car.fuel,2+15*laps);
  assert.equal(builds({laps,fuelScale:1}).fuel,2+1.5*laps);
  assert.equal(builds({laps,engine:3}).fuel,0);
  heat.time=car.target;
  assert(m.score(car,heat,0).success);
  heat.time+=dt;assert(!m.score(car,heat,0).onTime);
  heat.time-=dt;
  if(track===0)heat.cut=dt;
  if(track===2)heat.aux=car.secondaryTarget;
  assert(!m.score(car,heat,car.secondaryTarget).secondary);
}
function lap(spec,auto,control) {
  const car=builds(spec),road=roads[car.b.track],st=race.start(car,road,auto);
  assert.equal(st.rivals.length,3);
  assert.equal(st.total,road.length*car.b.laps);
  for(let i=0;i<60*165*car.b.laps&&!st.end;i++){
    if(control)control(st,i);
    race.tick(st,{gas:true},dt);
  }
  assert(st.end);
  assert(st.position>=1&&st.position<=4);
  assert(st.rivals.every(r=>r.s>0));
  assert(st.wear>0&&st.wear<=1&&st.peakBrake>=car.track.temp);
  near(st.mass,car.mass-m.tankDraw(car,st.heat));
  assert(st.lapTimes.every(t=>t>0));
  if(!st.heat.failed) {
    assert.equal(st.lapTimes.length,car.b.laps);
    assert.equal(st.lap,car.b.laps);
    assert.equal(st.s,st.total);
    assert(Math.abs(st.lapTimes.reduce((a,b)=>a+b,0)-st.heat.time)<1e-6);
  } else assert(st.lapTimes.length<car.b.laps);
  log(car,st.heat,'race',st);
  return st;
}
// Every event must have a viable setup at all three race distances.
for(let track=0;track<4;track++) for(const laps of [1,2,3]){
  const spec={track,laps,tires:track%2?2:1,rad:2,pump:2,engine:track===2?3:1,fan:0};
  const st=lap(spec,true,track===2?s=>{s.pump=.8;}:null);
  assert(m.score(st.c,st.heat,st.off).success,JSON.stringify({track,laps,time:st.heat.time,
    reason:st.heat.reason,off:st.off,cut:st.heat.cut,aux:st.heat.aux}));
}
const baseline=lap({track:0},true);
const unity=lap({track:0,fuelScale:1},true);
assert(baseline.heat.time<=baseline.c.target && !baseline.heat.failed);
assert(!unity.heat.failed && unity.mass<baseline.mass);
near(unity.c.mass-unity.mass,unity.heat.fuelUsed);
near(baseline.c.mass-baseline.mass,10*baseline.heat.fuelUsed);
const hybrid=lap({track:3,engine:5,tires:2,laps:3},true);
assert(hybrid.heat.fuelUsed>0 && hybrid.heat.electricJ>0 && hybrid.lapTimes.length===3);
const normalCooling=lap({track:2},true);
const economy=lap({track:2},true,s=>{s.fan=0;s.pump=.8;});
assert(normalCooling.heat.aux>60000 && economy.heat.aux<60000);
assert(m.score(economy.c,economy.heat,economy.off).success);
const hotSpec={engine:2,pump:0,rad:0,tank:0,fan:0,front:2};
const coolSpec={...hotSpec,pump:2,rad:2,front:0,tank:2,fan:1};
// The full-throttle comparison always uses the same steering aid. No driver
// braking or steering input is supplied, unlike the pace-controlled Auto run.
const assisted=st=>{st.assist=true;};
const retired=lap(hotSpec,false,assisted);
const finished=lap(coolSpec,false,assisted);
assert(retired.heat.failed && !finished.heat.failed && finished.lapTimes.length===1);
assert.equal(retired.burst,0);
assert.equal(retired.stress,1);
assert.equal(finished.burst,null);
const stoppedAt=retired.heat.time;
holdKeys(retired,{gas:true},60);
assert.equal(retired.heat.time,stoppedAt);
// Repeat with the same pace controller. The upgrade avoids derating here.
const hotAuto=lap(hotSpec,true),coolAuto=lap(coolSpec,true);
assert(hotAuto.heat.failed && hotAuto.burst===0 && !coolAuto.heat.failed && !coolAuto.heat.cut);
assert(m.score(coolAuto.c,coolAuto.heat,coolAuto.off).success);

// Keep the player stationary on the shoulder so even the slowest opponent
// can finish three full laps. Follow the actual controllers and tank balances.
const rivalTests=[];
for(let track=0;track<4;track++){
  const st=race.start(builds({track,laps:3,engine:3}),roads[track]);
  st.u=8;
  const roster=[[4,3,0,4][track],1,track%2?5:2];
  assert.deepEqual(st.rivals.map(r=>r.c.b.engine),roster);
  assert.equal(new Set([st,...st.rivals].map(r=>r.heat)).size,4);
  const traces=st.rivals.map(r=>({name:r.name,engine:r.c.b.engine,track,
    lap:1,used:0,added:0,drift:0,splits:[]}));
  for(let i=0;i<60*165*3 && st.rivals.some(r=>!r.finished&&!r.retired);i++){
    for(const [j,r] of st.rivals.entries())traces[j].excess=m.limit(r.c,r.heat).value;
    race.tick(st,{},dt);
    for(const [j,r] of st.rivals.entries()){
      const t=traces[j];
      if(t.splits.length===3)continue;
      const spent=r.boostUsed-t.used;
      assert(spent>=0 && spent<=dt+1e-8);
      if(spent>0)assert(!r.brake && t.excess<=0);
      if(!r.finished)near(spent,r.boost*dt);
      checkBottle(r);
      if(r.lap!==t.lap || r.finished){
        const used=r.boostUsed-t.added;
        assert(used<=capacity[t.engine]+1e-8 && r.driftTime>t.drift);
        if(r.finished){
          assert.equal(t.lap,3);near(r.boostAdded,t.added);
        }else{
          assert.equal(r.lap,t.lap+1);
          near(r.lastRefill,used);near(r.boostAdded,t.added+used);
          near(r.boostLeft,capacity[t.engine]);
        }
        t.splits.push({used,drift:r.driftTime-t.drift});
        t.lap=r.lap;t.drift=r.driftTime;t.added=r.boostAdded;
      }else near(r.boostAdded,t.added);
      t.used=r.boostUsed;
    }
  }
  assert(!st.end && !st.contacts && st.s===0);
  for(const [j,r] of st.rivals.entries()){
    assert(r.finished && !r.retired && r.lap===3 && r.s>=st.total);
    assert.equal(traces[j].splits.length,3);
    log(r.c,r.heat,'race',r,true);
    rivalTests.push(traces[j]);
  }
}

// Force an in-progress pass into thermal lockout. Retirement must remove
// the disabled rival from the standings and stop its physics updates.
for(const track of [0,1]){
  const st=race.start(builds({track}),roads[track]);
  const bot=st.rivals[2];
  st.rivals=[bot];
  Object.assign(bot,{s:45,v:24,boostNext:0});
  holdKeys(st,{});
  assert(bot.boost===1 && bot.throttle===1 && st.position===2);
  bot.heat.hot=bot.c.engine.limit+1;
  holdKeys(st,{});
  assert(bot.boost===0 && !bot.retired);
  near(bot.boostUsed,dt);
  bot.heat.hot=bot.c.engine.limit+9;bot.heat.danger=3-dt;
  holdKeys(st,{});
  assert(bot.retired && bot.heat.failed && bot.v===0 && st.position===1);
  const stopped=bot.heat.time;
  holdKeys(st,{},30);
  near(bot.heat.time,stopped);near(bot.boostUsed,dt);
}

// Empty-tank shutdown only applies to the moving car, not the externally supplied bench.
for(const fuelScale of [1,10]){
  const gas=builds({fuelScale}),dry=race.start(gas,roads[0]);
  dry.heat.fuelUsed=gas.fuel/gas.fuelScale-1e-8;
  race.tick(dry,{gas:true},dt);
  assert(dry.end && dry.heat.failed && dry.heat.reason==='Fuel');
  assert.equal(dry.burst,null);
  assert.equal(dry.mass,gas.mass-gas.fuel);
  assert.equal(dry.lapTimes.length,0);
  const external=m.begin(gas);
  external.fuelUsed=gas.fuel/gas.fuelScale;
  m.bench(gas,external,dt,20,.3);
  assert(!external.failed && external.fuelUsed>gas.fuel/gas.fuelScale);
}

// A sideways car needs more road width. At the same offset, straight
// cars pass cleanly and the sliding pair must separate on impact.
for(const drift of [0,1]){
  const pair=race.start(c,roads[0]);
  Object.assign(pair,{s:20,u:0,v:25,drift,driftSide:1});
  pair.rivals.length=1;
  Object.assign(pair.rivals[0],{s:21.25,u:2.45,line:2.45,v:25});
  race.tick(pair,{drift:!!drift,right:!!drift},dt);
  assert.equal(pair.contacts,drift);
  if(drift)assert(pair.u<0 && pair.rivals[0].u>2.45);
}
for(const engine of [2,4]){
  const hot=race.start(builds({engine,rad:0,tank:0,pump:0,fan:0,laps:3}),roads[0]);
  hot.assist=true;
  let warm=false,critical=false;
  for(let i=0;i<60*180&&!hot.end;i++){
    race.tick(hot,{gas:true},dt);
    assert(hot.stress>=0 && hot.stress<=1);
    if(hot.stress>0 && hot.stress<.2)warm=true;
    if(hot.stress>.65 && hot.stress<1)critical=true;
  }
  assert(warm&&critical&&hot.heat.failed&&hot.stress===1&&hot.burst===0);
  const frozen=hot.heat.time;
  race.tick(hot,{gas:true,boost:true},dt);
  assert.equal(hot.heat.time,frozen);
}
// Rear impact transfers momentum and separates the cars even one lap apart.
for(const shift of [0,roads[0].length]){
  const hit=race.start(builds({laps:3}),roads[0]),lead=hit.rivals[0];
  Object.assign(hit,{v:34,u:0,s:shift+22,lap:shift?2:1});
  Object.assign(lead,{s:26.1,u:0,v:9});
  race.tick(hit,{},dt);
  assert.equal(hit.contacts,1);assert.equal(hit.impactKind,'car');
  assert(hit.v<34 && lead.v>9.5 && lead.s+shift-hit.s>=3.96);
}
for(const track of [0,1,2,3]){
  const hit=race.start(builds({track}),roads[track]);
  Object.assign(hit,{u:9.8,du:5,v:33});
  race.tick(hit,{right:true},dt);
  assert.equal(hit.contacts,1);
  assert.equal(hit.impactKind,[0,3].includes(track)?'bank':'wall');
  assert(hit.v<32 && hit.du<0 && hit.u<9.8 && hit.off>0);
}
const manual=race.start(c,roads[0]);
assert(!manual.assist&&!manual.auto);
for(let i=0;i<120;i++)race.tick(manual,{gas:true},dt);
const oldU=manual.u,oldV=manual.v;
for(let i=0;i<30;i++)race.tick(manual,{left:true,brake:true},dt);
assert(manual.v<oldV && manual.u<oldU);
const recovery=race.start(c,roads[0]);
recovery.v=20;recovery.u=4;
for(let i=0;i<24;i++)race.tick(recovery,{left:true},dt);
assert(recovery.u<4 && recovery.steer<0);
for(let i=0;i<30;i++)race.tick(recovery,{},dt);
assert(Math.abs(recovery.steer)<.01);
process.stdout.write(JSON.stringify({out,peakSlow:low.peak,peakFast:high.peak,error:Math.abs(low.peak-half.peak),
  deratingSlow:limited.cut,deratingFast:clear.cut,compressorTests,boostTests,driftTests,rivalTests}));

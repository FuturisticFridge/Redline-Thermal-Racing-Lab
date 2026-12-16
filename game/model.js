/* Transient heat balances and longitudinal/lateral dynamics. All rates in SI. */
const Lab = (() => {
  const clamp = (x,a,b) => Math.max(a,Math.min(x,b));
  const defaultBuild = () => ({level:1,track:0,engine:1,drive:1,body:1,front:1,rear:1,
                              pump:1,tank:1,rad:1,fan:1,plate:0,paint:0,
                              name:'Penkova',brakes:1,tires:1,diff:1,laps:1,fuelScale:10});
  function design(data, build) {
    const b = {...defaultBuild(),...build};
    if (![1,2,3].includes(b.laps)) throw new RangeError('Choose 1, 2 or 3 laps.');
    if (!data.engine[b.engine].battery) b.plate = 0;
    const car = {b, track:data.tracks[b.track], budget:data.budgets[b.level],
      cost:data.chassis.cost, mass:data.chassis.kg, cp:data.cp, density:data.rho, pack:data.pack};
    for(const k of data.parts) {
      car[k] = data[k][b[k]];
      car.cost += car[k].cost;
      car.mass += car[k].kg;
    }
    car.coolant = (2 + car.tank.litres) * data.rho / 1000;
    car.mass += car.coolant;
    car.drag = 0.46 + car.front.drag + car.rear.drag + car.rad.drag;
    car.lift = car.front.lift + car.rear.lift;
    car.balance = 1 - 0.56 * Math.abs(car.front.lift / car.lift - 0.43);
    car.ev = car.engine.family === 'Electric';
    car.bat = !!car.engine.battery;
    car.maxP = car.engine.kw * 1000;
    // Scale only the on-track fuel payload. Keep the source energy and
    // instantaneous heat rates on the same physical clock in both modes.
    if(![1,10].includes(b.fuelScale))throw new RangeError('Invalid fuel-mass scale.');
    car.fuelScale=car.ev?1:b.fuelScale;
    car.fuel = car.ev ? 0 : 2 + 1.5*b.laps*car.fuelScale;
    car.mass += car.fuel;
    car.target = car.track.target*b.laps;
    car.secondaryTarget = [0,4,60000,3][b.track]*b.laps;
    car.weatherGrip=car.tires.grip[b.track];
    car.torque=car.engine.torque;
    car.boostSeconds=car.engine.nitrous||0;
    car.hasBoost=car.boostSeconds>0;
    Object.defineProperty(car,'catalog',{value:data});
    car.compressor=b.engine===1?'Supercharger':b.engine===2?'Twin turbo':'';
    car.pickup=b.engine===1?.14:b.engine===2?.83:0;
    return car;
  }
  function tankDraw(c,s){
    return Math.min(c.fuel,s.fuelUsed*c.fuelScale);
  }
  function begin(c) {
    const t = c.track.temp;
    const hot = c.ev ? Math.max(20,t+15) : 78, water = c.ev ? Math.max(12,t+9) : 54, cell = Math.max(30,t);
    return {hot,water,cell,start:[hot,water,cell],time:0,peak:hot,peakWater:water,peakCell:cell,
      fuelUsed:0,electricJ:0,out:0,heat:0,work:0,aux:0,cut:0,danger:0,failed:false,history:[],reason:'',sampleTime:0};
  }
  function stored(c,s) {
    return (s.hot-s.start[0])*c.engine.capacity + (s.water-s.start[1])*c.cp*c.coolant +
      (c.bat ? (s.cell-s.start[2])*c.pack : 0);
  }
  function limit(c,s) {
    const h = [s.hot-c.engine.limit,s.water-98,c.bat?s.cell-55:-Infinity];
    const value = Math.max(...h);
    return {value,part:['Powerplant','Coolant','Accumulator'][h.indexOf(value)],
            scale:clamp(1-Math.max(0,value)*0.07,0.20,1)};
  }
  function aux(c,pump=1,fan=1) {
    return c.pump.watts*pump**3 + c.fan.watts*fan**3;
  }
  // Counterflow surrogate for the radiator, with an analytic equal-capacity limit.
  function effectiveness(ua,cmin,cmax) {
    const ratio=cmin/cmax, ntu=ua/cmin;
    if (1-ratio < 1e-6) return ntu/(1+ntu);
    const exp=Math.exp(-ntu*(1-ratio));
    return (1-exp)/(1-ratio*exp);
  }
  function rates(c,s,v,shaft,pump=1,fan=1) {
    const t=c.track, e=c.engine;
    const mdot=c.pump.flow*pump*c.density/60000, cw=mdot*c.cp;
    const velocity=mdot/(c.density*Math.PI*0.009**2);
    const volume=Math.hypot(0.09,v*c.rad.area*c.front.intake*0.38,fan*c.fan.air);
    const airM=volume*t.rho, ca=airM*t.aircp;
    const ua=c.rad.ua*(volume/3)**0.57*(mdot/0.92)**0.21;
    const low=Math.min(cw,ca), high=Math.max(cw,ca);
    const eps=effectiveness(ua,low,high);
    const rad=eps*low*(s.water-t.temp);
    const branch=cw*(c.b.plate ? 0.85 : 1);
    const jacketUA=(c.ev?900:4550)*(mdot/0.92)**0.58;
    const jacket=branch*(1-Math.exp(-jacketUA/branch))*(s.hot-s.water);
    const plate=c.b.plate?0.57*cw*0.15*(s.cell-s.water):0;
    const passive=c.bat?(48+v*3.4)*(s.cell-t.temp):0;
    const losses=shaft*(1/e.eta-1)*e.fraction;
    const battery=losses*e.battery;
    const gen=losses-battery+(c.ev?0:2400);
    const pumpHeat=0.8*c.pump.watts*pump**3;
    const parasitic=aux(c,pump,fan);
    return {mdot,velocity,airM,ua,volume,eps,low,rad,jacket,plate,passive,gen,battery,
            pumpHeat,parasitic,shaft,qIn:gen+battery+pumpHeat,qOut:rad+passive,
            pumpRPM:c.pump.rpm*pump,fanRPM:c.b.fan?4500*fan:0,
            outlet:s.water-rad/cw, jacketOut:s.water+jacket/branch};
  }
  function integrate(c,s,r,dt,v) {
    if(s.failed) return;
    // All three nodes use the same beginning-of-step fluxes. Internal flows cancel.
    s.hot += dt*(r.gen-r.jacket)/c.engine.capacity;
    s.water += dt*(r.jacket+r.plate+r.pumpHeat-r.rad)/(c.coolant*c.cp);
    if(c.bat) s.cell += dt*(r.battery-r.plate-r.passive)/c.pack;
    s.time += dt;
    s.out += r.qOut*dt; s.heat += r.qIn*dt; s.work += r.shaft*dt; s.aux += r.parasitic*dt;
    const source=(r.shaft/c.engine.eta+(c.ev?0:2400))*dt;
    const fraction=c.ev?0:(c.bat?0.77:1);
    s.fuelUsed+=source*fraction/43e6;
    s.electricJ+=source*(1-fraction);
    s.peak = Math.max(s.peak,s.hot);
    s.peakWater = Math.max(s.peakWater,s.water);
    s.peakCell = Math.max(s.peakCell,s.cell);
    const lim=limit(c,s);
    if(lim.value>0) s.cut+=dt;
    if(lim.value>7)s.danger+=dt;
    else if(lim.value<0)s.danger=Math.max(0,s.danger-.6*dt);
    if (s.danger>=3-1e-8) {s.failed=true; s.reason=lim.part;}
    s.r=r;
    if(!s.skipHistory && (s.time+1e-8>=s.sampleTime || s.failed)) {
      s.history.push([s.time,s.hot,s.water,s.cell,r.qIn,r.qOut,r.shaft,v*3.6,r.mdot,r.velocity,
                      r.pumpRPM,r.fanRPM,r.parasitic,r.rad,r.jacket,r.plate,s.fuelUsed,s.electricJ]);
      s.sampleTime+=0.25;
    }
  }
  function bench(c,s,dt,v,load,pump=1,fan=1) {
    const shaft=Math.max(aux(c,pump,fan),load*limit(c,s).scale*c.maxP);
    integrate(c,s,rates(c,s,v,shaft,pump,fan),dt,v);
  }
  function grip(c,v,state) {
    const mass=state?.mass??c.mass, wear=state?.wear??0;
    const tire=c.weatherGrip*(1-.34*Math.max(0,wear-.22));
    // Tire friction coefficient falls with load. Aero gives normal force without adding inertia.
    const mu=c.track.mu*tire*c.balance*c.diff.corner*(745/mass)**.36;
    return mu*(9.81+0.5*c.track.rho*c.lift*v*v/mass);
  }
  // Transient response applies on the road. The bench operates at a settled,
  // commanded shaft load. A belt drive responds rapidly to crankshaft speed,
  // while the exhaust-driven pair builds pressure more slowly under load.
  function induction(c,state,v,throttle,dt) {
    if(!c.pickup || !state)return 1;
    const rpm=revs(c,v).rpm/c.engine.rpm, belt=c.b.engine===1;
    const target=clamp((belt?.51+.93*rpm:.23+1.33*rpm)*throttle,0,1);
    const tau=target>state.spool?c.pickup:(belt?.085:.42);
    state.spool=(state.spool||0)+(target-(state.spool||0))*(1-Math.exp(-dt/tau));
    return 1-(belt?.22:.38)*(1-state.spool);
  }
  function dynamics(c,s,v,throttle,brake,turnLoad,grass,dt,pump=1,fan=1,state=null) {
    const lim=limit(c,s);
    const mass=state?.mass??c.mass;
    const friction=grip(c,v,state)*(grass?[.55,.44,.78,.41][c.b.track]:1);
    const remaining=Math.sqrt(1-clamp(turnLoad,0,0.97)**2);
    const bias=c.diff.drive*(c.b.diff===0?1-.21*turnLoad:1);
    const drift=state?.drift||0, boost=state?.boost||0;
    // Fine EV torque control lets the driven tires use more of their launch grip.
    const utilization=c.ev?1+.09*clamp((32-v)/16,0,1):1;
    const driveLimit=friction*mass*Math.min(1,c.drive.grip*bias*utilization)*remaining*(1-.22*drift);
    const accessory=aux(c,pump,fan);
    const compressor=induction(c,state,v,throttle,dt);
    const gain=lim.scale*compressor*(1+.35*boost);
    const power=(c.maxP*gain-accessory)*c.drive.eff;
    const rise=c.ev?1:(c.bat?.78:.59)+(c.bat?.22:.41)*clamp(v/19,0,1);
    const wheelForce=c.torque*c.engine.ratio*c.drive.eff*rise*gain/.345;
    const demand=Math.min(wheelForce,power/Math.max(.1,v))*throttle;
    const tractive=Math.min(driveLimit*throttle,demand);
    // Nitrous can spin the tires when demand exceeds grip. Excess boost work
    // heats the drivetrain and tires externally and still costs fuel at the shaft.
    const spin=Math.min(demand-tractive,demand*(1-1/(1+.35*boost)));
    const shaft=(tractive+spin)*v/c.drive.eff+accessory;
    const rolling=9.81*c.track.rr*c.tires.drag;
    const rough=grass?[.48+.4*v,.25+.31*v,.19+.15*v,.39+.44*v][c.b.track]:0;
    const resistance=0.5*c.track.rho*c.drag*v*v + mass*(rolling+rough+drift*(1.8+v*.047));
    const rotor=state?.rotor??c.track.temp;
    const fade=clamp(1-Math.max(0,rotor-c.brakes.fade)*.0025,.45,1);
    const cold=c.b.brakes===2?clamp(.67+Math.max(0,rotor)/410,.67,1):1;
    const stopping=brake*Math.min(c.brakes.force*fade*cold,friction*mass*Math.max(.55,remaining));
    const acc=(tractive-resistance-stopping)/mass;
    integrate(c,s,rates(c,s,v,shaft,pump,fan),dt,v);
    if(state){
      const brakeHeat=.88*stopping*v;
      state.rotor+=dt*(brakeHeat-(rotor-c.track.temp)*(56+v*4.1))/c.brakes.capacity;
      state.peakBrake=Math.max(state.peakBrake,state.rotor);
      state.brakeFactor=fade*cold;
      state.mass=c.mass-tankDraw(c,s);
      if(c.fuel && s.fuelUsed*c.fuelScale>=c.fuel){s.failed=true;s.reason='Fuel';}
      const wetOnDry=c.b.tires===2&&[0,2].includes(c.b.track);
      const scuff=(.56+turnLoad*.64+brake*.45+(state.slip||0)*.48+drift*2.8+(grass?.45:0))*(mass/745)**1.3;
      state.wear=clamp(state.wear+dt*v/2000*c.tires.wear*scuff*(wetOnDry?1.9:1),0,1);
      state.accel=acc;
    }
    return Math.max(0,v+acc*dt);
  }
  function revs(c,v) {
    const speeds=c.ev?[86]:[21,32,44,57,72,89,103];
    const i=speeds.findIndex(x=>x>=v);
    const n=i<0?speeds.length-1:i;
    return {gear:n+1, rpm:Math.max(c.ev?0:1100,Math.min(1,v/speeds[n])*c.engine.rpm)};
  }
  function score(c,s,off) {
    const onTime=s.time<=c.target && !s.failed;
    const secondary=[s.cut<1e-8,off<c.secondaryTarget,s.aux<c.secondaryTarget,off<c.secondaryTarget][c.b.track];
    return {onTime,secondary,success:onTime && secondary};
  }
  return {defaultBuild,design,tankDraw,begin,stored,aux,limit,clamp,rates,bench,dynamics,grip,revs,score,effectiveness};
})();
if(typeof module!=='undefined') module.exports=Lab;

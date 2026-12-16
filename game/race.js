/* Arc-length parametrized circuits. The driver controls speed and line.
   An assisted heading follows the tangent within the available tire grip. */
function racing(THREE,Lab) {
  const {clamp}=Lab;
  const wrap=(s,L)=>(s%L+L)%L;
  function circuit(t) {
    const curve=new THREE.CatmullRomCurve3(t.layout.map(([x,z])=>new THREE.Vector3(x,0,z)),true);
    curve.arcLengthDivisions=3000;
    const length=curve.getLength(), n=Math.round(length/1.8), ds=length/n;
    const p=curve.getSpacedPoints(n);
    const sample=i=>p[(i+n)%n];
    const points=p.slice(0,n).map((v,i)=>{
      const a=sample(i-4), b=sample(i+4);
      const len=Math.hypot(b.x-a.x,b.z-a.z);
      const x=(b.x-a.x)/len, z=(b.z-a.z)/len;
      const k=((a.x+b.x-2*v.x)*(-z)+(a.z+b.z-2*v.z)*x)/((4*ds)**2);
      return {x:v.x,z:v.z,dx:x,dz:z,k};
    });
    function at(s,u=0) {
      const f=wrap(s,length)/ds, i=Math.floor(f), h=f-i;
      const a=points[i%n], b=points[(i+1)%n];
      const dx=a.dx+(b.dx-a.dx)*h, dz=a.dz+(b.dz-a.dz)*h;
      return {x:a.x+(b.x-a.x)*h-dz*u,z:a.z+(b.z-a.z)*h+dx*u,dx,dz,
        yaw:Math.atan2(-dx,-dz),k:a.k+(b.k-a.k)*h};
    }
    return {length,points,at,ds};
  }
  function boostTank(c){
    return {boost:0,boostLeft:c.boostSeconds,boostUsed:0,lastRefill:0,boostAdded:0};
  }
  function refill(r){
    r.lastRefill=Math.max(0,r.c.boostSeconds-r.boostLeft);
    r.boostAdded+=r.lastRefill;r.boostLeft=r.c.boostSeconds;
  }
  function nitrous(r,requested,brake,dt){
    const allowed=requested && r.c.hasBoost && !brake && r.boostLeft>1e-8 &&
      Lab.limit(r.c,r.heat).value<=0;
    const seconds=allowed?Math.min(dt,r.boostLeft):0;
    r.boost=seconds/dt;
    r.boostLeft-=seconds;
    r.boostUsed+=seconds;
    if(r.boostLeft<1e-8)r.boostLeft=0;
  }
  // The competitors have independent cars, fuel tanks and thermal states.
  // Vega has an unboosted motor, Ito the flat-six and Ortiz a top-tier engine.
  function rival(grid,name,i){
    const {track,laps,fuelScale}=grid.b, slippery=track===1||track===3;
    const engine=[[4,3,0,4][track],1,track%2?5:2][i];
    const c=Lab.design(grid.catalog,{name,track,laps,fuelScale,engine,level:0,
      drive:i===0?2:1,body:1,front:i===2?0:1,rear:i===2?0:1,tires:slippery?2:1,
      diff:i===2?2:1,brakes:1,rad:2,pump:2,tank:2,fan:1,plate:engine===4?1:0});
    const heat=Lab.begin(c);
    heat.skipHistory=true;
    heat.r=Lab.rates(c,heat,0,Lab.aux(c));
    const line=i===1?2.25:-2.25;
    return {name,c,heat,...boostTank(c),s:8+i*9,v:0,u:line,du:0,line,lap:1,
      mass:c.mass,wear:0,rotor:c.track.temp,peakBrake:c.track.temp,brakeFactor:1,
      throttle:0,brake:0,spool:0,drift:0,driftTime:0,driftSide:0,slip:0,
      driftUntil:0,driftNext:3.5,boostUntil:0,boostNext:1.6+i*.45,
      pace:[.84,.92,.99][i],color:['#42baff','#ffb31d','#9a70ff'][i],
      number:['23','81','44'][i],finished:0,retired:false};
  }
  function start(c,road,auto=false) {
    const heat=Lab.begin(c);
    heat.r=Lab.rates(c,heat,0,Lab.aux(c));
    return {c,road,heat,auto,assist:false,s:0,v:0,u:1.8,du:0,off:0,steer:0,grass:false,position:4,
      lap:1,lapTimes:[],lapBoost:[],lastLapAt:0,total:road.length*c.b.laps,
      ...boostTank(c),spool:0,drift:0,driftSide:0,driftTime:0,stress:0,burst:null,
      mass:c.mass,wear:0,rotor:c.track.temp,peakBrake:c.track.temp,brakeFactor:1,accel:0,
      contacts:0,impact:0,impactKind:'',hitAt:-1,edge:false,end:false,slip:0,brake:0,throttle:0,throttleMap:1,pump:1,fan:c.b.fan,advice:0,
      rivals:['Vega','Ito','Ortiz'].map((name,i)=>rival(c,name,i))};
  }
  function gap(a,b,road){return wrap(b.s-a.s+road.length*.5,road.length)-road.length*.5;}
  function safe(c,k,grip=1,state) {
    const mu=Lab.grip(c,0,state)/9.81*grip;
    return Math.sqrt(9.81*mu/Math.max(0.001,Math.abs(k)-mu*0.5*c.track.rho*c.lift/(state?.mass||c.mass)));
  }
  function plan(state,s,pace,bot=false) {
    const {c,road}=state;
    let target=bot?68*pace:96;
    const stop=bot?7.1*c.track.mu:Math.min(.76*Lab.grip(c,0,state),.89*c.brakes.force*state.brakeFactor/state.mass);
    for(let d=0;d<=270;d+=9) {
      const k=road.at(s+d).k;
      const vmax=bot?Math.sqrt(9.81*c.track.mu*0.95/Math.max(0.002,Math.abs(k)-0.0011)):safe(c,k,0.91,state);
      target=Math.min(target,Math.sqrt((vmax*pace)**2+2*stop*d));
    }
    return target;
  }
  // Opponents look for open space, slow on a blocked line and brake for bends.
  function ai(state,dt) {
    const {c,rivals,road}=state;
    for (const r of rivals) {
      if(r.finished||r.retired) continue;
      const now=r.heat.time,car=r.c,corner=road.at(r.s).k;
      const need=corner*r.v*r.v/Lab.grip(car,r.v,r);
      const warm=Lab.limit(car,r.heat).value;
      const safeTarget=plan(state,r.s,r.pace,true);
      let target=Math.min(60*r.pace,safeTarget);
      let line=r.line+Math.sin(r.s*0.018+r.pace*17)*0.84;
      let blocked=false;
      for(const o of [state,...rivals]) {
        const distance=gap(r,o,road);
        if(r===o||o.finished||o.retired||distance<0||distance>24||Math.abs(o.u-r.u)>2.55) continue;
        const side=o.u>0?-1:1;
        const lane=clamp(o.u+side*3.25,-4.9,4.9);
        if(![state,...rivals].some(q=>q!==r && !q.retired && !q.finished && Math.abs(gap(r,q,road))<8 && Math.abs(q.u-lane)<2.1)) line=lane;
        if (distance<7 && r.v>o.v) {target=o.v*0.9;blocked=true;}
      }
      // Slide briefly near an apex, then recover on exit. The same slide
      // model as the player's sets the yaw, grip penalty, tire wear and drag.
      if(now>=r.driftNext && !blocked && r.v>15 && Math.abs(need)>.41 && Math.abs(r.u)<4.5){
        const duration=car.b.engine===2?.97:car.b.engine===5?1.05:car.b.engine===1?.82:.64;
        r.driftUntil=now+duration;
        r.driftNext=now+5+1.7*r.pace;
      }
      const sliding=now<r.driftUntil && !blocked && Math.abs(need)>.2;
      slide(r,{drift:sliding},0,need,dt);
      line-=r.drift*r.driftSide*.86;
      r.du+=clamp(clamp((line-r.u)*2.1,-4,4)-r.du,-dt*10,dt*10);
      r.u=clamp(r.u+r.du*dt,-8.8,8.8);
      const straight=Math.abs(corner)<.0032 && Math.abs(road.at(r.s+Math.max(25,r.v)).k)<.004;
      const canPass=!blocked && straight && r.drift<.06 && r.v>15 && warm<-5 && safeTarget>r.v+1;
      if(car.hasBoost && canPass && now>=r.boostNext && r.boostLeft>0){
        r.boostUntil=now+(car.boostSeconds>4?1.85:1.05);
        r.boostNext=now+(car.boostSeconds>4?6.7:7.8);
      }
      if(warm>-4)target*=.9;
      const push=canPass && now<r.boostUntil;
      if(push)target=safeTarget;
      r.brake=clamp((r.v-target)*.45,0,1);
      nitrous(r,push,r.brake,dt);
      r.throttle=r.boost?1:clamp((target-r.v)*.68,0,1)*r.pace*(warm>-4?.64:1);
      r.slip=Math.max(0,Math.abs(need)-1);
      r.v=Lab.dynamics(car,r.heat,r.v,r.throttle,r.brake,Math.abs(need)*.79,false,dt,1,car.b.fan,r);
      r.s+=r.v*dt/Math.max(.81,1-corner*r.u);
      if(r.heat.failed){r.retired=true;r.v=r.boost=r.throttle=0;continue;}
      if(r.s>=state.total){r.finished=state.heat.time;r.boost=r.throttle=0;}
      else if(r.s>=road.length*r.lap){r.lap++;refill(r);}

    }
  }
  function hit(state,strength,kind) {
    if(state.heat.time-state.hitAt>.38){
      state.contacts++; state.hitAt=state.heat.time;
      state.impact=clamp(strength,.12,1);state.impactKind=kind;
    }
  }
  // At a drift angle the nose and rear wing sweep across the neighboring
  // lane. Test both hulls' axes to find the smallest separating impulse.
  function contact(a,b,state){
    if(a.finished||b.finished||a.retired||b.retired)return;
    const dx=gap(a,b,state.road),dy=b.u-a.u;
    if(Math.abs(dx)>4.4||Math.abs(dy)>4.4)return;
    let overlap=Infinity,nx=0,ny=0;
    const alpha=a.drift*a.driftSide*.577,beta=b.drift*b.driftSide*.577;
    const ca=Math.cos(alpha),sa=Math.sin(alpha),cb=Math.cos(beta),sb=Math.sin(beta);
    function project(x,y){
      const gap=dx*x+dy*y;
      const reach=1.98*(Math.abs(x*ca+y*sa)+Math.abs(x*cb+y*sb))+
                   .93*(Math.abs(y*ca-x*sa)+Math.abs(y*cb-x*sb));
      const depth=reach-Math.abs(gap);
      if(depth<overlap){overlap=depth;nx=x*(Math.sign(gap)||1);ny=y*(Math.sign(gap)||1);}
    }
    project(ca,sa);project(-sa,ca);
    if(beta!==alpha){project(cb,sb);project(-sb,cb);}
    if(overlap<=0)return;
    const closing=Math.max(0,(a.v-b.v)*nx+(a.du-b.du)*ny);
    const correction=overlap+.006,impulse=1.19*closing,f=b.mass/(a.mass+b.mass);
    a.s-=correction*nx*f;b.s+=correction*nx*(1-f);
    a.u-=correction*ny*f;b.u+=correction*ny*(1-f);
    a.v-=impulse*nx*f;b.v+=impulse*nx*(1-f);
    a.du-=impulse*ny*f;b.du+=impulse*ny*(1-f);
    if(Math.abs(ny)>.5){
      const scrape=Math.min(.75,.045*closing+.015*Math.abs(a.v-b.v));
      a.v-=scrape*f;b.v-=scrape*(1-f);
    }
    a.v=Math.max(0,a.v);b.v=Math.max(0,b.v);
    if(a===state||b===state){
      if(!b.lastTouch||state.heat.time-b.lastTouch>.45)hit(state,closing/12,'car');
      b.lastTouch=state.heat.time;
    }
  }
  function slide(state,keys,steer,need,dt) {
    // Rear slip builds when the driver turns or carries a bend under assist.
    // A short fade-out allows countersteering without snapping the car straight.
    const speed=clamp((state.v-8.3)/5,0,1);
    const direction=Math.sign(steer || (Math.abs(need)>.12?need:0));
    const engage=keys.drift && !state.auto && direction && speed>0 && !state.grass;
    const drive=[.68,1,.84][state.c.b.drive], diff=[.91,1,1.06][state.c.b.diff];
    const target=engage?Math.min(1,drive*diff*speed):0;
    const reversing=direction && direction!==state.driftSide && state.drift>.08;
    const tau=reversing?.09:engage?.17:.25;
    state.drift+=((reversing?0:target)-state.drift)*(1-Math.exp(-dt/tau));
    if(engage && !reversing)state.driftSide=direction;
    if(state.drift<.005 && !engage){state.drift=0;state.driftSide=0;}
    if(state.drift>.12)state.driftTime+=dt;
  }
  function stress(c,h) {
    const gap=Lab.limit(c,h).value;
    const excess=.14*clamp((gap+4)/4,0,1)+.49*clamp(gap/7,0,1);
    return h.failed && h.reason!=='Fuel'?1:clamp(excess+.37*h.danger/3,0,1);
  }
  function tick(state,keys,dt) {
    if(state.end) return;
    const {c,heat,road}=state;
    const {s,v,u}=state;
    const p=road.at(s), turn=p.k*v*v, grip=Lab.grip(c,v,state);
    state.impact=Math.max(0,state.impact-2.65*dt);
    const need=turn/grip, excess=Math.max(0,Math.abs(need)-1);
    const ahead=plan(state,s,1);
    let brake=keys.brake?1:0;
    let throttle=brake?0:(keys.gas?state.throttleMap:0);
    let steer=Number(!!keys.right)-Number(!!keys.left);
    if(state.auto) {
      const apex=clamp(road.at(s+12).k*85,-2.2,2.2);
      const traffic=state.rivals.filter(r=>!r.finished&&!r.retired).map(r=>({u:r.u,d:gap(state,r,road),v:r.v})).filter(r=>r.d>-5&&r.d<32);
      let line=apex,best=Infinity;
      for(let test=-4.5;test<=4.5;test+=.5){
        let penalty=Math.abs(test-apex)+.46*Math.abs(test-u);
        for(const r of traffic)penalty+=Math.max(0,2.65-Math.abs(r.u-test))*Math.min(1,(32-r.d)/18)*70/(5+Math.abs(r.d));
        if(penalty<best){line=test;best=penalty;}
      }
      steer=clamp((line-u)*0.68-state.du*.09,-1,1);
      let speedTarget=ahead*(Lab.limit(c,heat).value>-4 ? 0.88 : 1);
      for(const r of traffic)if(r.d>0 && r.d<7+Math.max(0,v-r.v)*.55 && Math.abs(r.u-u)<2)
        speedTarget=Math.min(speedTarget,r.v*.97);
      throttle=clamp((speedTarget-v)*0.8,0,1)*state.throttleMap;
      brake=clamp((v-speedTarget)*0.56,0,1);
    }
    nitrous(state,keys.boost&&!state.auto,brake,dt);
    if(state.boost)throttle=1;
    const response=(steer?6.9:13.5)*clamp(800/state.mass,.75,1.16);
    state.steer+=(steer-state.steer)*(1-Math.exp(-dt*response));
    state.advice=ahead; state.brake=brake;state.throttle=throttle;
    const grass=Math.abs(u)>6.55;
    state.grass=grass;
    if(grass) state.off+=dt;
    slide(state,keys,steer,need,dt);
    const drift=state.drift;
    const ratio=clamp(v/6,0,1),sideGrip=grip*(grass?.65:1);
    const lateralLimit=sideGrip*(1-.09*drift);
    // At small slip angles, self-aligning tires damp lateral motion. The
    // steering aid supplies most, but never more than the available cornering grip.
    const corner=clamp(turn,-lateralLimit,lateralLimit);
    const assist=state.assist||state.auto;
    const sensitivity=state.auto?clamp(7.75-v*.045,4.45,7.5):clamp(6.35-v*.042,3.6,6.2);
    // Soften key taps at speed and damp the outward push near the shoulder.
    const outward=state.steer*u>0 && !state.auto;
    const margin=outward?clamp(1-(Math.abs(u)-3.6)*.12,.56,1):1;
    const wish=state.steer*sensitivity*margin*(1-.36*drift) - (grass?.62:.34)*u;
    const command=assist ? .985*corner+(4.6-1.35*drift)*(wish-state.du) :
      state.steer*lateralLimit-1.46*state.du-.085*u;
    const ay=clamp(command,-lateralLimit,lateralLimit);
    state.du=clamp(state.du+dt*(ay-turn)*ratio,-10,10);
    state.du*=Math.exp(-dt*((1-ratio)*6+(grass?1.6:.42)+Math.min(excess,2)*.62));
    state.u=u+state.du*dt*ratio;
    state.slip=excess;
    state.v=Lab.dynamics(c,heat,v,throttle,brake,Math.abs(need)*0.79,grass,dt,state.pump,state.fan,state);
    state.stress=stress(c,heat);
    state.v=Math.max(0,state.v-dt*(Math.min(excess,3)*9.1));
    // Sliding tires make less progress along the road at a given speed.
    // This bounded arcade approximation vanishes inside the grip envelope.
    const forward=state.v*(1-Math.min(0.60,0.25*excess));
    state.s+=forward*dt/Math.max(0.81,1-p.k*state.u);
    ai(state,dt);
    const group=[state,...state.rivals];
    for(let i=0;i<group.length;i++)for(let j=i+1;j<group.length;j++)contact(group[i],group[j],state);
    const bound=[9.65,9.46,9.1,9.65][c.b.track]-.9*state.drift,side=Math.sign(state.u);
    if(Math.abs(state.u)>bound){
      const soft=c.b.track===0||c.b.track===3;
      const speed=Math.max(0,side*state.du);
      state.u=side*bound;
      if(!state.edge && v>1){
        state.v*=1-clamp(.032+speed*.018,.03,.27);
        hit(state,speed*.14+v*.003,soft?'bank':'wall');
      }
      state.du=-side*(soft?.25:.46)*speed;
      state.edge=true;
    }else if(Math.abs(state.u)<bound-.18)state.edge=false;
    state.position=1+state.rivals.filter(r=>!r.retired && (r.finished || r.s>state.s)).length;
    if(state.s>=road.length*state.lap && !heat.failed){
      state.lapTimes.push(heat.time-state.lastLapAt);
      state.lapBoost.push(c.boostSeconds-state.boostLeft);
      state.lastLapAt=heat.time;
      if(state.lap===c.b.laps) {state.end=true;state.s=state.total;}
      else{state.lap++;refill(state);}
    }
    if(heat.failed){
      state.end=true;
      if(heat.reason!=='Fuel')state.burst=0;
    }
  }
  return {circuit,start,tick,plan,safe};
}
if(typeof module!=='undefined') module.exports=racing(require('./vendor/three.min.js'),require('./model.js'));

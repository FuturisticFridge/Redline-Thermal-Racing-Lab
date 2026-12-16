/* Redline stereo sound.
   All sounds are synthesized locally. The audio clock drives individual
   samples, while each simulation update sets new smoothed pitch and mix targets.
   These are illustrative sounds, not measured acoustic signatures. */
const RaceAudio = (() => {
  const TAU=2*Math.PI;
  const clamp=(v,a=0,b=1)=>Math.max(a,Math.min(b,v));
  // Each exhaust combines a cylinder pulse train, a resonant manifold
  // and a pitched harmonic series at a multiple of crankshaft speed.
  const pipes={
    0:{n:3,  body:.236,bass:162,width:1.35,db:5.3,color:.68,order:1.5,level:.101,partials:[1,.23,.38,.21,.26,.08,.17]},
    1:{n:6,  body:.302,bass:356,width:1.88,db:5.4,color:1,  order:1,  level:.102,partials:[1,.14,.84,.23,.15,.45,.07,.16,.17]},
    2:{n:12, body:.238,bass:808,width:1.56,db:4.5,color:1.24,order:3, level:.091,partials:[.86,1,.36,.23,.08,.13]},
    5:{n:8,  body:.355,bass:123,width:1.29,db:5.8,color:.66,order:1,  level:.151,partials:[1,.85,.38,.68,.11,.22,.08,.16]}
  };
  const cycles=16, cycleSize=768; // One four-stroke cycle covers two crank turns.
  let ac,master,mixer,active=false,voice=null,noise,rain,seed=88191;
  let lastCue='',cueTime=-10;
  let action=null,lastNav=-1;
  const parts=new Set(['engine','front','rear','body','drive','diff','tires','brakes',
    'rad','fan','pump','plate','tank','fanOff','plateOff']);
  const cache=new Map();
  const random=()=>((seed=(1664525*seed+1013904223)>>>0)/4294967296);
  const signed=()=>2*random()-1;
  function gain(destination,level=0) {
    const node=ac.createGain();node.gain.value=level;node.connect(destination);return node;
  }
  function filter(destination,type,frequency,q=.71) {
    const node=ac.createBiquadFilter();
    node.type=type;node.frequency.value=frequency;node.Q.value=q;node.connect(destination);return node;
  }
  function stereo(destination) {
    if(!ac.createStereoPanner)return gain(destination,1);
    const pan=ac.createStereoPanner();pan.connect(destination);return pan;
  }
  function target(param,value,tau=.036) {
    if(param&&Number.isFinite(value))param.setTargetAtTime(value,ac.currentTime,tau);
  }
  function buffer(seconds,channels,paint) {
    const b=ac.createBuffer(channels,Math.floor(ac.sampleRate*seconds),ac.sampleRate);
    for(let ch=0;ch<channels;ch++)paint(b.getChannelData(ch),ch);
    return b;
  }
  function drops(a) {
    // Each sparse drop rings briefly at its own pitch under the wash of rain.
    for(let i=0;i<1000;i++){
      const at=Math.floor(random()*a.length),f=TAU*(700+random()*4900)/ac.sampleRate;
      const amplitude=.09+.63*random()**4;
      const decay=(.002+random()*.007)*ac.sampleRate;
      for(let j=0;j<decay*4;j++){
        const t=j/decay;
        a[(at+j)%a.length]+=amplitude*Math.sin(f*j*(1+.02*t))*Math.exp(-t);
      }
    }
  }
  function exhaust(kind) {
    // Synthesize pressure pulses in crank angle, then play the buffer at
    // RPM / 120 cycles per second. Alternating bank timing and two exhaust
    // paths give a different pulse train at the left and right ear.
    if(cache.has(kind))return cache.get(kind);
    const n=pipes[kind].n,step=cycleSize/n,N=cycles*cycleSize;
    const b=ac.createBuffer(2,N,ac.sampleRate);
    const channels=[b.getChannelData(0),b.getChannelData(1)];
    const banks=n===8?[0,1,1,0,1,0,0,1]:null;
    for(let i=0;i<cycles*n;i++){
      const index=i%n,bank=banks?banks[index]:i%2;
      const phase=i+signed()*(n===12?.007:.018)+.022*Math.sin(index*7);
      const pressure=(1+(n===3?.144:n===12?.034:.081)*signed())*(1+.11*Math.sin(index*2.23));
      for(let side=0;side<2;side++){
        const near=bank===side || n===3;
        const direct=(near?1:n===8?.16:n===6?.28:.67)*pressure;
        const start=Math.round((phase+(near?0:n===8?.33:n===6?.19:.094))*step);
        const path=1+.11*side+.04*index;
        for(let j=0;j<step*2.4;j++){
          const u=j/step;
          const front=(1-Math.exp(-39*u))*Math.exp(-(n===8?3.28:n===3?3.88:4.75)*u);
          const rasp=n===12?.068:n===6?.35:n===8?.22:.315;
          const pulse=front*(Math.cos(TAU*.61*u)+rasp*Math.sin(TAU*3.18*u)+signed()*.047);
          const echo=(n===6?.208:.116)*Math.exp(-2.04*u)*Math.sin(TAU*1.56*u/path);
          channels[side][(N+start+j)%N]+=direct*(pulse+echo);
        }
      }
    }
    channels.forEach((a,ch)=>{
      let sum=0;
      for(let j=0;j<N;j++){
        const phase=TAU*j/cycleSize;
        if(n===8)a[j]+=.123*Math.sin(phase)+.052*Math.sin(3*phase+ch);
        if(n===3)a[j]+=.09*Math.sin(phase+.52*ch)+.067*Math.sin(3*phase);
        if(n===6)a[j]+=.098*Math.sin(3*phase+ch)+.056*Math.sin(6*phase);
        if(n===12)a[j]+=.083*Math.sin(4*phase+.4*ch)+.047*Math.sin(12*phase);
        sum+=a[j];
      }
      const mean=sum/N;
      let ss=0;
      for(let j=0;j<N;j++){a[j]-=mean;ss+=a[j]**2;}
      const norm=.32/Math.sqrt(ss/N);
      for(let j=0;j<N;j++)a[j]*=norm;
    });
    cache.set(kind,b);return b;
  }
  function setup() {
    const Audio=window.AudioContext||window.webkitAudioContext;
    if(!Audio)return false;
    ac=new Audio({latencyHint:'interactive'});
    master=gain(ac.destination);
    const limiter=ac.createDynamicsCompressor();
    limiter.threshold.value=-14;limiter.knee.value=8;limiter.ratio.value=6;
    limiter.attack.value=.003;limiter.release.value=.14;limiter.connect(master);
    mixer=filter(limiter,'highpass',30);
    noise=buffer(2.97,2,a=>{for(let i=0;i<a.length;i++)a[i]=signed();});
    rain=buffer(3.43,2,drops);
    return true;
  }
  function stop() {
    if(!voice)return;
    target(voice.bus.gain,0,.013);
    for(const node of voice.sources)node.stop(ac.currentTime+.105);
    voice=null;
  }
  function enable(on) {
    try{
      if(on && (!ac||ac.state==='closed')){
        cache.clear();voice=null;action=null;lastNav=-1;lastCue='';cueTime=-10;
        if(!setup())return false;
      }
      active=!!on;
      if(!ac)return true;
      if(!active){stop();stopUI();}
      else if(ac.state!=='running')ac.resume().catch(()=>{});
      target(master.gain,active ? .64 : 0,.009);
      return true;
    }catch{
      active=false;return false;
    }
  }

  // Cache each short stereo scene on first use. A whole sequence of
  // ratchet clicks or welding sparks needs only one audio source.
  function clipFor(key) {
    if(cache.has(key))return cache.get(key);
    const installing=parts.has(key);
    const seconds=installing?1.66:key==='finish'?1.87:.6;
    const rate=Math.min(ac.sampleRate,48000), sample=ac.createBuffer(2,Math.ceil(seconds*rate),rate);
    const l=sample.getChannelData(0),r=sample.getChannelData(1);
    let end=0;
    function layer(at,duration,level,pan,attack,decay,fn) {
      const start=Math.round(at*rate), n=Math.min(l.length-start,Math.ceil(duration*rate));
      const left=level*Math.sqrt(1-pan),right=level*Math.sqrt(1+pan);
      const a=1/Math.max(1,attack*rate), fall=Math.exp(-decay/n);
      end=Math.max(end,start+n);
      let env=1;
      for(let j=0;j<n;j++){
        const x=fn(j/rate,j/n)*env*Math.min(1,j*a,(n-j)/(.003*rate));
        l[start+j]+=left*x;r[start+j]+=right*x;env*=fall;
      }
    }
    function ring(at,freq,duration,level,pan=0,to=freq,attack=.0015,decay=6) {
      layer(at,duration,level,pan,attack,decay,(t,u)=>Math.sin(TAU*t*(freq+.5*(to-freq)*u)));
    }
    // A broad band of friction noise. Intermittent pulses give the air
    // wrench and the electric arc different rhythms.
    function hiss(at,duration,level,bright,pan=0,pulse=0,decay=3) {
      let low=0,high=0;
      layer(at,duration,level,pan,.003,decay,t=>{
        low+=bright*(signed()-low);
        high+=bright*.21*(low-high);
        return (low-high)*(pulse?.61+.39*Math.cos(TAU*t*pulse):1);
      });
    }
    function strike(t,hz,amount,pan=0) {
      ring(t,hz,.19,.38*amount,pan,hz*.76);
      ring(t,hz*2.61,.115,.14*amount,pan);
      ring(t,hz*4.24,.076,.084*amount,pan);
      hiss(t,.069,.46*amount,.64,pan,0,6);
    }
    function bubbles(t) {
      for(let i=0;i<8;i++) {
        const f=326+random()*308+i*54;
        ring(t+.033*i,f,.082,.066,signed()*.21,f*1.54,.004);
      }
    }
    function servo(at,duration,from,to,strength,pan) {
      ring(at,from,duration,strength,pan,to,.051,1.42);
      ring(at,from*2.03,duration,strength*.26,pan,to*2.03,.05,1.62);
      hiss(at,duration,strength*2.8,.22,pan,19,1.35);
    }
    function bell(at,hz,length,level,pan=0) {
      ring(at,hz,length,level,pan,hz,.004,5.8);
      ring(at,hz*2.008,length*.68,level*.29,-pan,hz*2,.003);
      ring(at,hz*3.013,length*.51,level*.09,pan,hz*3,.002);
    }
    // Match the car animation in seconds after the camera has settled.
    // Disconnect and remove the old part, then bring in the replacement.
    const remove=.08,fit=.5,land=.93;
    if(installing){
      const heavy=key==='body'||key==='engine';
      const low=heavy?192:key==='tires'?273:496;
      strike(remove,low,heavy?.47:.34,-.19);
      strike(remove+.047,low*1.6,.18,.13);
      if(key==='fanOff')servo(.116,.326,436,109,.061,-.19);
      else if(key==='tires')hiss(.111,.26,.36,.37,-.19,39,1.6);
      else servo(.133,.308,low*.68,low*1.12,heavy?.061:.036,-.19);
      if(key!=='fanOff'&&key!=='plateOff') {
        servo(fit,key==='engine'?.612:.425,low*1.23,low*.65,heavy?.068:.039,.17);
      }
    }
    let ceiling=.245;
    switch(key) {
      case 'engine': {
        const seat=1.12;
        // The chain rattles during the lift, goes slack on the mounts,
        // and is released after the lower, heavier impact.
        for(let i=0;i<5;i++)strike(.143+.052*i,665+74*i,.105,-.21);
        hiss(fit,.595,.206,.24,.12,31,1.15);
        for(let i=0;i<8;i++)strike(fit+.062*i,1043-i*72,.115,.2);
        strike(seat,133,.95);ring(seat,114,.31,.45,0,47,.003);
        strike(seat+.045,209,.34,-.18);strike(seat+.156,596,.26,.18);
        break;
      }
      case 'front': case 'rear': {
        ceiling=.186;
        const side=key==='front'?1:-1,weld=.955;
        strike(.94,side===1?392:294,.56);
        hiss(weld,.475,.28,.7,0,104,.85);
        ring(weld,110,.475,.072,0,120,.009,.83);
        for(let i=0;i<21;i++) {
          const t=weld+.022*i+.01*random(),pos=side*(i/29-.34);
          hiss(t,.019,.32+random()*.33,.89,pos,0,5);
          ring(t,1520+random()*2360,.022,.054,pos);
        }
        strike(1.436,side===1?648:498,.29,side*.2);
        break;
      }
      case 'body':
        strike(.724,228,.32,-.32);strike(land,162,.86,.29);
        ring(land,124,.37,.19,0,85);break;
      case 'drive': case 'diff': {
        const gear=key==='drive'?490:728;
        for(let j=0;j<6;j++)strike(.755+j*.026,gear-j*27,.17+j*.025,-.33+j*.1);
        strike(land,gear*.36,.77);break;
      }
      case 'tires':
        strike(land,143,.58);ring(land,180,.183,.21,0,58);
        hiss(.983,.245,.51,.36,.14,37,1.27);
        for(let i=0;i<7;i++)strike(.986+.027*i,194-i*8,.26);
        break;
      case 'brakes':
        strike(.721,773,.34);strike(land,406,.55);
        ring(land,1220,.29,.11);ring(land,1628,.163,.046);break;
      case 'rad':
        for(let i=0;i<7;i++)ring(.772+.012*i,1500-i*134,.096,.086,-.28+.08*i);
        strike(land,279,.59);strike(land+.067,522,.32);break;
      case 'fan':
        ceiling=.185;
        strike(land,386,.52);hiss(.969,.362,.26,.28,.12,31,1.52);
        ring(.989,166,.414,.128,0,740,.07,2.6);break;
      case 'pump':
        strike(land,411,.53);ring(.964,241,.255,.15,0,590,.016,3.5);
        hiss(.978,.246,.23,.2);bubbles(1.064);break;
      case 'plate':
        strike(.734,849,.39,-.24);strike(land,639,.57,.23);
        ring(land,1108,.153,.064);break;
      case 'fanOff': case 'plateOff':
        ceiling=.162;
        strike(land,787,.227);break;
      case 'tank':
        strike(land,258,.55);hiss(.799,.31,.232,.18,0,0,1.2);bubbles(.961);break;
      case 'refill':
        strike(.002,255,.36);hiss(.04,.365,.27,.18,0,0,1.2);
        bubbles(.075);strike(.39,587,.42);break;
      case 'paint':
        ceiling=.22;strike(.008,1124,.23);
        hiss(.032,.145,.28,.84,-.24,0,1.9);hiss(.117,.156,.29,.79,.24,0,2.6);break;
      case 'map': case 'map0': case 'map1': case 'map2': case 'map3':
        // Each route shares a short three-note confirmation. Its tail
        // evokes warm wind, rain, city echoes or a glassy cold shimmer.
        ceiling=.185;
        bell(.006,293.66,.234,.174,-.15);bell(.057,440,.231,.122);
        bell(.114,659.25,.338,.093,.15);
        if(key==='map0'){
          hiss(.038,.37,.24,.13,-.19,4,1.38);
          ring(.094,148,.296,.059,.17,104,.041,3.1);
        }else if(key==='map1'){
          hiss(.016,.347,.088,.53,-.14,0,1.74);
          for(let i=0;i<5;i++)ring(.138+i*.043,820+194*i,.076,.041,signed()*.36,1560+169*i);
        }else if(key==='map2'){
          bell(.184,880,.25,.052,-.29);bell(.253,880,.195,.024,.31);
        }else if(key==='map3'){
          ring(.088,1318.5,.356,.036,-.3,1322,.034,3.9);
          ring(.115,1760,.327,.03,.28,1751,.039,3.6);
        }
        break;
      case 'nav':
        ceiling=.051;
        ring(.001,718,.058,.042,0,618);hiss(0,.029,.041,.64);break;
      case 'latch':
        ceiling=.175;strike(.002,330,.48);strike(.064,671,.25);break;
      case 'count':
        ceiling=.242;
        strike(0,213,.19);bell(.004,587.33,.27,.191);
        ring(.005,293.66,.19,.066);break;
      case 'go':
        ceiling=.281;
        ring(0,135,.242,.18,0,56,.003);
        bell(.003,1174.66,.418,.198);bell(.027,880,.458,.095,.15);
        hiss(.018,.29,.18,.36,-.15,0,3.2);break;
      case 'finish':
        // Resolve the same D and A motif as the start and map cues.
        ceiling=.257;
        bell(.004,293.66,.62,.179,-.15);bell(.091,440,.65,.137,.12);
        bell(.188,587.33,.78,.148,-.09);bell(.311,739.99,.872,.116,.13);
        bell(.477,880,1.18,.099);bell(.528,1174.66,.9,.043,-.21);
        ring(.426,146.83,1.36,.149,.06,146.83,.058,4.8);
        ring(.494,220,1.27,.075,-.12,220,.057,5.2);
        hiss(.463,.495,.083,.32,.11,0,2.9);
        break;
      case 'menu': case 'back': {
        const up=key==='menu';ceiling=.178;
        strike(0,684,.145);
        ring(0,up?440:659,.127,.117);ring(.04,up?659:440,.139,.108);break;
      }
      default:
        ceiling=.148;
        ring(0,898,.055,.13,0,593);ring(.004,328,.087,.124,0,208);
        hiss(0,.041,.145,.55);break;
    }
    let peak=0;
    for(let j=0;j<end;j++)peak=Math.max(peak,Math.abs(l[j]),Math.abs(r[j]));
    const scale=Math.min(1.65,ceiling/Math.max(.001,peak));
    for(let j=0;j<end;j++){l[j]*=scale;r[j]*=scale;}
    const clip={sample,duration:end/rate};cache.set(key,clip);return clip;
  }
  function stopUI() {
    if(!action)return;
    target(action.env.gain,0,.004);
    action.src.stop(ac.currentTime+.03);
    action=null;
  }
  function ui(name='button',value,delaySeconds=0) {
    if(!active||!ac||ac.state==='closed')return;
    const now=ac.currentTime;
    if(name==='nav'){
      if(now-lastNav<.11 || (action&&now<action.until))return;
      lastNav=now;
    }
    // Quick control taps during the lights, or clicking an already fitted
    // part, should not cancel a countdown or a scheduled landing.
    if(name==='button' && action && now<action.until &&
        (parts.has(action.name)||['count','go','finish','refill'].includes(action.name)))return;
    let key=String(name), delay=0;
    if(key==='map'&&[0,1,2,3].includes(value))key+=value;
    if(parts.has(key)){
      if((typeof GameMotion!=='undefined'?GameMotion.matches:window.matchMedia?.('(prefers-reduced-motion: reduce)').matches))key='latch';
      else {
        if((key==='fan'||key==='plate')&&value===0)key+='Off';
        if(Number.isFinite(delaySeconds))delay=clamp(delaySeconds,0,3);
      }
    }
    if(action&&now-action.at<.052&&(action.name===key||key==='button'))return;
    stopUI();
    const clip=clipFor(key),src=ac.createBufferSource(),env=gain(mixer,1);
    const start=Math.max(ac.currentTime,now+delay);
    action={src,env,name:key,at:now,until:start+clip.duration};
    src.buffer=clip.sample;src.connect(env);
    src.onended=()=>{if(action?.src===src)action=null;};
    src.start(start,0,clip.duration);
  }

  // One-shots run entirely on the audio clock, including under a slow renderer.
  function tone(dest,freq,end,delay,duration,level,type='sine') {
    const t=ac.currentTime+delay,osc=ac.createOscillator(),env=gain(dest);
    osc.type=type;osc.frequency.setValueAtTime(freq,t);
    osc.frequency.exponentialRampToValueAtTime(end,t+duration);
    env.gain.setValueAtTime(0,t);env.gain.linearRampToValueAtTime(level,t+.008);
    env.gain.exponentialRampToValueAtTime(.00005,t+duration);
    osc.connect(env);osc.start(t);osc.stop(t+duration+.02);
  }
  function burst(dest,start,end,duration,level,pan=0) {
    const t=ac.currentTime,src=ac.createBufferSource(),out=stereo(dest),env=gain(out);
    if(out.pan)out.pan.value=pan;
    const band=filter(env,'bandpass',start,.78);
    band.frequency.exponentialRampToValueAtTime(end,t+duration);
    env.gain.setValueAtTime(0,t);
    env.gain.linearRampToValueAtTime(level,t+Math.min(.023,duration*.12));
    env.gain.exponentialRampToValueAtTime(.0001,t+duration);
    src.buffer=noise;src.connect(band);src.start(t,random(),duration+.015);
  }
  function cue(name) {
    if(!active||!ac)return;
    const key=String(name).toUpperCase();
    if(lastCue===key && ac.currentTime-cueTime<.7)return;
    lastCue=key;cueTime=ac.currentTime;
    stopUI();
    if(['1','2','3'].includes(key)){
      ui('count');
    } else if(key==='GO'||key==='FINISH'){
      ui(key.toLowerCase());
    } else if(key==='BURST'){
      // Route the mechanical pop, metallic ring and escaping steam directly
      // to the mixer so they survive the engine cutting out at the finish.
      burst(mixer,2190,396,.18,.94,.09);
      tone(mixer,174,37,0,.32,.45,'triangle');
      tone(mixer,738,427,.026,.17,.128);
      tone(mixer,385,112,.082,.13,.16,'triangle');
      burst(mixer,4710,920,.91,.34,-.22);
    } else if(key==='FAIL'){
      tone(mixer,392,330,0,.44,.16,'triangle');
      tone(mixer,294,146.83,.155,.74,.18,'triangle');
    }
  }

  function create(sim) {
    const {engine:kind,track}=sim.c.b;
    const sources=[], bus=gain(mixer), engine=gain(bus,1);
    const running={kind,track,bus,engine,sources,gear:0,lastShift:-1,lastBlow:-1,lastLift:-1,
      throttle:0,boost:0,lastBoost:-1,bump:0,hit:0,lastHit:-1,warning:0,lastWarning:-6,
      lap:sim.lap,contacts:sim.contacts,lowFuel:false,first:true,last:ac.currentTime};
    function loop(buf,out,offset=0) {
      const src=ac.createBufferSource();src.buffer=buf;src.loop=true;
      src.connect(out);src.start(ac.currentTime,offset);sources.push(src);return src;
    }
    function noiseLayer(type,frequency,q=.75,buf=noise,destination=bus) {
      const level=gain(destination),band=filter(level,type,frequency,q);
      const src=loop(buf,band,random()*buf.duration);
      return (amount,hz=frequency,speed=1,tau=.06)=>{
        target(level.gain,amount,tau);target(band.frequency,hz,tau);target(src.playbackRate,speed,tau);
      };
    }
    function harmonic(out,pan,partials) {
      const level=gain(out),spatial=stereo(level);
      if(spatial.pan)spatial.pan.value=pan;
      const osc=ac.createOscillator();
      const data=new Float32Array([0,...partials]);
      osc.setPeriodicWave(ac.createPeriodicWave(new Float32Array(data.length),data));
      osc.connect(spatial);osc.start();sources.push(osc);
      return (frequency,amplitude,tau=.035)=>{
        const hz=clamp(frequency,22,6500);
        if(running.first)osc.frequency.value=hz;
        else target(osc.frequency,hz,tau);
        target(level.gain,amplitude,tau);
      };
    }
    function combustion(k,dest) {
      const level=gain(dest),cutoff=filter(level,'lowpass',670,.24);
      const p=pipes[k];
      const body=filter(cutoff,'peaking',p.bass,p.width);body.gain.value=p.db;
      const src=loop(exhaust(k),body);
      // Combustion irregularity perturbs pitch independently of the frame timer.
      const deviation=gain(src.detune,2.4);
      const wobble=ac.createOscillator();wobble.frequency.value=5+p.n*.57;
      wobble.connect(deviation);wobble.start();sources.push(wobble);
      return (rpm,amp,hz)=>{
        const rate=rpm/120*cycleSize/ac.sampleRate;
        if(running.first)src.playbackRate.value=rate;
        else target(src.playbackRate,rate,.032);
        target(level.gain,amp,.031);target(cutoff.frequency,hz,.054);
        target(deviation.gain,(k===2?1.3:k===0?5.3:3)+9*clamp(1-rpm/4200),.04);
      };
    }
    if(track===2) {
      // Two quiet, short returns in the street canyon.
      for(let side of [-1,1]){
        const pan=stereo(bus);
        if(pan.pan)pan.pan.value=side*.68;
        const echo=ac.createDelay(.1);echo.delayTime.value=side<0?.033:.059;
        engine.connect(echo);echo.connect(filter(gain(pan,.137),'lowpass',2200));
      }
    }
    function drivetrain(a,c) {
      const {kind,engine,bus}=a;
      if(pipes[kind]){
        a.pipe=combustion(kind,engine);
        a.order=harmonic(engine,0,pipes[kind].partials);
        if(!a.remote)a.induction=noiseLayer('bandpass',880,1.02);
        if(kind===1)a.spool=harmonic(engine,-.22,[1,.56,.27,.14,.06]);
        if(kind===2)a.spool=harmonic(engine,.19,[1,.13,.04]);
      }
      if(kind>=3) {
        a.rotor=harmonic(engine,kind===4?-.36:-.08,kind===4?[1,.22,.5,.15,.06]:[1,.31,.12,.06,.02]);
        a.inverter=harmonic(engine,.15,[1,.23,.08]);
        if(kind===4)a.pair=harmonic(engine,.38,[1,.36,.12,.2,.067]);
      }
      if(c.hasBoost){
        a.jet=noiseLayer('bandpass',2760,.82,noise,bus);
        a.boostOrder=harmonic(engine,.13,[1,.37,.29,.08,.18]);
      }
    }
    drivetrain(running,sim.c);
    running.air=noiseLayer('lowpass',920);
    running.roll=noiseLayer('bandpass',214,.83);
    running.skid=noiseLayer('bandpass',1280,5.7);
    running.squeal=noiseLayer('bandpass',820,26);
    running.runoff=noiseLayer('lowpass',370,.62);
    running.cooling=noiseLayer('bandpass',980);
    running.pump=harmonic(bus,.16,[1,.33,.12]);
    if(track===1){
      running.spray=noiseLayer('bandpass',3500);
      running.rain=noiseLayer('lowpass',5400,.71,rain);
    }
    if(track===3)running.crunch=noiseLayer('bandpass',1450);
    running.rivals=sim.rivals.map(r=>{
      const c=r.c||sim.c,pan=stereo(bus);
      const level=gain(pan),carBus=filter(level,'lowpass',2400);
      // A rival is one spatial source, even if its exhaust has two banks.
      carBus.channelCount=1;carBus.channelCountMode='explicit';
      const remote={remote:true,kind:c.b.engine,bus:carBus,engine:gain(carBus,1),
        pan,level,previous:null,gear:0,lastShift:-1,lastBlow:-1,throttle:0,
        boost:0,lastBoost:-1,lastPass:-1,near:false};
      drivetrain(remote,c);
      remote.skid=noiseLayer('bandpass',1160,13,noise,carBus);
      return remote;
    });
    target(bus.gain,1,.046);
    return running;
  }

  function powertrain(a,sim,c=sim.c,doppler=1) {
    const {kind,bus,engine}=a;
    const {heat,v}=sim;
    const {rpm,gear}=Lab.revs(c,v);
    const spin=clamp(rpm/c.engine.rpm), crank=rpm/60*doppler;
    const throttle=clamp(sim.throttle??.6);
    const load=heat?.r?clamp((heat.r.shaft-heat.r.parasitic)/c.maxP):throttle;
    const demand=clamp(.33*throttle+.67*Math.sqrt(load));
    const now=ac.currentTime;
    const shift=a.gear && gear!==a.gear && now-a.lastShift>.18;
    if(shift){
      const up=gear>a.gear;
      a.lastShift=now;
      // A short torque interruption plus the gearbox engaging.
      engine.gain.setTargetAtTime(up?.24:.53,now,.009);
      engine.gain.setTargetAtTime(1,now+.056,.03);
      burst(bus,up?610:780,97,.138,.24);
      tone(bus,up?155:116,up?59:189,0,.136,.117,'triangle');
    }
    a.gear=gear;
    if(a.pipe){
      const p=pipes[kind];
      a.pipe(rpm*doppler,p.body*(.34+.25*spin+.60*demand),
        (750+spin*1330+demand*3020)*p.color);
      a.order(crank*p.order,p.level*(.26+.74*demand)*(.78+.22*spin));
      a.induction?.(.046+.192*demand,(230+spin*950+810*demand)*p.color,.65+spin*.52);
      // A quick throttle lift leaves a burble in the exhaust. The two
      // separated V8 banks sound a second pulse as the valves close.
      if(!a.remote && spin>.62 && a.throttle-throttle>.58 && now-a.lastLift>.72){
        const note=kind===5?121:kind===0?162:kind===1?266:390;
        burst(bus,note*3,note*.75,.203,.213,-.14);
        tone(bus,note,note*.51,.021,.141,.116,'triangle');
        if(kind===5)tone(bus,note*.87,48,.096,.167,.092,'triangle');
        a.lastLift=now;
      }
      if(a.spool){
        // Spool already includes the actual compressor response time. The
        // belt follows crank speed while the turbines coast on lift-off.
        const belt=kind===1, pressure=clamp(sim.spool||0);
        a.spool(belt?crank*7.43:(495+pressure*1630)*doppler,
          (belt?.058:.036)*pressure*(.41+.59*demand),.024);
        if((shift||a.throttle-throttle>.53)&&pressure>.37&&now-a.lastBlow>.46){
          burst(bus,3910,850,belt?.21:.43,(belt?.24:.36)*pressure,.34);
          a.lastBlow=now;
        }
      }
    }
    if(a.jet){
      // Nitrous is separate from turbo pressure. Opening the valve adds
      // a short attack, then a sustained rush and a stronger engine order.
      const boost=clamp(sim.boost||0);
      if(boost>.05 && a.boost<=.05 && now-a.lastBoost>.36){
        burst(bus,4420,850,.41,.54*boost,-.23);
        tone(bus,89,188,0,.26,.148*boost,'triangle');
        a.lastBoost=now;
      }
      a.jet(.23*boost,1680+1740*spin,.88+.31*spin,boost?.03:.092);
      a.boostOrder(crank*(kind===2?1.5:2),.104*boost,.026);
      a.boost=boost;
    }
    if(a.rotor){
      // A single motor glides through a clean fourth-order whine. The
      // dual drive adds a second offset gear ratio on the opposite side.
      // The hybrid motor stays coupled to road speed through gear shifts.
      const hybrid=kind===5,dual=kind===4;
      const electricHz=hybrid?v*3.25*doppler:crank;
      const pull=Math.sqrt(clamp(v/6))*(hybrid?.57:1);
      const drive=pull*(.28+.72*demand+.19*(sim.brake||0));
      a.rotor(electricHz*(dual?1:hybrid?1.51:1.72),(dual?.141:.146)*drive);
      a.inverter(electricHz*(dual?6:4),(dual?.041:.056)*drive*(1-.37*spin));
      if(a.pair)a.pair(electricHz*2.042,.088*drive);
    }
    a.throttle=throttle;
    if(a.remote)return;
    const fan=clamp(heat.r.fanRPM/4500);
    const pump=clamp(heat.r.pumpRPM/6800);
    a.cooling(fan*.081+Math.pow(pump,2)*.019,370+510*fan,.73+fan*.28);
    a.pump(4*heat.r.pumpRPM/60,.015*pump**2*(1-.44*spin),.11);
  }

  function tires(a,sim,dt) {
    const speed=clamp(sim.v/65),moving=clamp(sim.v/8),ice=a.track===3,wet=a.track===1;
    const dirt=sim.grass?1:0;
    // Road texture changes with speed while the wind rises with dynamic pressure.
    const gust=.92+.05*Math.sin(ac.currentTime*3.83)+.03*Math.cos(ac.currentTime*7.22);
    a.air(.32*speed**1.68*gust,570+1050*speed,.57+.59*speed);
    const tread=(sim.c.tires?.drag||1)**.55;
    a.roll(.20*Math.sqrt(speed)*tread,121+speed*194,.55+speed*.72);
    a.spray?.(.063*speed,2350+1170*speed,.85+speed*.23);
    a.rain?.(.081+.025*speed,5100,.97);
    a.crunch?.(.17*speed**.73,710+824*speed,.5+speed*.65);
    const wear=clamp(sim.wear||0);
    const drift=clamp(sim.drift||0);
    const skid=clamp(sim.slip*1.37+clamp((Math.abs(sim.du)-5)/9)+(.29+.16*wear)*sim.brake+drift)*moving;
    const scrub=skid*(1-.81*dirt)*(ice?.55:wet?.76:1);
    const rasp=drift*(120+72*Math.sin(ac.currentTime*14.7));
    const note=670+230*speed+165*skid+80*wear+56*Math.sin(ac.currentTime*28)+rasp;
    a.squeal((.53+.29*drift)*scrub,note,1,.024);
    a.skid((.31+.11*drift)*scrub,note*(1.63-.32*drift),1,.017);
    a.runoff(dirt*moving*.49,231+speed*458,.77+speed*.72,.022);
    a.bump-=dt*sim.v;
    if(dirt&&a.bump<0&&sim.v>2){
      burst(a.bus,291,81,.167,.26*clamp(.32+speed),sim.u<0?-.37:.37);
      a.bump=1.8+random()*4.5;
    }
    const hit=clamp(sim.impact||0);
    if((sim.contacts>a.contacts||hit-a.hit>.09)&&ac.currentTime-a.lastHit>.21){
      const car=sim.impactKind==='car',soft=sim.impactKind==='bank';
      const pan=clamp(car?sim.du/-10:sim.u/12,-.7,.7);
      const severity=Math.sqrt(Math.max(.12,hit));
      burst(a.bus,soft?782:1640,soft?120:284,soft?.43:.22,.73*severity,pan);
      burst(a.bus,352,90,.34,.66*severity,-pan);
      tone(a.bus,soft?88:128,43,0,.24,.32*severity,'triangle');
      if(!soft)tone(a.bus,car?634:815,387,.017,.163,.083*severity);
      a.lastHit=ac.currentTime;
    }
    a.hit=hit;a.contacts=sim.contacts;
  }
  function nearby(a,sim) {
    const L=sim.road.length;
    a.rivals.forEach((sound,i)=>{
      const r=sim.rivals[i];
      let dz=r.s-sim.s;
      dz-=L*Math.round(dz/L);
      const dx=r.u-sim.u,distance=Math.hypot(dz,dx,1.5);
      // Cut automation traffic for distant cars, and fade out retirements.
      if(r.finished||r.retired||distance>70){
        if(sound.near)target(sound.level.gain,0,.037);
        sound.previous=null;sound.near=false;sound.gear=0;return;
      }
      sound.near=true;
      const approach=-((r.v-sim.v)*dz+((r.du||0)-sim.du)*dx)/distance;
      const doppler=clamp(343/(343-approach),.78,1.27);
      const pan=clamp(dx/Math.hypot(dz*.28,dx,1),-.88,.88);
      const proximity=1/(1+(distance/11)**2);
      const loud=.54*proximity*(.45+.55*clamp(r.v/16));
      target(sound.pan.pan,pan,.039);
      target(sound.level.gain,loud,.033);
      target(sound.bus.frequency,750+4300*Math.sqrt(proximity)*(dz<0?.7:1),.047);
      powertrain(sound,r,r.c||sim.c,doppler);
      const drift=clamp((r.drift||0)+.77*(r.slip||0)+.08*(r.brake||0));
      const wheel=clamp(r.v/8),road=a.track===3?.56:a.track===1?.78:1;
      const note=780+clamp(r.v/70)*290+169*drift+82*Math.sin(ac.currentTime*22.4+i);
      sound.skid(1.14*drift*wheel*road,note*doppler,1,.026);
      if(sound.previous!==null && sound.previous*dz<=0 && distance<13 && Math.abs(r.v-sim.v)>5 && ac.currentTime-sound.lastPass>.56){
        burst(a.bus,2170,435,.34,.28*clamp(Math.abs(r.v-sim.v)/17)*Math.sqrt(proximity),pan);
        sound.lastPass=ac.currentTime;
      }
      sound.previous=dz;
    });
  }
  function alerts(a,sim) {
    const t=ac.currentTime,excess=Lab.limit(sim.c,sim.heat).value;
    const level=excess<=0 ? 0 : sim.heat.danger>0 ? 2 : 1;
    if(level && (level>a.warning||level===2&&t-a.lastWarning>1.56) && t-a.lastWarning>.83) {
      const hz=level===2?1174.66:880;
      tone(a.bus,hz,hz,0,.154,.126);
      tone(a.bus,hz,hz,.155,.193,.118);
      a.lastWarning=t;
    }
    if(excess<-.8 || level)a.warning=level;
    if(sim.lap>a.lap && level===0){
      tone(a.bus,659,659,0,.17,.10);
      tone(a.bus,988,988,.084,.28,.12);
    }
    a.lap=sim.lap;
    if(sim.c.fuel && Lab.tankDraw(sim.c,sim.heat)>.88*sim.c.fuel && !a.lowFuel){
      a.lowFuel=true;
      tone(a.bus,660,660,0,.17,.12,'triangle');
      tone(a.bus,493.88,493.88,.12,.31,.13,'triangle');
    }
  }
  function update(sim) {
    if(!active)return;
    if(!sim||sim.end){stop();return;}
    if(voice && (voice.kind!==sim.c.b.engine||voice.track!==sim.c.b.track))stop();
    if(!voice)voice=create(sim);
    const dt=clamp(ac.currentTime-voice.last,.001,.25);
    voice.last=ac.currentTime;
    powertrain(voice,sim);
    tires(voice,sim,dt);
    nearby(voice,sim);
    alerts(voice,sim);
    voice.first=false;
  }
  return {enable,update,cue,ui};
})();

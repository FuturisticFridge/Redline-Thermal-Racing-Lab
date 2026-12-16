/* Engineering workspace. The same thermal state, equations and fixed time step
   drive the race and the dynamometer. No server round trip occurs mid-run. */
const LabUI = (() => {
  let ui;
  const fmt = (x,n=0) => Number(x).toLocaleString('en-US',{minimumFractionDigits:n,maximumFractionDigits:n});
  const watts = x => fmt(x)+' W';
  const temp = x => fmt(x,1)+' °C';
  const kj = x => fmt(x/1000,1)+' kJ';
  const kwh = x => fmt(x/3600000,3)+' kWh';
  const kg = x => fmt(x,3)+' kg';
  const fuelMJ = 43;
  const inputMJ = heat => (heat.fuelUsed||0)*fuelMJ+(heat.electricJ||0)/1e6;
  const massAtEnd = run => run.car.mass-(run.kind==='race'?Lab.tankDraw(run.car,run.heat):0);
  const completed = run => run.lapTimes||[];
  const bestLap = run => completed(run).length?Math.min(...run.lapTimes):null;
  const driver = run => run.auto?'Auto drive':run.assist?'Steering assist':'Manual drive';
  const peakShaft = h => h.history.reduce((peak,row)=>Math.max(peak,row[6]),0);
  const isOverheat = run => run.heat.failed && run.heat.reason!=='Fuel';
  const names = ['Test bench','Equations','Run log'];
  const modes = ['Temperature','Heat flow','Shaft power','Input'];
  const colors = ['#ff6d5a','#60c9ff','#f9c964'];
  const icon = (path,w=18) => `<svg viewBox="0 0 24 24" width="${w}" height="${w}" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" stroke-linecap="round" aria-hidden="true"><path d="${path}"/></svg>`;
  const symbols = {
    reset:icon('M3 11a9 9 0 1 1 2.2 7M3 4v7h7'),
    play:icon('M6 4l13 8-13 8z'), pause:icon('M7 4v16m10-16v16'),
    save:icon('M4 4h13l3 3v13H4z M8 4v6h8V4 M8 20v-6h8v6'),
    arrow:icon('M4 12h16m-7-7 7 7-7 7'), csv:icon('M12 3v12m-5-5 5 5 5-5 M4 15v5h16v-5',16),
    yes:icon('M5 12l5 5L20 6',17), no:icon('M5 5l14 14M19 5 5 19',16)
  };
  const $ = sel => ui.root.querySelector(sel);
  function put(key,text) {
    const el=$('[data-val="'+key+'"]');
    if(el && el.textContent!==text) el.textContent=text;
  }
  function button(action,text,cl='',extra='') {
    return `<button type="button" data-act="${action}" class="rl-button ${cl}" ${extra}>${text}</button>`;
  }
  function tabs(list,name,index) {
    return `<div class="rl-tabs">${list.map((x,i)=>button(name+i,x,'', 'aria-pressed="'+(i===index)+'"')).join('')}</div>`;
  }
  function heading(title,caption) {
    const labels=[...names];
    if(ui.opts.runs.length) labels[2]+=' ('+ui.opts.runs.length+')';
    return `<div class="rl-heading"><div><div class="rl-kicker">${caption}</div><h1>${title}</h1></div>${tabs(labels,'tab',ui.page)}</div>`;
  }
  function stat(label,val,small='',cls='') {
    return `<div class="rl-stat ${cls}"><span>${label}</span><strong>${val}</strong>${small?'<small>'+small+'</small>':''}</div>`;
  }
  function selected() { return ui.opts.runs[ui.index]; }
  function baseRun() { return ui.opts.runs[ui.base]; }
  function scenario(c) {
    return `${c.track.name} · ${c.track.temp} °C · ${c.track.rh}% RH`;
  }
  function slider(id,title,min,max,step) {
    return `<label class="rl-range"><span>${title}<output data-val="${id}"></output></span>
      <input aria-label="${title}" type="range" min="${min}" max="${max}" step="${step}" value="${ui[id]}" data-control="${id}"></label>`;
  }
  function controls(c) {
    return `<div class="rl-box rl-controls">
      <div class="rl-headrow"><div class="rl-small" data-val="status" role="status"></div><b class="rl-mono" data-val="timer"></b></div>
      <div><h2>${c.engine.name}</h2><p>${scenario(c)}</p></div>
      <div class="rl-sliders">
        ${slider('speed','Wind speed',0,280,1)}
        ${slider('load','Shaft load',0,100,1)}
        ${slider('pump','Pump speed',20,100,1)}
        ${c.b.fan?slider('fan','Fan speed',0,100,1):'<span class="rl-nofan">Fan &nbsp; / &nbsp; Ram air only</span>'}
      </div>
      <p>Hold load steady and vary airflow. A 60 s test starts fresh with the current settings.</p>
      <div class="rl-controlbuttons">
        <div class="rl-options">${button('toggle','')}${button('fast','', '', 'title="Toggle simulation speed"')}${button('reset',symbols.reset,'','title="Reset temperatures and timer" aria-label="Reset test"')}</div>
        <div class="rl-runtest">${button('sixty','60 s test','', 'title="Simulate 60 seconds from initial temperatures using the current settings"')}${button('save',symbols.save+' Record test','rl-primary')}</div>
      </div>
    </div>`;
  }
  function plot() {
    return `<div class="rl-chart">
      <div class="rl-headrow"><h2>Telemetry</h2>${tabs(modes,'plot',ui.chart)}</div>
      <div class="rl-legend"></div>
      <div class="rl-canvas"><canvas role="img" aria-label="Telemetry over time in seconds"></canvas><div class="rl-cursor" hidden></div></div>
    </div>`;
  }
  // This is an energy diagram of the three lumped nodes, not a plumbing layout.
  function heatFlow(c) {
    const fins=Array.from({length:6},(_,i)=>`M${365+i*5} 16v28`).join(' ');
    return `<div class="rl-flow">
      <div class="rl-schematic"><div class="rl-headrow"><h2>Heat transfer</h2><span data-val="condition"></span></div>
      <svg viewBox="0 0 414 88" aria-label="Heat flow between powerplant, coolant and air" role="img">
        <g fill="none" stroke-width="2">
          <path d="M63 31H179 M235 31H351" stroke="#3b4047" stroke-width="4"/>
          <path class="rl-stream" data-stream="jacket" d="M63 31H179" stroke="#ff6d5a"/>
          <path class="rl-stream" data-stream="rad" d="M235 31H351" stroke="#60c9ff"/>
          <g stroke="#ff7865"><path d="M17 21h5l5-6h14l5 6h4v19H37l-4 5H22l-5-5zM28 10h13m-6 0v5M12 25v12M50 29h4v8h-4"/>
            <path d="M37 24h-5l-4 8h6l-2 7 8-10h-6z" stroke="none" fill="#ff7865"/></g>
          <rect x="187" y="12" width="40" height="36" rx="6" stroke="#60c9ff"/>
          <path d="M188 30q5-4 10 0t10 0t10 0t8 0v12q0 5-6 5h-26q-6 0-6-5z" fill="#60c9ff" stroke="none" fill-opacity=".34"/>
          <g stroke="#96dbff"><path d="M197 36q4-4 10 0t10 0M195 27q5-4 12 0t12 0"/>
            <path d="M359 11h36v38h-36zM356 16v10m42 9v10 ${fins}"/></g>
        </g>
        <g text-anchor="middle">
          <text x="121" y="22" data-val="qj"></text><text x="293" y="22" data-val="qr"></text>
          <text x="121" y="48" data-val="dirJ"></text><text x="293" y="48" data-val="dirR"></text>
          <text x="34" y="65">Plant</text><text x="207" y="65">Coolant</text><text x="377" y="65">Radiator</text>
          <text x="34" y="82" data-val="hot"></text><text x="207" y="82" data-val="water"></text><text x="377" y="82" data-val="outlet"></text>
        </g>
      </svg>
      <p data-val="loopnote"></p></div>
      <dl class="rl-flowdata">${[['shaft','P · Shaft power'],['gen','Q̇ · Generated'],['out','Q̇ · Rejected'],['aux','P · Pump + fan'],['mass','ṁ · Coolant'],['velocity','C · Fluid velocity'],['cp','cₚ · Coolant'],
        ...(c.ev?[]:[['fuelUsed','Fuel used']]),...(c.bat?[['electric','Battery draw']]:[])].map(([k,label])=>`<div><dt>${label}</dt><dd data-val="${k}"></dd></div>`).join('')}</dl>
    </div>`;
  }
  function benchHTML() {
    const c=ui.opts.car;
    return heading('Test bench','Engineering &nbsp; / &nbsp; Dynamometer')+
      `<div class="rl-bench">${controls(c)}<div class="rl-box rl-data">${plot()}${heatFlow(c)}</div></div>
       <div class="rl-under"><span>Record one test, adjust a single variable and repeat. Compare both in the run log.</span>
       ${button('garage','Change setup '+symbols.arrow,'rl-link')}</div>`;
  }
  function snapshot() {
    const c=ui.opts.car, s=ui.heat;
    const p=ui.pump/100, f=ui.fan/100;
    const shaft=Math.max(Lab.aux(c,p,f),ui.load*0.01*Lab.limit(c,s).scale*c.maxP);
    return Lab.rates(c,s,ui.speed/3.6,shaft,p,f);
  }
  function integrateBench() {
    const {speed,load,pump,fan}=ui;
    Lab.bench(ui.opts.car,ui.heat,1/60,speed/3.6,load/100,pump/100,fan/100);
    // Saving after editing a paused test must retain the settings that actually ran.
    ui.applied={speed,load,pump,fan};
  }
  function displayBench() {
    const c=ui.opts.car, s=ui.heat, r=snapshot(), lim=Lab.limit(c,s);
    const ended=s.failed || s.time>=119.99999;
    const danger=lim.value>0;
    put('status',s.failed?'Shutdown':ended?'Complete':ui.running?'Live test':'Paused');
    $('[data-val="status"]').className='rl-small rl-dot '+(s.failed?'rl-red':ui.running?'rl-green':'');
    put('timer',fmt(s.time,1)+' / 120 s');
    put('speed',ui.speed+' km/h');put('load',ui.load+'%');
    put('pump',fmt(r.pumpRPM)+' rpm');put('fan',fmt(r.fanRPM)+' rpm');
    put('shaft',watts(r.shaft));put('gen',watts(r.qIn));put('out',watts(r.qOut));
    put('aux',watts(r.parasitic));put('mass',fmt(r.mdot,3)+' kg/s');
    put('velocity',fmt(r.velocity,2)+' m/s');put('cp',fmt(c.cp)+' J/(kg·K)');
    put('fuelUsed',kg(s.fuelUsed));put('electric',kwh(s.electricJ));
    put('hot',temp(s.hot));put('water',temp(s.water));put('outlet',temp(r.outlet));
    put('qj',watts(Math.abs(r.jacket)));put('qr',watts(Math.abs(r.rad)));
    put('dirJ',r.jacket<0?'To plant':'To coolant');put('dirR',r.rad<0?'From air':'To air');
    for(const name of ['jacket','rad']) {
      const line=$('[data-stream="'+name+'"]');
      line.style.animationPlayState=ui.running && Math.abs(r[name])>1?'running':'paused';
      line.style.animationDirection=r[name]<0?'reverse':'normal';
      line.style.animationDuration=(1.4/(1+Math.abs(r[name])/20000)).toFixed(3)+'s';
    }
    const condition=s.failed?s.reason+' shutdown':danger?lim.part+' · '+fmt((1-lim.scale)*100)+'% cut':
      lim.part+' · '+fmt(-lim.value,1)+' °C margin';
    put('condition',condition+(s.danger>0?' · Stress '+fmt(s.danger,1)+'/3 s':''));
    $('[data-val="condition"]').className=danger?'rl-red':lim.value>-5||s.danger>0?'rl-yellow':'rl-green';
    put('loopnote',c.b.plate?'Cold plate · '+watts(Math.abs(r.plate))+(r.plate<0?' to battery':' to coolant'):
      'Radiator outlet shown at right. Effectiveness '+fmt(r.eps*100,1)+'%.');
    const toggle=$('[data-act="toggle"]');
    const flag=ended?'ended':ui.running?'live':'paused';
    if(toggle.dataset.flag!==flag) {
      toggle.dataset.flag=flag;
      toggle.innerHTML=ended?symbols.reset+' Restart':ui.running?symbols.pause+' Pause':symbols.play+' Run';
    }
    $('[data-act="fast"]').textContent=ui.fast?'4×':'1×';
    $('[data-act="fast"]').setAttribute('aria-pressed',String(ui.fast));
    $('[data-act="save"]').disabled=s.time<0.01;
    $('.rl-sliders').querySelectorAll('input').forEach(el=>{
      el.disabled=ended;
      const reading=el.parentElement.querySelector('output').textContent;
      if(el.getAttribute('aria-valuetext')!==reading)el.setAttribute('aria-valuetext',reading);
      el.style.setProperty('--fill',100*(el.value-el.min)/(el.max-el.min)+'%');
    });
    draw();
  }
  function step(now) {
    if(!ui||ui.page!==0) return;
    const dt=Math.min((now-ui.last)/1000,0.25);
    ui.last=now;
    if(ui.running) {
      ui.pending+=dt*(ui.fast?4:1);
      const s=ui.heat;
      while(ui.pending>=1/60) {
        integrateBench();
        ui.pending-=1/60;
        if(s.time>=119.99999||s.failed) {ui.running=false;break;}
      }
      if(now-ui.paint>100 || !ui.running) {displayBench();ui.paint=now;}
    }
    ui.frame=requestAnimationFrame(step);
  }
  // High-DPI plot. A solid line is the selected run. Dashed lines show an
  // optional baseline on exactly the same elapsed-time and ordinate scales.
  function draw() {
    const canvas=$('canvas');
    if(!canvas) return;
    const w=canvas.clientWidth,h=canvas.clientHeight;
    if(w<30||h<30) return;
    const ratio=Math.min(2,window.devicePixelRatio||1);
    const width=Math.round(w*ratio),height=Math.round(h*ratio);
    if(canvas.width!==width || canvas.height!==height){canvas.width=width;canvas.height=height;}
    const ctx=canvas.getContext('2d');
    ctx.setTransform(ratio,0,0,ratio,0,0);ctx.clearRect(0,0,w,h);ctx.setLineDash([]);
    const a=ui.page===0?{car:ui.opts.car,heat:ui.heat}:selected(), b=ui.page===2?baseRun():null;
    const heat=a.heat, c=a.car, r=ui.page===0?snapshot():heat.r;
    const input=ui.chart===3;
    const series=ui.chart===0?[[1,'Plant',heat.hot],[2,'Coolant',heat.water],[3,'Pack',heat.cell]]:
      ui.chart===1?[[4,'Generated',r.qIn],[5,'Rejected',r.qOut]]:
      input?[[16,'Energy in',inputMJ(heat)]]:[[6,'Power',r.shaft]];
    const scale=ui.chart===0||input?1:1000, unit=ui.chart===0?'°C':input?'MJ':'kW';
    const val=(row,i)=>input?row[16]*fuelMJ+row[17]/1e6:row[i]/scale;
    const powerNotes=ui.chart===2&&a.kind==='race'?
      `<small>Peak sample ${fmt(peakShaft(heat)/1000,1)} kW</small><small>Rated ${c.engine.kw} kW</small>`+
      (c.hasBoost?`<small>N₂O used ${fmt(a.boostUsed,2)} s</small>`:''):'';
    const labels=series.map(([i,label,v],j)=>{
      if(i===3 && !c.bat && !b?.car.bat) return '';
      return `<span style="--series:${colors[j]}">${label} <b>${i===3&&!c.bat?'—':fmt(v/scale,input?2:1)+' '+unit}</b></span>`;
    }).join('')+powerNotes+(input?`${c.ev?'':'<small>Fuel '+kg(heat.fuelUsed)+'</small>'}${c.bat?'<small>Battery '+kwh(heat.electricJ)+'</small>':''}`:'')+(b?'<small>– – Run B</small>':'');
    if(ui.legend!==labels) {$('.rl-legend').innerHTML=labels;ui.legend=labels;}
    let min=0,max=ui.chart===0?c.engine.limit+8:ui.chart===1?25:input?0.1:c.engine.kw;
    for(const run of [a,b]) if(run) {
      for(const row of run.heat.history) for(const [i] of series) {
        if(i===3&&!run.car.bat) continue;
        min=Math.min(min,val(row,i));max=Math.max(max,val(row,i));
      }
    }
    const step=max>250?100:max>140?50:max>85?25:max>46?20:max>23?10:max>12?5:max>6?2:max>3?1:max>1?0.5:max>0.4?0.2:0.1;
    min=Math.floor(min/step)*step;max=Math.ceil((max+0.03*step)/step)*step;
    const end=Math.max(heat.time,b?b.heat.time:0);
    const span=ui.page===0?(end<=6?6:end<=15?15:Math.max(30,Math.ceil((end-1e-6)/30)*30)):Math.max(1,Math.ceil(end-1e-6));
    const left=36,right=w-15,top=12,bot=h-23;
    const x=t=>left+(right-left)*t/span, y=v=>bot-(bot-top)*(v-min)/(max-min);
    const line=(x1,y1,x2,y2)=>{ctx.beginPath();ctx.moveTo(x1,y1);ctx.lineTo(x2,y2);ctx.stroke();};
    ctx.font='11px Inter, sans-serif';ctx.lineWidth=1;ctx.textAlign='right';
    for(let i=min;i<=max;i+=step) {
      const y0=Math.round(y(i))+0.5;
      ctx.fillStyle='#a4abb5';ctx.fillText(i.toFixed(step<1?1:0),left-8,y0+4);
      ctx.strokeStyle='#32353b';line(left,y0,right,y0);
    }
    const count=w<420?4:6;
    ctx.textAlign='center';
    for(let i=0;i<=count;i++){
      const t=span*i/count;
      ctx.fillStyle='#a4abb5';ctx.fillText(fmt(t,t%1===0?0:1)+'s',x(t),h-5);
      ctx.strokeStyle='#2a2d33';line(x(t),top,x(t),bot);
    }
    // Only the A run defines lap boundaries. The B traces share elapsed time.
    if(a.kind==='race' && a.build.laps>1) {
      let split=0;
      ctx.setLineDash([4,4]);ctx.strokeStyle='#8b93a5';ctx.fillStyle='#d2d9e5';
      for(const [i,duration] of completed(a).entries()) {
        split+=duration;
        if(split>=a.heat.time-0.01) break;
        line(x(split),top,x(split),bot);
        if(w>480) ctx.fillText('L'+(i+1),x(split),top-3);
      }
    }
    if(ui.chart===0) {
      const y0=y(c.engine.limit);
      ctx.textAlign='right';ctx.fillStyle='#f7a89d';ctx.strokeStyle='#ac554d';ctx.setLineDash([2,5]);
      line(left,y0,right,y0);ctx.fillText((b?'A · ':'')+'Plant limit '+c.engine.limit+' °C',right,y0-5);
    }
    const hover=ui.hover, cursor=$('.rl-cursor');
    let info='';
    for(const run of [a,b]) if(run) {
      const hist=run.heat.history, other=run===b;
      if(!hist.length) continue;
      let sample=null;
      if(hover!=null && hover>=left && hover<=right){
        const t=(hover-left)/(right-left)*span;
        if(t<=run.heat.time+0.1) {
          sample=hist.reduce((u,v)=>Math.abs(u[0]-t)<=Math.abs(v[0]-t)?u:v);
          info+=`<b>${other?'B · ':b?'A · ':''}${fmt(sample[0],2)} s</b>`;
        }
      }
      for(const [j,[i,name]] of series.entries()) {
        if(i===3&&!run.car.bat) continue;
        ctx.strokeStyle=colors[j];ctx.lineWidth=other?1.7:2.2;ctx.lineJoin='round';
        ctx.globalAlpha=other?0.72:1;ctx.setLineDash(other?[5,4]:[]);
        ctx.beginPath();
        for(const row of hist) ctx.lineTo(x(row[0]),y(val(row,i)));
        ctx.stroke();
        const p=sample||hist[hist.length-1];
        if(sample||!other) {
          ctx.fillStyle=colors[j];ctx.beginPath();ctx.arc(x(p[0]),y(val(p,i)),3,0,Math.PI*2);ctx.fill();
        }
        if(sample) info+='<div style="color:'+colors[j]+'">'+name+' '+fmt(val(sample,i),input?2:1)+' '+unit+'</div>';
      }
    }
    ctx.globalAlpha=1;
    cursor.hidden=!info;
    if(info) {
      ctx.setLineDash([3,5]);ctx.strokeStyle='#b7bfce';ctx.lineWidth=1;
      line(hover,top,hover,bot);
      cursor.innerHTML=info;
      cursor.style.left=Math.max(0,Math.min(w-cursor.offsetWidth,hover>w/2?hover-cursor.offsetWidth-12:hover+12))+'px';
    }
  }
  function equations() {
    const fromLog=ui.source===2 && selected();
    const run=fromLog?.kind==='race'?fromLog:null;
    const c=fromLog?selected().car:ui.opts.car, s=fromLog?selected().heat:ui.heat;
    const r=fromLog?s.r:snapshot(), e=c.engine, t=c.track;
    const q=Lab.stored(c,s);
    const box=(n,title,formula,body,output)=>`<div class="rl-box rl-eq"><h2><i>${n}</i>${title}</h2>
      <div class="rl-formula">${formula}</div><p>${body}</p><strong>${output}</strong></div>`;
    return heading('Equations','Engineering &nbsp; / &nbsp; Model notes')+`
      <div class="rl-context"><b>${fromLog?'Run log snapshot':'Test bench snapshot'} · ${fmt(s.time,2)} s</b>
      <span>${c.engine.name} &nbsp; / &nbsp; ${scenario(c)}</span>
      ${button(fromLog?'tab2':'tab0',fromLog?'Back to run':'Back to bench','rl-link')}</div>
      <div class="rl-equations">
        ${box('01','Shaft power and heat','Q̇<sub>loss</sub> = f P (1/η − 1)',
          `The shaft delivers P = ${watts(r.shaft)} at ${fmt(e.eta*100,1)}% efficiency. The fraction f of conversion losses entering the modeled thermal system is ${fmt(e.fraction*100,1)}%. ${c.bat?fmt(e.battery*100)+'% of this heat enters the pack. ':''}${c.ev?'':'Combustion adds 2,400 W at idle and under load. '}The pump adds 80% of its input as fluid heat.`,
          'Q̇ generated = '+watts(r.gen)+' plant + '+(c.bat?watts(r.battery)+' pack + ':'')+watts(r.pumpHeat)+' pump')}
        ${box('02','Mass flow and velocity','ṁ = ρV̇ &nbsp; · &nbsp; C = ṁ / (ρA)',
          `The ${c.pump.name} pump feeds an 18 mm bore. At ${fmt(r.pumpRPM)} rpm it moves ${fmt(r.mdot*60000/c.density,1)} L/min. A sealed loop keeps the same coolant mass. Pump and fan flow scale with speed, while each power draw scales with speed cubed.`,
          'ṁ = '+fmt(r.mdot,3)+' kg/s &nbsp; · &nbsp; C = '+fmt(r.velocity,2)+' m/s &nbsp; · &nbsp; P aux = '+watts(r.parasitic))}
        ${box('03','Atmosphere and airflow','ρ = (p − pᵥ)/(R<sub>d</sub>T) + pᵥ/(R<sub>v</sub>T)',
          `At 101.325 kPa, the model treats moist air as two ideal gases. Relative humidity times the Magnus saturation pressure over liquid water gives vapor pressure ${fmt(t.vapor)} Pa. Temperature T is absolute. Density converts fan and ram airflow to mass flow. Road grip uses a separate surface coefficient.`,
          'ρ air = '+fmt(t.rho,3)+' kg/m³ &nbsp; · &nbsp; cₚ air = '+fmt(t.aircp)+' J/(kg·K) &nbsp; · &nbsp; ṁ air = '+fmt(r.airM,2)+' kg/s')}
        ${box('04','Radiator effectiveness','Q̇<sub>rad</sub> = ε Ċ<sub>min</sub> (T<sub>coolant</sub> − T<sub>air</sub>)',
          `Ċ<sub>min</sub> is the smaller of the two heat capacity rates ṁcₚ. Airflow and coolant flow set the conductance UA = ${fmt(r.ua)} W/K. A counterflow approximation gives effectiveness ε from NTU = UA/Ċ<sub>min</sub>. A bigger temperature difference allows faster heat rejection.`,
          'ε = '+fmt(100*r.eps,1)+'% &nbsp; · &nbsp; Ċ min = '+fmt(r.low)+' W/K &nbsp; · &nbsp; Q̇ rad = '+watts(r.rad))}
        ${box('05','Energy storage','ΔU = Σ(mcₚ ΔT) = ∫(Q̇<sub>gen</sub> − Q̇<sub>out</sub>) dt',
          `The plant, mixed coolant${c.bat?' and pack':''} each have a uniform temperature. The jacket and cold plate move heat internally, so those transfers cancel in the sum. The radiator and direct battery cooling reject heat to ambient air. Negative ΔU means the system cooled overall.`,
          'Generated '+kj(s.heat)+' &nbsp; · &nbsp; Rejected '+kj(s.out)+' &nbsp; · &nbsp; Stored '+kj(q))}
        ${box('06','Cooling and handling','F<sub>drag</sub> = ½ ρ C<sub>D</sub>A v² &nbsp; · &nbsp; F<sub>grip</sub> ≤ μ (mg + F<sub>down</sub>)',
          `Drag and downforce grow with the square of speed. The front wing admits ${fmt(c.front.intake*100)}% of reference ram flow. A high-load wing can raise cornering grip and restrict the radiator at the same time. The road coefficient μ starts at ${fmt(t.mu,2)} before tire, mass, balance and differential corrections.`,
          'Grid mass '+fmt(c.mass,2)+' kg &nbsp; · &nbsp; Drag area '+fmt(c.drag,3)+' m² &nbsp; · &nbsp; Downforce area '+fmt(c.lift,2)+' m²')}
        ${box('07','Energy input','E<sub>in</sub> = ∫(P/η + P<sub>idle</sub>) dt = m<sub>fuel</sub> H + E<sub>batt</sub>',
          `The input includes the shaft demand and losses. ${c.ev?'The battery supplies all energy with no combustion idle term.':(c.bat?'The hybrid draws 77% from fuel and 23% from its battery.':'The engine draws all its energy from fuel.')+' Combustion adds 2,400 W and each kilogram of fuel supplies 43 MJ. The car starts with '+kg(c.fuel)+' of tank payload. At '+c.fuelScale+'×, each kg burned removes '+c.fuelScale+' kg from the moving car. Only actual fuel burned contributes energy and heat.'} The test bench has an external supply. The model tracks battery draw without a charge limit.`,
          'Input '+fmt(inputMJ(s),2)+' MJ'+(c.ev?'':' &nbsp; · &nbsp; Fuel '+kg(s.fuelUsed))+(c.bat?' &nbsp; · &nbsp; Battery '+kwh(s.electricJ):''))}
        ${box('08','Brake heat and fade','C<sub>b</sub> dT<sub>b</sub>/dt = 0.88 F<sub>b</sub> v − G<sub>b</sub> (T<sub>b</sub> − T<sub>air</sub>)',
          `The rotors absorb 88% of braking power. Their cooling conductance G<sub>b</sub> rises with speed. Above ${c.brakes.fade} °C, braking capacity falls by 0.25% per degree to a minimum of 45%.${c.b.brakes===2?' Carbon brakes also have less bite when cold.':''} The rotor balance runs during races and stays separate from the powerplant energy check.`,
          c.brakes.name+' brakes &nbsp; · &nbsp; Capacity '+fmt(c.brakes.capacity)+' J/K &nbsp; · &nbsp; Nominal force '+fmt(c.brakes.force)+' N')}
        ${box('09','Compressor response','s<sub>new</sub> = s* + (s − s*) exp(−Δt/τ)',
          `Spool s follows a target s* set by throttle and rpm. After one time constant τ it has covered 63% of the gap. The flat-6 takes 0.14 s to reach that point under load and 0.085 s on lift. The V12 turbos take 0.83 s and 0.42 s. As s rises from 0 to 1, available power fraction g rises from 78% to 100% for the flat-6 and from 62% to 100% for the V12. The bench uses a settled load.`,
          c.compressor?c.compressor+' &nbsp; · &nbsp; τ = '+fmt(c.pickup,2)+' s'+(run?' &nbsp; · &nbsp; Final spool '+fmt(run.spool*100,1)+'%':''):'This powerplant has no modeled compressor lag.')}
        ${box('10','Nitrous boost','P<sub>max</sub> = P<sub>rated</sub> g d (1 + 0.35b)',
          `The flat-six carries 4 seconds of nitrous. The V12 and hybrid V8 each carry 8 seconds. The bottle refills at the start of each lap. Hold E for full throttle and 35% more available power and torque (b = 1). Braking, auto drive and thermal power reduction block the system. Here d is the remaining power fraction after thermal protection. Extra shaft demand increases heat and energy use.`,
          c.hasBoost?'Boosted ceiling '+watts(1.35*c.maxP)+' &nbsp; · &nbsp; '+(run?fmt(run.boostUsed,2)+' s used':fmt(c.boostSeconds)+' s reserve'):'Nitrous unavailable &nbsp; · &nbsp; Rated '+watts(c.maxP))}
        ${box('11','Traction and wheelspin','P<sub>shaft</sub> = (F<sub>drive</sub> + F<sub>spin</sub>) v / η<sub>drive</sub> + P<sub>aux</sub>',
          `The tires limit how much force reaches the road. A corner uses some of that grip. When nitrous demand exceeds traction, wheelspin draws shaft power and dissipates energy outside the coolant loop. Only the force delivered to the road accelerates the car.`,
          c.drive.name+' &nbsp; · &nbsp; Drivetrain η '+fmt(c.drive.eff*100,1)+'% &nbsp; · &nbsp; P shaft '+watts(r.shaft))}
        ${box('12','Drift and tire wear','F<sub>slide</sub> = m D (1.8 + 0.047 v)',
          `Hold Shift while turning above 30 km/h on the road. Drift intensity D ranges from zero to one, with the strongest rear slip in RWD. The extra drag force uses speed v in m/s. At full drift, available drive grip falls by 22% and lateral grip by 9%. Tire wear accelerates. Drift time counts when D exceeds 0.12.`,
          c.drive.name+' &nbsp; · &nbsp; '+c.diff.name+' differential'+(run?' &nbsp; · &nbsp; Drift '+fmt(run.driftTime,2)+' s':' &nbsp; · &nbsp; Manual driving only'))}
      </div>
      <div class="rl-box rl-notes"><h2>Properties and limits</h2>
        <p>These illustrative component values and steady weather conditions support design comparisons. They are uncalibrated. The model uses SI units, constant specific heats and liquid coolant on every route, including subzero air. It excludes freezing and boiling.</p>
        <p>Coolant density is ${fmt(c.density)} kg/m³ and specific heat is ${fmt(c.cp)} J/(kg·K). The reservoir and 2 L in the rest of the loop hold ${fmt(c.coolant,2)} kg. Plant heat capacity is ${fmt(e.capacity)} J/K${c.bat?' and pack heat capacity is '+fmt(c.pack)+' J/K':''}.</p>
        <p><b>Power limits.</b> The plant limit is ${e.limit} °C and the coolant limit is 98 °C${c.bat?'. The pack limit is 55 °C':''}. The largest temperature excess cuts available power by 7% per degree, up to an 80% cut. Every over-limit second counts against the heat endurance mission.</p>
        <p><b>Thermal shutdown.</b> Being more than 7 °C above any limit adds one second of stress per second. Back below all limits, stress falls by 0.6 s per second. Between those thresholds stress holds steady. Three accumulated seconds end the run. Temperature and stress carry through lap crossings.</p>
        <p><b>Road handling.</b> ${c.tires.name} tires multiply grip by ${fmt(c.weatherGrip,2)} on this surface before wear. Grip starts falling after 22% wear. Heavier cars have a lower effective friction coefficient and wear tires faster. The ${c.diff.name.toLowerCase()} differential changes drive traction and cornering grip. Exceeding available grip pushes the car outward. Handling, gear shifts, rivals and power protection use game approximations.</p>
        <details><summary>See heat exchanger and integration details</summary>
        <p>For heat capacity ratio r = Ċ<sub>min</sub>/Ċ<sub>max</sub>, E = exp[−NTU(1 − r)] and ε = (1 − E)/(1 − rE). At r = 1, ε = NTU/(1 + NTU). The radiator takes mixed coolant as its inlet.</p>
        <p>For the jacket, Q̇<sub>j</sub> = Ċ<sub>j</sub>[1 − exp(−UA<sub>j</sub>/Ċ<sub>j</sub>)](T<sub>plant</sub> − T<sub>coolant</sub>). A fitted cold plate diverts 15% of the flow and transfers 57% of that branch’s heat capacity rate times the pack-to-coolant temperature difference. Warm coolant can heat the battery.</p>
        <p>Explicit Euler updates each temperature by Δt × net heating rate / heat capacity every 1/60 s. Each node uses the same beginning-of-step rates. Python checks the integrated thermal balance independently from the starting and final temperatures. The check measures numerical consistency. The component ratings remain estimates.</p>
        </details></div>`;
  }
  function goalText(run) {
    const c=run.car, s=run.heat;
    if(c.b.track===0) return ['Thermal cut',fmt(s.cut,2)+' s','Target 0 s'];
    if(c.b.track===2) return ['Auxiliary work',kj(s.aux),'Under '+fmt(c.secondaryTarget/1000)+' kJ'];
    return ['Off surface',fmt(run.off,2)+' s','Under '+fmt(c.secondaryTarget)+' s'];
  }
  function raceStrip(run) {
    const c=run.car,s=run.heat,best=bestLap(run);
    const item=(label,v,cl='')=>`<span>${label} <b class="${cl}">${v}</b></span>`;
    return `<div class="rl-racestrip">
      ${item('Laps',completed(run).length+' / '+c.b.laps)}
      ${item('Best lap',best===null?'—':fmt(best,3)+' s','rl-green')}
      ${item('Contacts',fmt(run.contacts))}
      ${item('Drift',fmt(run.driftTime,2)+' s')}
      ${c.hasBoost?item('N₂O used',fmt(run.boostUsed,2)+' s'):''}
      ${c.ev?'':item('Fuel burned',kg(s.fuelUsed))+item('Mass lost · '+c.fuelScale+'×',kg(Lab.tankDraw(c,s)))}
      ${c.bat?item('Battery draw',kwh(s.electricJ)):''}
      ${button('splits','Lap splits '+icon('M12 4v16m-7-7 7 7 7-7',16),'rl-link')}
    </div>`;
  }
  function thermalStop(run) {
    const c=run.car,h=run.heat;
    const [actual,limit]=h.reason==='Accumulator'?[h.cell,55]:
      h.reason==='Coolant'?[h.water,98]:[h.hot,c.engine.limit];
    return `<div class="rl-thermal-stop" role="status">
      ${icon('M10 13.55V5a2 2 0 1 1 4 0v8.55a4 4 0 1 1-4 0 M12 9v8 M17 6h2m-2 4h2',30)}
      <div><strong>Thermal shutdown</strong><p>${h.reason} at ${temp(actual)} · Limit ${temp(limit)} · ${fmt(h.cut,2)} s under power restriction</p></div>
      <div class="rl-stress">Thermal stress <b>${fmt(h.danger,2)} / 3.00 s</b></div>
    </div>`;
  }
  function summary(run) {
    const c=run.car, s=run.heat, bench=run.kind==='bench';
    const style=ok=>ok?'rl-green':'rl-red';
    const stats=bench?
      [stat('Duration',fmt(s.time,2)+' s','Bench test'),
       stat('Peak plant',temp(s.peak),'Limit '+c.engine.limit+' °C',style(s.peak<=c.engine.limit)),
       stat('Peak coolant',temp(s.peakWater),'Limit 98 °C',style(s.peakWater<=98)),
       stat('Power cut',fmt(s.cut,2)+' s','Time above limit',style(!s.cut))]:
      [stat('Position',s.failed?'DNF':'P'+run.position+' / 4',driver(run)),
       stat(s.failed?'Elapsed':'Race time',fmt(s.time,2)+' s','Target ≤ '+fmt(c.target)+' s',style(run.score.onTime)),
       stat(...goalText(run),style(run.score.secondary)),
       stat('Peak plant',temp(s.peak),'Limit '+c.engine.limit+' °C',style(s.peak<=c.engine.limit))];
    const overheat=!bench && isOverheat(run);
    return `<div class="rl-box rl-summary ${overheat?'rl-stop':''}">${overheat?thermalStop(run):''}<div class="rl-summary-head"><h2>${c.engine.name}</h2>
      <p>${scenario(c)}</p><small>${bench?'Dynamometer':c.track.challenge+' · '+c.b.laps+' lap'+(c.b.laps===1?'':'s')}</small></div>
      <div class="rl-stats">${stats.join('')}</div>${bench?'':raceStrip(run)}</div>`;
  }
  function rivalTable(run){
    const drivers=[...run.rivals,{name:'You',color:'#ff5b51',engine:run.car.engine.name,drift:run.driftTime,
      boost:run.car.hasBoost?run.boostUsed:null,peak:run.heat.peak,retired:run.heat.failed,
      finished:run.heat.failed?0:run.heat.time,distance:run.length}];
    drivers.sort((a,b)=>Number(a.retired)-Number(b.retired)||
      (a.finished||Infinity)-(b.finished||Infinity)||b.distance-a.distance);
    return `<h2 class="rl-field">Race comparison</h2>
      <p>At the end of your run, including nitrous used across all laps. Active rivals show distance covered.</p>
      <div><table><thead><tr><th>Driver</th><th>Power plant</th><th>Time or progress</th><th>Peak plant</th><th>Drift</th><th>N₂O used</th></tr></thead>
      <tbody>${drivers.map(r=>`<tr><td><b style="color:${r.color}">${r.name}</b></td><td>${r.engine}</td>
        <td>${r.retired?'Retired':r.finished?fmt(r.finished,3)+' s':fmt(r.distance/1000,2)+' km'}</td>
        <td>${temp(r.peak)}</td><td>${fmt(r.drift,2)} s</td><td>${r.boost===null?'—':fmt(r.boost,2)+' s'}</td></tr>`).join('')}</tbody></table></div>`;
  }
  function splitTable(run) {
    // A partial lap counts toward energy consumption, but cannot set a best time.
    const c=run.car,h=run.heat,hist=h.history,best=bestLap(run),times=completed(run);
    const rows=[];
    let elapsed=0,previousFuel=0,previousJ=0,idx=0;
    const addRow=(duration,partial)=>{
      elapsed+=duration;
      const last=elapsed>=h.time-1e-5;
      while(idx<hist.length&&hist[idx][0]<elapsed) idx++;
      const prev=hist[idx-1],next=hist[idx],t0=prev?.[0]||0;
      const sample=(i,initial,end)=>{
        if(last)return end;
        const a=prev?.[i]??initial,b=next?.[i]??end,t1=next?.[0]??h.time;
        return t1<=t0?b:a+(b-a)*(elapsed-t0)/(t1-t0);
      };
      const hot=sample(1,h.start[0],h.hot),water=sample(2,h.start[1],h.water);
      const fuel=sample(16,0,h.fuelUsed),battery=sample(17,0,h.electricJ);
      const fast=!partial&&duration===best;
      const boost=partial?c.boostSeconds-run.boostLeft:run.lapBoost[rows.length];
      const delta=partial?'—':fast?'Best':'+'+fmt(duration-best,3)+' s';
      rows.push(`<tr class="${fast?'rl-best':''}"><td>Lap ${rows.length+1}${partial?' · Partial':''}</td>
        <td>${fmt(duration,3)} s</td><td>${delta}</td><td>${fmt(elapsed,3)} s</td>
        <td>${temp(hot)}</td><td>${temp(water)}</td>
        ${c.ev?'':'<td>'+kg(fuel-previousFuel)+'</td><td>'+fmt(c.mass-Lab.tankDraw(c,{fuelUsed:fuel}),2)+' kg</td>'}${c.bat?'<td>'+kwh(battery-previousJ)+'</td>':''}${c.hasBoost?'<td>'+fmt(boost,2)+' s</td>':''}</tr>`);
      previousFuel=fuel;previousJ=battery;
    };
    times.forEach(duration=>addRow(duration,false));
    if(times.length<c.b.laps&&h.time>elapsed+1e-5) addRow(h.time-elapsed,true);
    return `<div class="rl-box rl-table rl-splits" tabindex="-1">
      <h2>Lap splits</h2><p>Run A · Limits apply to the full race. Each row shows lap-end temperatures and consumption for that lap, interpolated between telemetry samples.</p>
      <div><table><thead><tr><th>Lap</th><th>Time</th><th>To best</th><th>Elapsed</th><th>Plant</th>
      <th>Coolant</th>${c.ev?'':'<th>Fuel burned</th><th>Mass · '+c.fuelScale+'×</th>'}${c.bat?'<th>Battery</th>':''}${c.hasBoost?'<th>N₂O used</th>':''}</tr></thead><tbody>${rows.join('')}</tbody></table></div>
      <div class="rl-chassis">
        ${stat('Tire wear',fmt(100*run.wear,1)+'%',c.tires.name+' tires')}
        ${stat('Peak brakes',temp(run.peakBrake),c.brakes.name+' · Fade at '+c.brakes.fade+' °C',run.peakBrake>=c.brakes.fade?'rl-yellow':'')}
        ${stat('Differential',c.diff.name,c.drive.name)}
        ${stat('Final mass',fmt(massAtEnd(run),2)+' kg','Grid '+fmt(c.mass,2)+' kg')}
      </div>
      <div class="rl-chassis rl-delivery">
        ${stat('Peak shaft power',fmt(peakShaft(h)/1000,1)+' kW','Sampled · Rated '+c.engine.kw+' kW')}
        ${stat('Compressor',c.compressor||'None',c.compressor?fmt(run.spool*100,1)+'% spool at finish':'No spool delay')}
        ${stat('Nitrous used',c.hasBoost?fmt(run.boostUsed,2)+' s':'Not fitted',c.hasBoost?fmt(run.boostLeft,2)+' s left · +'+fmt(run.boostAdded,2)+' s refilled':'Flat-six, V12 and hybrid V8')}
        ${stat('Drift time',fmt(run.driftTime,2)+' s',fmt(run.driftTime*100/Math.max(.001,h.time),1)+'% of run')}
      </div>${rivalTable(run)}</div>`;
  }
  function tips(run) {
    const c=run.car,s=run.heat, race=run.kind==='race', reason=s.reason||Lab.limit(c,s).part;
    if(s.reason==='Fuel')return 'The car ran out of fuel. Try a lower power map or a more efficient powerplant and compare fuel used on the same lap.';
    const failed=s.failed?'Cool below all limits to bring stress back down. ':'';
    if(isOverheat(run) && run.boostUsed>0)
      return 'Use shorter nitrous bursts and lift before the next bend. Keep every component below its limit to reduce accumulated stress.';
    if(s.cut>0 || s.failed) {
      if(reason==='Accumulator') return failed+(c.b.plate && s.r.plate<0?
        'Warm coolant is heating the accumulator. Try air cooling or a larger radiator and compare peak pack temperature.':
        'The battery reached its limit. Test the cold plate with coolant below pack temperature and compare peak pack temperature.');
      if(c.b.pump===0&&s.peak-s.peakWater>14)
        return failed+'The plant ran hotter than the coolant. Try a higher-flow pump and compare the peak temperatures at the same load.';
      if(c.b.front===2)
        return failed+'The high-load front wing restricts intake air. Test a balanced wing and watch how much heat the radiator removes.';
      if(c.b.rad<2)
        return failed+'Try a larger radiator or reduce sustained power. Compare the time spent above the thermal limit.';
      return failed+'Ease off the throttle before temperatures reach the limit. At speed, ram air can still remove heat while the plant generates less.';
    }
    if(race && !run.score.secondary && c.b.track===2)
      return 'The pump and fan exceeded the race energy budget. Lower their speed on the straights, where ram air can help the radiator.';
    if(race && !run.score.secondary && (c.b.track===1||c.b.track===3))
      return c.b.tires!==2?'Try wet tires for more grip on this surface. Brake before each turn and compare total time off the road.':
        'Brake earlier to stay on the road. A higher-load wing can help cornering, but the front wing also restricts cooling air.';
    if(race&&run.driftTime>2 && run.wear>0.4)
      return 'Compare a clean corner with a drift. Sliding scrubs speed and increases wear, which reduces grip later in the race.';
    if(race&&run.peakBrake>=c.brakes.fade)
      return 'Brake temperatures reached the fade threshold. Lift sooner before a bend to unload the brakes and compare your next lap time.';
    if(race&&run.wear>0.65&&c.b.tires===0)
      return 'The soft tires lost grip as they wore. Try hard tires and compare the final lap with your best lap.';
    if(race && !run.score.onTime)
      return 'You stayed inside the thermal limits. Try a lighter structure or more power, then check how much temperature margin remains.';
    if(!race && s.heat<s.out)
      return 'The radiator and ambient air removed more heat than the system generated. The difference came from energy stored at the start of the test.';
    if(c.b.fan)
      return 'Try the same setup without the fan. Compare auxiliary work and peak coolant temperature to see how much ram air can replace fan flow.';
    if(c.b.tank===0)
      return 'Try the 5 L reservoir with the same pump and radiator. Compare the extra mass with the change in peak coolant temperature.';
    return 'Test a smaller reservoir at the same load. Less coolant saves mass, but it also stores less energy per degree of temperature rise.';
  }
  function auditHTML(run) {
    const audit=run.audit;
    const s=run.heat, residual=s.heat-s.out-Lab.stored(run.car,s);
    const err=audit && !audit.invalid?audit.residual:residual;
    const label=audit?(audit.ok?'Python balance verified':audit.invalid?'Invalid run data':'Balance mismatch'):'Local balance · awaiting Python';
    const residualJ=value=>(Math.abs(value)<0.001?'&lt; 0.001':fmt(Math.abs(value),4))+' J';
    const check=audit?.inputResidual==null?'Residual '+residualJ(err):
      'Residuals · Heat '+residualJ(err)+' · Input '+residualJ(audit.inputResidual);
    return `<div class="rl-check ${audit?audit.ok?'rl-green':'rl-red':''}">
      <strong>${audit?(audit.ok?symbols.yes:symbols.no):''}${label}</strong>
      <span>${audit?.invalid?'Unable to verify this test':check}</span></div>`;
  }
  function balance(run) {
    const s=run.heat, stored=Lab.stored(run.car,s);
    const rows=[['Generated',s.heat],['Rejected',s.out],['Stored ΔU',stored]];
    const peak=Math.max(1,...rows.map(r=>Math.abs(r[1])));
    return `<div class="rl-box rl-balance"><div class="rl-headrow"><h2>Energy balance</h2>${button('tab1','Equations '+symbols.arrow,'rl-link')}</div>
      <p>Thermal energy in the plant${run.car.bat?', coolant and pack':' and coolant'}. Generated − rejected = stored.</p>
      <div class="rl-bars">${rows.map(([label,val],i)=>`<div><span>${label}<b>${kj(val)}</b></span><div><i style="background:${colors[i]};width:${100*Math.abs(val)/peak}%"></i></div></div>`).join('')}</div>
      <div class="rl-audit">${auditHTML(run)}</div></div>`;
  }
  function picker() {
    const choices=(index,b)=>{
      const options=ui.opts.runs.map((run,i)=>{
        const type=run.kind==='race'?run.build.laps+' lap'+(run.build.laps===1?'':'s')+' · '+run.car.track.name:
          run.settings?'Bench · '+run.settings.speed+' km/h · '+run.settings.load+'%':'Bench';
        return `<option value="${i}" ${i===index?'selected':''} ${b&&i===ui.index?'disabled':''}>${ui.opts.runs.length-i} · ${type} / ${run.car.engine.name} / ${fmt(run.heat.time,1)} s</option>`;
      });
      if(b) options.unshift(`<option value="-1" ${index<0?'selected':''}>${ui.opts.runs.length>1?'No comparison':'Record a second run'}</option>`);
      return `<label><span>${b?'B · Compare':'A · Review'}</span><select aria-label="${b?'Compare run':'Review run'}" data-choice="${b?'base':'index'}" ${b&&ui.opts.runs.length<2?'disabled':''}>${options.join('')}</select></label>`;
    };
    return `<div class="rl-pick">${choices(ui.index,false)}${choices(ui.base,true)}
      ${button('csv',symbols.csv+' CSV','', 'title="Download telemetry for run A"')}</div>`;
  }
  function comparison(a,b) {
    const racing=a.kind==='race'||b?.kind==='race';
    const raceOnly=get=>run=>run.kind==='race'?get(run):null;
    const rows=[
      ['Route',r=>r.car.track.name],['Powerplant',r=>r.car.engine.name],
      ['Compressor',r=>r.car.compressor||'None'],
      ['Drive / material',r=>r.car.drive.name+' / '+r.car.body.name],
      ['Tires / brakes',r=>r.car.tires.name+' / '+r.car.brakes.name],
      ['Differential',r=>r.car.diff.name],
      ['Wings · front / rear',r=>r.car.front.name+' / '+r.car.rear.name],
      ['Cooling',r=>r.car.pump.name+' pump · '+r.car.rad.name+' radiator'],
      ['Fan / battery',r=>(r.car.b.fan?'Fan fitted':'No fan')+(r.car.bat?' / '+r.car.plate.name:'')],
      ['Cost',r=>r.car.cost,'USD',0],['Grid mass',r=>r.car.mass,'kg',2],
      ...(racing?[
        ['Driver',raceOnly(driver)],['Laps completed',raceOnly(r=>completed(r).length+' / '+r.build.laps)],
        ['Best lap',raceOnly(bestLap),'s',3],
        ['Race time target',raceOnly(r=>r.car.target),'s',0],
        ['Time off surface',raceOnly(r=>r.off),'s',2],
        ['Contacts',raceOnly(r=>r.contacts),'hits',0],
        ['Drift time',raceOnly(r=>r.driftTime),'s',2],
        ['Nitrous used',raceOnly(r=>r.car.hasBoost?r.boostUsed:null),'s',2],
        ['Compressor spool at finish',raceOnly(r=>r.car.compressor?r.spool*100:null),'%',1],
        ['Tire wear',raceOnly(r=>r.wear*100),'%',1],
        ['Peak brake temperature',raceOnly(r=>r.peakBrake),'°C',1],
        ['Final vehicle mass',raceOnly(massAtEnd),'kg',2],
        ['Fuel on grid',raceOnly(r=>r.car.fuel),'kg',3],
        ['Tank depletion',raceOnly(r=>r.car.ev?null:r.car.fuelScale),'×',0],
        ['Mass lost',raceOnly(r=>Lab.tankDraw(r.car,r.heat)),'kg',3],
        ['Nitrous refilled',raceOnly(r=>r.car.hasBoost?r.boostAdded:null),'s',2]
      ]:[]),
      ['Fuel consumed',r=>r.heat.fuelUsed,'kg',3],
      ['Battery draw',r=>r.heat.electricJ/3600000,'kWh',3],
      ['Total energy input',r=>inputMJ(r.heat),'MJ',2],
      ['Last sampled speed',r=>r.heat.history.at(-1)?.[7],'km/h',1],
      ...((a.settings||b?.settings)?[['Final load setting',r=>r.settings?.load,'%',0]]:[]),
      ['Final pump speed',r=>r.heat.r.pumpRPM,'rpm',0],
      ['Final fan speed',r=>r.heat.r.fanRPM,'rpm',0],
      ['Final fluid velocity',r=>r.heat.r.velocity,'m/s',2],
      ['Final mass flow',r=>r.heat.r.mdot,'kg/s',3],
      ['Coolant volume',r=>r.car.tank.litres+2,'L',1],
      ['Duration',r=>r.heat.time,'s',2],['Peak plant',r=>r.heat.peak,'°C',1],
      ['Peak coolant',r=>r.heat.peakWater,'°C',1],
      ...((a.car.bat||b?.car.bat)?[['Peak pack',r=>r.car.bat?r.heat.peakCell:null,'°C',1]]:[]),
      ['Thermal cut',r=>r.heat.cut,'s',2],['Stress at end',r=>r.heat.danger,'s',2],
      ['Shaft work',r=>r.heat.work/1000,'kJ',1],
      ['Auxiliary work',r=>r.heat.aux/1000,'kJ',1],['Generated',r=>r.heat.heat/1000,'kJ',1],
      ['Rejected',r=>r.heat.out/1000,'kJ',1],['Stored',r=>Lab.stored(r.car,r.heat)/1000,'kJ',1],
      ['Mean shaft power',r=>r.heat.work/r.heat.time,'W',0],
      ['Peak sampled shaft power',r=>peakShaft(r.heat),'W',0],
      ['Plant efficiency η',r=>r.car.engine.eta*100,'%',1]
    ];
    return `<div class="rl-box rl-table"><h2>${b?'Run comparison':'Setup and measurements'}</h2>
      <p>${b?'Differences show A minus B. Match the test type, route and duration to isolate a design change.':'Record another test or race to compare results here.'}</p>
      <div><table><thead><tr><th>Measurement</th><th>Run A</th>${b?'<th>Run B</th><th>A − B</th>':''}</tr></thead><tbody>
        ${rows.map(([label,get,unit,n])=>{
          const va=get(a),vb=b?get(b):null;
          const render=v=>v==null?'—':unit?fmt(v,n)+' '+unit:v;
          const delta=va-vb;
          return `<tr><td>${label}</td><td>${render(va)}</td>${b?'<td>'+render(vb)+'</td><td>'+(unit&&va!=null&&vb!=null?(delta>0?'+':'')+render(delta):'—')+'</td>':''}</tr>`;
        }).join('')}
      </tbody></table></div></div>`;
  }
  function insight(a,b) {
    const diff=a.heat.peak-b.heat.peak, aux=a.heat.aux-b.heat.aux;
    const thermal=Math.abs(diff)<0.05?'reached the same peak plant temperature':
      'peaked '+temp(Math.abs(diff))+(diff>0?' hotter':' cooler');
    const power=Math.abs(aux)<50?'the same auxiliary work':kj(Math.abs(aux))+(aux>0?' more':' less')+' auxiliary work';
    return 'Over '+fmt(a.heat.time,2)+' s, A '+thermal+' and used '+power+' compared with B.';
  }
  function results() {
    const a=selected(),b=baseRun();
    if(!a) return heading('Run log','Engineering &nbsp; / &nbsp; Session')+`<div class="rl-box rl-empty"><h2>No recorded runs yet</h2><p>Finish a race or record a bench test to review telemetry, check the thermal balance and compare car setups.</p>${button('tab0','Open test bench','rl-primary')} ${button('garage','Back to garage')}</div>`;
    const race=a.kind==='race';
    const title=a.heat.reason==='Fuel'?'Out of fuel':a.heat.failed?
      (race?'<span class="rl-gameover">Game over</span>':'Thermal shutdown'):
      !race?'Test recorded':a.score.success?'Mission complete':'Mission missed';
    return heading(title,(race?'Race debrief':'Bench debrief')+' &nbsp; / &nbsp; Run '+(ui.opts.runs.length-ui.index))+
      `<div class="rl-results">${summary(a)}
        <div class="rl-actions"><p>${b&&!a.heat.failed&&a.kind==='bench'&&b.kind==='bench'&&Math.abs(a.heat.time-b.heat.time)<0.02&&a.build.track===b.build.track
          ?'<strong>Test comparison</strong>'+insight(a,b):'<strong>Next test</strong>'+tips(a)}</p>
        <div>${button('load','Load setup')}${race?button('retry','Race again '+symbols.arrow,'rl-primary'):button('repeat','Test again '+symbols.arrow,'rl-primary')}</div></div>
        ${picker()}<div class="rl-review"><div class="rl-box">${plot()}</div>${balance(a)}</div>
        ${race?splitTable(a):''}
        ${comparison(a,b)}</div>`;
  }
  function download() {
    const a=selected();
    const data=['time_s,plant_C,coolant_C,pack_C,generated_W,rejected_W,shaft_W,speed_km_h,mass_flow_kg_s,fluid_velocity_m_s,pump_rpm,fan_rpm,auxiliary_W,radiator_W,jacket_W,pack_to_coolant_W,fuel_used_kg,battery_input_J'];
    for(const row of a.heat.history)
      data.push(row.map((v,i)=>i===3&&!a.car.bat?'':v.toFixed(5)).join(','));
    const url=URL.createObjectURL(new Blob([data.join('\n')],{type:'text/csv'}));
    const link=document.createElement('a');
    link.href=url;link.download='redline-'+a.kind+'-'+(ui.opts.runs.length-ui.index)+'.csv';link.click();
    window.setTimeout(()=>URL.revokeObjectURL(url),1000);
  }
  function paint(page) {
    cancelAnimationFrame(ui.frame);
    ui.size?.disconnect();
    if(page===1 && ui.page!==1) ui.source=ui.page;
    ui.page=page;ui.hover=null;ui.legend='';
    ui.root.innerHTML=page===0?benchHTML():page===1?equations():results();
    ui.container.scrollTop=0;
    const canvas=$('canvas');
    if(canvas) {
      ui.size=new ResizeObserver(()=>{if(ui) draw();});
      ui.size.observe(canvas);
      canvas.onpointermove=e=>{ui.hover=e.clientX-canvas.getBoundingClientRect().left;draw();};
      canvas.onpointerleave=()=>{ui.hover=null;draw();};
    }
    if(page===0) {
      displayBench();ui.last=performance.now();ui.frame=requestAnimationFrame(step);
    } else if(canvas) draw();
  }
  function click(e) {
    const el=e.target.closest('[data-act]');
    if(!el) return;
    const cmd=el.dataset.act, opts=ui.opts;
    if(cmd.startsWith('tab')) return paint(+cmd.slice(3));
    if(cmd.startsWith('plot')) {
      ui.chart=+cmd.slice(4);
      for(const b of ui.root.querySelectorAll('[data-act^="plot"]'))
        b.setAttribute('aria-pressed',String(b===el));
      return draw();
    }
    if(cmd==='csv') return download();
    if(cmd==='splits') {
      const panel=$('.rl-splits');
      panel.focus({preventScroll:true});
      panel.scrollIntoView({block:'start'});
      return;
    }
    if(cmd==='garage') return opts.onGarage({...opts.car.b});
    if(cmd==='load') return opts.onGarage({...selected().build});
    if(cmd==='retry') return opts.onRace({...selected().build});
    if(cmd==='repeat') {
      const run=selected();
      opts.car=run.car;
      Object.assign(ui,run.settings);
      ui.heat=Lab.begin(opts.car);ui.pending=0;ui.running=false;
      return paint(0);
    }
    if(cmd==='sixty') {
      // A repeatable comparison uses fixed settings from the same thermal start.
      ui.heat=Lab.begin(opts.car);ui.pending=0;ui.running=false;
      for(let i=0;i<3600&&!ui.heat.failed;i++) integrateBench();
    } else if(cmd==='reset'||cmd==='toggle' && (ui.heat.failed||ui.heat.time>=119.99999)) {
      ui.heat=Lab.begin(opts.car);ui.pending=0;ui.last=performance.now();
      ui.running=cmd==='toggle';
    } else if(cmd==='toggle') {ui.running=!ui.running;ui.last=performance.now();}
    else if(cmd==='fast') ui.fast=!ui.fast;
    else if(cmd==='save' && ui.heat.time>0) {
      ui.running=false;
      const s=ui.heat,c=opts.car;
      const id='bench-'+Date.now()+'-'+Math.random().toString(36).slice(2,8);
      const run={id,kind:'bench',build:{...c.b},car:c,heat:s,
        settings:{...ui.applied}};
      ui.heat=Lab.begin(c); ui.pending=0;
      return opts.onSave(run);
    }
    displayBench();
  }
  function open(container,opts) {
    close();
    const root=document.createElement('section');
    root.className='rl-lab';
    container.replaceChildren(root);
    ui={root,container,opts,page:0,source:0,index:0,base:opts.runs.length>1?1:-1,chart:0,
      speed:130,load:55,pump:100,fan:opts.car.b.fan?100:0,
      heat:Lab.begin(opts.car),running:true,pending:0,paint:0,fast:false};
    root.onclick=click;
    root.oninput=e=>{
      const k=e.target.dataset.control;
      if(k) {ui[k]=+e.target.value;displayBench();}
    };
    root.onchange=e=>{
      const k=e.target.dataset.choice;
      if(k) {
        const prev=ui.index;
        ui[k]=+e.target.value;
        if(ui.base===ui.index) ui.base=prev;
        paint(2);
      }
    };
    paint(opts.mode==='results'?2:0);
  }
  function close() {
    if(!ui) return;
    cancelAnimationFrame(ui.frame);ui.size?.disconnect();
    ui.root.remove();
    ui=null;
  }
  function audit(obj) {
    if(!ui || !obj) return;
    const found=ui.opts.runs.find(r=>r.id===obj.id);
    if(!found) return;
    found.audit=obj;
    if(ui.page===2&&found===selected()&&$('.rl-audit')) $('.rl-audit').innerHTML=auditHTML(found);
  }
  return {open,close,audit};
})();

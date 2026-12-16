// One WebGL context per browser session. Rebuild on part changes, not on each frame.
const World = (() => {
 let renderer,scene,camera,host,car,scenery,mode,garageUpdate,sim,observer,cars,frame;
 let heading=Math.atan2(-5.7,-4.1), elevation=.365, dragging=null, gKey='';
 let flip=0, underside=false,flipTime=0,inspectHeading=0,inspectTilt=0,particles,shadows=[];
 let beams,effects,thrust=0,reduced=false,rivalEffects=[];
 let install=null,orbitAt=0,lastDraw=0;
 const reducedMotion=typeof GameMotion==='undefined'?matchMedia('(prefers-reduced-motion: reduce)'):GameMotion;
 let pixelCap=1.5,lastCost=0,startedAt=0,quality;
 function release(object) {
   const freed=new Set();
   function dispose(asset){
     if(!asset||freed.has(asset))return;
     freed.add(asset);asset.dispose?.();
   }
   object.traverse(o=>{
     if(o.isInstancedMesh)dispose(o);
     dispose(o.geometry);
     if(o.material)for(const m of [o.material].flat()){
       for(const v of Object.values(m))if(v?.isTexture)dispose(v);
       dispose(m);
     }
   });
   dispose(object.background);dispose(object.environment);
 }
 function hide(){
   mode=null;gKey='';dragging=null;flip=flipTime=0;underside=false;beams=particles=effects=install=null;thrust=lastDraw=0;shadows=[];rivalEffects=[];
   if(frame)cancelAnimationFrame(frame);
   observer?.disconnect();
   renderer?.domElement.remove();
   if(scene){release(scene);scene.clear();}
   renderer?.renderLists?.dispose();
   scene=camera=car=scenery=cars=host=sim=null;
 }
 function init(node,kind){
   hide();
   if(!renderer){
     renderer=new THREE.WebGLRenderer({antialias:true,alpha:false,powerPreference:'high-performance'});
     const el=renderer.domElement;
     el.setAttribute('aria-label','3D car and road');
     el.addEventListener('pointerdown',e=>{
       if(mode!=='garage')return;
       stopInstall();
       dragging={x:e.clientX,y:e.clientY,heading,elevation,inspectHeading,inspectTilt};
       el.setPointerCapture(e.pointerId);
     });
     el.addEventListener('lostpointercapture',()=>{
       dragging=null;orbitAt=performance.now()+4100;
       if(mode==='garage')invalidate();
     });
     reducedMotion.addEventListener?.('change',()=>{if(mode==='garage')invalidate()});
     el.addEventListener('pointermove',e=>{
       if(!dragging||mode!=='garage')return;
       if(underside){
         inspectHeading=Lab.clamp(dragging.inspectHeading-(e.clientX-dragging.x)*.004,-.38,.38);
         inspectTilt=Lab.clamp(dragging.inspectTilt+(e.clientY-dragging.y)*.003,-.35,.29);
         invalidate();return;
       }
       heading=dragging.heading-(e.clientX-dragging.x)*.009;
       elevation=Lab.clamp(dragging.elevation+(e.clientY-dragging.y)*.005,.085,.83);
       invalidate();
     });
     el.addEventListener('webglcontextlost',e=>{
       e.preventDefault();toast('Graphics interrupted. Refresh to reload the 3D view.');
     });
   }
   mode=kind;host=node;
   scene=new THREE.Scene();camera=new THREE.PerspectiveCamera(47,1,.055,kind==='garage'?100:950);
   node.replaceChildren(renderer.domElement);
   observer=new ResizeObserver(size);observer.observe(host);
   lastCost=0;startedAt=performance.now();quality=kind==='race'?1:1.5;
 }
 function size(){
   if(!host||!host.clientHeight||!host.clientWidth)return;
   const w=host.clientWidth,h=host.clientHeight;
   camera.aspect=w/h;
   // Reserve the lower part of a phone for touch pedals and telemetry.
   if(mode==='race'){
     const offset=w<=540 ? Lab.clamp(320/h-.25,.08,.215) : w<=740 ? .058 : .038;
     camera.setViewOffset(w,h,0,Math.round(h*offset),w,h);
   }
   pixelCap=Math.min(devicePixelRatio||1,quality,Math.sqrt((mode==='race'?1760000:2600000)/(w*h)));
   renderer.setPixelRatio(pixelCap);renderer.setSize(w,h,false);
   if(mode==='garage') invalidate();
   else if(sim)raceFrame(sim,0);
 }
 function inspect(on){
   if(mode!=='garage'||on===underside)return;
   if(install&&install.cooling!==on)stopInstall();
   underside=on;flipTime=performance.now();inspectHeading=inspectTilt=0;
   orbitAt=flipTime+2400;
   invalidate();
 }
 function invalidate(){
   if(frame)cancelAnimationFrame(frame);
   frame=requestAnimationFrame(drawGarage);
 }
 function drawGarage(now){
   frame=0;if(mode!=='garage'||!car)return;
   const elapsed=Math.max(0,(now-flipTime)/1000);
   const target=+underside,still=reducedMotion.matches;
   if(!install&&!dragging&&lastDraw&&now-lastDraw<31){invalidate();return;}
   const delta=Math.min(.08,Math.max(0,(now-lastDraw)/1000));
   lastDraw=flipTime=now;
   if(!still&&!dragging&&!underside&&!flip&&!install&&now>orbitAt){
     const ramp=Math.min(1,(now-orbitAt)/950);
     heading=(heading+delta*.094*ramp)%(2*Math.PI);
   }
   flip=still?target:
     Lab.clamp(flip+Math.sign(target-flip)*elapsed/(install?.48:1.04),0,1);
   const mix=flip*flip*(3-2*flip),roll=Math.PI*mix;
   const blend=(a,b)=>a+(b-a)*mix;
   const aspect=camera.aspect;
   const sideView=Math.abs(Math.sin(heading));
   const normalFov=Math.max(27.8+Math.max(0,.68-sideView)*3.1,2*Math.atan(.462/aspect)*180/Math.PI);
   const trayFov=2*Math.atan(Math.max(1.48,2.37/aspect)/7.43)*180/Math.PI;
   camera.fov=blend(normalFov,trayFov)+Math.sin(roll)*3;
   const zoom=blend(1+Math.max(0,elevation-.36)*.42+Math.max(0,elevation-.48)*.26,1);
   const elev=blend(elevation,1.25+inspectTilt);
   const angle=-Math.PI/2+inspectHeading;
   const az=heading+mix*Math.atan2(Math.sin(angle-heading),Math.cos(angle-heading));
   const dist=7.43*zoom;
   const rise=Math.sin(roll)*.73;
   car.rotation.z=-roll;
   car.position.set(-.44*Math.sin(roll),.44*(1-Math.cos(roll))+.34*mix+rise,0);
   for(const sh of shadows)sh.visible=flip<.08;
   const action=install;
   if(action){
     const t=action.time(now);
     if(t>=1.9)stopInstall();
     else action.pose(t,now,az,elev,dist,rise,mix);
   }
   if(!install){
     Vehicle.inspect(car,mix>.15?now/1000:null);
     camera.position.set(Math.sin(az)*dist*Math.cos(elev),blend(.21*zoom,1.37)+dist*Math.sin(elev)+rise,
       Math.cos(az)*dist*Math.cos(elev)-.1*mix);
     camera.lookAt(0,blend(.22,1.37)+rise,blend(-.09,.08));
   }
   camera.updateProjectionMatrix();
   garageUpdate?.(now/1000);renderer.render(scene,camera);
   if(install||flip!==target||underside||(!still&&!dragging))invalidate();
 }
 function reset(){
   stopInstall();
   heading=Math.atan2(-5.7,-4.1);elevation=.365;inspectHeading=inspectTilt=0;
   orbitAt=performance.now()+4100;invalidate();
 }
 const coolingPart=key=>['pump','tank','plate','rad','fan'].includes(key);
 function installDelay(key){
   if(mode!=='garage'||!car||reducedMotion.matches||!car.userData.motion.config.catalog?.parts?.includes(key))return 0;
   return Math.abs(+coolingPart(key)-flip)*.48;
 }
 function stopInstall(){
   if(!install)return;
   install.finish();
   install=null;
 }
 function showCar(node,c,color,changedKey=null){
   const key=JSON.stringify(c.b);
   if(mode==='garage'&&gKey===key)return;
   if(mode!=='garage'){
     init(node,'garage');garageUpdate=Vehicle.garage(scene);
   }
   stopInstall();
   gKey=key;
   const part=car&&!reducedMotion.matches&&c.catalog?.parts?.includes(changedKey)?changedKey:null;
   const delay=installDelay(part);
   const previous=car;
   if(previous&&!part){scene.remove(previous);release(previous);}
   car=Vehicle.make(c,color,'07',true,part);
   shadows=[];car.traverse(o=>{if(o.name==='contactShadow')shadows.push(o);});
   scene.add(car);
   if(part){
     car.visible=false;
     install=assembly(part,c,previous,delay);
   }
   orbitAt=Math.max(orbitAt,performance.now()+(part?2790+1000*delay:1300));
   size();invalidate();
 }
 // Keep the outgoing assembly intact until it has cleared the socket, then
 // show the new chassis. Only the selected assembly moves on either chassis.
 // All camera changes are transient. The user's orbit and tilt stay untouched.
 function assembly(key,c,previous,delay){
   const wing=key==='front'||key==='rear',engine=key==='engine';
   const cooling=coolingPart(key),wheels=key==='tires'||key==='brakes';
   const drive=key==='drive'||key==='diff';
   const empty=(key==='plate'||key==='fan')&&!c.b[key];
   const batch=particleBatch(car,true,288),orientation=new THREE.Quaternion();
   const seat=engine?1.12:wing?.94:.93;
   const duration=wing?.475:.128;
   const mounts=[];
   const tail=[.635,.85,.984][c.b.rear];
   const side=Math.sin(heading)>0?1:-1;
   const near=Math.cos(heading)<0?-1:1;
   const front=near<0;
   const axle=key==='drive'?0:c.b.drive===0?-1.35:c.b.drive===1?1.39:0;
   const socket={pump:[.307,-.247,.026],tank:[.319,-.246,-.604],
      rad:[-.292,-.252,-.537],fan:[-.292,-.275,-.537],plate:[.314,-.226,.679]}[key];
   // Target, magnification and elevation for each operation. Keep the pivot
   // and incoming part both visible while the camera closes on the socket.
   const focus=cooling?[-socket[0],1.61,socket[2],key==='rad'?2.12:2.64,1.04]:
     engine?[0,1,1.02,1.72,.41]:
     key==='front'?[0,.35,-2.08,1.68,near===1?.69:.46]:
     key==='rear'?[0,tail-.052,2,1.59,near===-1?.64:.41]:
     key==='body'?[side*.42,.509,.08,1.72,.37]:
     wheels?[side*1.12,.458,front?-1.35:1.39,key==='tires'?2.08:2.55,.193]:
     [side*.13,.662,axle,axle===0?1.36:1.86,.48];
   if(cooling)mounts.push(socket);
   else for(const d of [-1,1]){
     if(engine)mounts.push([d*.344,.649,1.007]);
     if(key==='front')mounts.push([d*.104,.173,-2.082]);
     if(key==='rear')mounts.push([d*.165,tail+.033,1.884]);
     if(key==='body')mounts.push([d*.826,.216,-.41],[d*.826,.216,.46]);
     if(wheels)mounts.push([d*1.059,.345,-1.35],[d*1.059,.345,1.39]);
     if(drive){
       if(c.b.drive!==1)mounts.push([d*.432,.421,-1.35]);
       if(c.b.drive!==0)mounts.push([d*.432,.421,1.39]);
     }
   }
   const count=wing?53:cooling?28:19;
   const seeds=Array.from({length:count},(_,i)=>{
     const a=i*2.4,r=.75+Math.random()*(wing?2.63:1.14);
     return {x:Math.sin(a)*r,y:.47+Math.random()*(wing?2.66:1.59),z:Math.cos(a)*r,
       birth:i/count*duration,life:.135+Math.random()*(wing?.266:.173)};
   });
   const priorShadows=[];
   previous.traverse(o=>{if(o.name==='contactShadow')priorShadows.push(o);});
   const smooth=n=>{const q=Lab.clamp(n,0,1);return q*q*(3-2*q);};
   const tilt=wing?(key==='front'?.31:-.31):wheels?-.095*near:-.31*near;
   const targetAngle=side*(Math.PI/2+tilt);
   const turn=Lab.clamp(Math.atan2(Math.sin(targetAngle-heading),Math.cos(targetAngle-heading)),
        wheels?-.95:-.78,wheels?.95:.78);
   const travel=new THREE.Vector3();
   function aim(t,az,elev,dist,rise,mix,active) {
     const strength=smooth(t/.36)*(1-smooth((t-1.37)/.53));
     const blend=(a,b)=>a+(b-a)*strength;
     elev=blend(elev,focus[4]);
     az+=cooling?0:strength*turn;
     const m=active.userData.motion;
     let item=m.moving;
     if(wheels){
       const w=m.wheels.find(o=>o.front===front&&Math.sign(o.hub.position.x)===side);
       item=key==='tires'?w.rim:w.rotor;
     }
     // Follow part of the lift. Keep the mount itself in frame throughout.
     if(item)travel.copy(item.position);
     else travel.set(0,0,0);
     const follow=1-smooth((t-.30)/.15)+smooth((t-.50)/.17);
     travel.x*=follow;travel.z*=follow;
     // Interpolate independently of mesh visibility during the hand-off,
     // including fitting a fan to a previously empty mount or removing it.
     const lift=smooth((t-.08)/.37)*(1-smooth((t-.5)/(seat-.5)));
     const fy=focus[1]+lift*(engine?.42:wing?.34:cooling?.114:drive?.28:key==='body'?.22:.11);
     const fz=focus[2]+travel.z*(cooling?.19:.31);
     const x=(focus[0]+travel.x*.36)*strength,y=blend(.22+1.15*mix+rise,fy),z=blend(-.09+.17*mix,fz);
     const h=blend(.21+1.16*mix+rise,fy);
     dist=blend(dist,7.43);
     const zoom=blend(1,focus[3]);
     const radians=2*Math.atan(Math.tan(camera.fov*Math.PI/360)/zoom);
     camera.fov=radians*180/Math.PI;
     camera.position.set(x+Math.sin(az)*dist*Math.cos(elev),h+dist*Math.sin(elev),
       Math.cos(az)*dist*Math.cos(elev)+blend(-.1*mix,fz));
     camera.lookAt(x,y,z);
   }
   function removePrevious(){
     if(!previous)return;
     scene.remove(previous);release(previous);previous=null;
   }
   function finish(){
     removePrevious();car.visible=true;
     Vehicle.fit(car,key,2,false,side);
     batch.dispose();
   }
   function pose(t,now,az,elev,dist,rise,mix) {
     const outgoing=t<.475&&previous!==null;
     const active=outgoing?previous:car;
     if(outgoing){
       previous.rotation.copy(car.rotation);previous.position.copy(car.position);
       for(const shadow of priorShadows)shadow.visible=flip<.08;
     }else removePrevious();
     car.visible=!outgoing;
     Vehicle.inspect(active,mix>.15?now/1000:null);
     Vehicle.fit(active,key,t,outgoing,side);
     aim(t,az,elev,dist,rise,mix,active);
     if(!outgoing)flare(t);
   }
   // A short sweep of light traces the opening, followed by a shower of
   // sparks at the weld points. An empty fan/plate receives a cool pulse.
   function flare(t){
     const age=t-seat-(wing?.015:0);
     orientation.copy(car.quaternion).invert().multiply(camera.quaternion);
     batch.begin(orientation);
     const up=cooling?-1:1;
     const tint=cooling?0x50e5ff:wing?0xffae3a:0xffcb77;
     for(const [x,y,z] of mounts){
       if(age<.26&&age>-.46&&(cooling||wheels||engine||drive)){
         const intensity=Math.sin(Math.PI*(age+.46)/.72);
         const radius=(cooling?(key==='pump'?.226:.32):wheels?.24:.157)*(1+age*.6);
         for(let i=0;i<20;i++){
           const a=i*Math.PI/10+t*3,b=a+.211;
           const a1=radius*Math.cos(a),a2=radius*Math.sin(a);
           const b1=radius*Math.cos(b),b2=radius*Math.sin(b);
           const color=cooling?0x27ddff:0xfdaf56;
           batch.trail(x+(wheels?0:a1),y+(wheels?a1:0),z+a2,
             wheels?0:b1-a1,wheels?b1-a1:0,b2-a2,.026,color,intensity);
         }
       }
       const seam=wing?(key==='front'?-.125:.164):0;
       if(age>=0&&age<duration+.09){
         const strength=(.89+.11*Math.sin(age*71))*Math.min(1,(duration+.09-age)*11);
         const nz=z+seam*Math.min(1,age/duration);
         batch.puff(x,y,nz,.48,.35,0,wing?0x66bcff:tint,strength*.84);
         batch.puff(x,y,nz,.165,.133,0,0xffffff,strength);
         batch.puff(x,y,nz,.54,.025,0,0xdeefff,strength*.89);
       }
       if(empty)continue;
       for(const p of seeds){
         const u=age-p.birth;
         if(u<=0||u>=p.life)continue;
         const sx=x+p.x*u,sy=y+up*(p.y-4.905*u)*u,sz=z+seam*p.birth/duration+p.z*u;
         if(up*sy<.018)continue;
         const alpha=1-(u/p.life)**2;
         batch.trail(sx,sy,sz,.054*p.x,up*.054*(p.y-9.81*u),.054*p.z,.019,tint,alpha);
         batch.puff(sx,sy,sz,.035,.035,0,0xfff5d8,alpha);
       }
     }
     batch.end();
   }
   const start=performance.now()+delay*1000;
   const time=now=>reducedMotion.matches?2:Math.max(0,(now-start)/1000);
   return {time,pose,finish,cooling};
 }
 // Spray is emitted in world coordinates and falls back to the road. Each
 // surface has its own color and persistence. Nearby cars kick up spray too.
 function wake(index){
   const count=480,coords=new Float32Array(count*3),buf=new THREE.BufferGeometry();
   const positions=new THREE.BufferAttribute(coords,3).setUsage(THREE.DynamicDrawUsage);
   buf.setAttribute('position',positions);
   const canvas=document.createElement('canvas');canvas.width=canvas.height=32;
   const ctx=canvas.getContext('2d');
   const grad=ctx.createRadialGradient(16,16,0,16,16,16);
   grad.addColorStop(0,'#fff');grad.addColorStop(.46,'#ffffffbe');grad.addColorStop(1,'#fff0');
   ctx.fillStyle=grad;ctx.fillRect(0,0,32,32);
   const material=new THREE.PointsMaterial({size:[.122,.079,.078,.114][index],
      map:new THREE.CanvasTexture(canvas),color:[0xe1af77,0xcaddeb,0xb5afac,0xf4fbff][index],
      transparent:true,depthWrite:false,opacity:.64});
   const points=new THREE.Points(buf,material);
   points.frustumCulled=false;scene.add(points);
   const drops=Array.from({length:count},()=>({y:-1}));let n=0;
   return (state,dt)=>{
     if(dt<=0)return;
     for(const driver of [state,...state.rivals]){
       if(state.burst!=null||driver.finished||driver.retired||driver.v<3)continue;
       const edge=Math.abs(driver.u)>6.1;
       const slide=driver.drift||0;
       const driftSpray=slide*(index===1?15:index===3?12:0);
       const rate=((edge?14:index===1?6:index===3?4:driver.brake>.8?1:0)+driftSpray)*Math.min(1,driver.v/26);
       const q=rate*dt*60;
       for(let k=0;k<Math.min(36,Math.floor(q+Math.random()));k++){
         const side=n%2?1:-1;
         const x=driver.u+side*(.69+Math.random()*.29)-slide*(driver.driftSide||0)*.77;
         const loc=state.road.at(driver.s-1.7-Math.random()*Math.min(1,driver.v*dt),x);
         const speed=driver.v*.11;
         const p=drops[n];n=(n+1)%count;
         const out=side*(.5+Math.random()*(1.8+slide*2.24));
         p.x=loc.x;p.z=loc.z;p.y=.06;p.vx=loc.dx*speed-loc.dz*out;p.vz=loc.dz*speed+loc.dx*out;
         p.vy=(edge?4.5:2.8+slide*1.89)*Math.random();
       }
     }
     let i=0;
     for(const p of drops){
       if(p.y<=0)continue;
       p.x+=dt*p.vx;p.z+=dt*p.vz;p.y+=p.vy*dt;p.vy-=dt*11;
       positions.setXYZ(i++,p.x,p.y,p.z);
     }
     positions.needsUpdate=true;buf.setDrawRange(0,i);
   };
 }
 // A cloud of textured cards is one draw call. Positions are authored in
 // chassis metres. Every card keeps the camera's right/up axes, even as
 // the car rotates into a slide. No individual meshes or per-frame textures.
 function particleBatch(parent,lit,capacity) {
   const beam=lit==='beam';
   const canvas=document.createElement('canvas');canvas.height=96;canvas.width=beam?192:96;
   const ctx=canvas.getContext('2d');
   const img=ctx.createImageData(96,96),bytes=img.data;
   for(let y=0;y<96;y++) for(let x=0;x<96;x++){
     const u=(x-47.5)/47.5,w=(y-47.5)/47.5;
     const r=Math.hypot(u,w);
     const grain=.68+.18*Math.sin(8*u-3*w)*Math.cos(11*w+5*u)
                 +.075*Math.sin(24*u+w)*Math.sin(18*w+7*u);
     const a=beam ? Math.max(0,1-r*r)**2.85 :
       lit ? Math.pow(Math.max(0,1-r),2.35) :
       Math.pow(Math.max(0,1-r*r),2.3)*grain;
     const k=4*(x+96*y);
     bytes[k]=bytes[k+1]=bytes[k+2]=255;bytes[k+3]=Math.round(255*a);
   }
   ctx.putImageData(img,0,0);
   if(beam){
     // The atlas's second cell bakes the lens spread into its alpha.
     // A rectangular card then has a smooth cone with no diagonal seam.
     for(let y=0;y<96;y++)for(let x=0;x<96;x++){
       const d=1-y/95,spread=.13+.87*d;
       const cross=(x-47.5)/(47.5*spread);
       const falloff=Math.max(0,1-cross*cross)**2*Math.sin(Math.PI*d**.69)**1.44;
       bytes[4*(x+96*y)+3]=Math.round(255*falloff);
     }
     ctx.putImageData(img,96,0);
   }
   const map=new THREE.CanvasTexture(canvas);
   const geom=new THREE.BufferGeometry(),index=[],uv=[];
   for(let n=0;n<capacity;n++){
     const i=n*4;index.push(i,i+1,i+2,i,i+2,i+3);
     uv.push(0,0,1,0,1,1,0,1);
   }
   geom.setIndex(index);
   geom.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));
   const tex=geom.getAttribute('uv');
   if(beam)tex.setUsage(THREE.DynamicDrawUsage);
   const pos=new THREE.BufferAttribute(new Float32Array(capacity*12),3).setUsage(THREE.DynamicDrawUsage);
   const rgba=new THREE.BufferAttribute(new Float32Array(capacity*16),4).setUsage(THREE.DynamicDrawUsage);
   geom.setAttribute('position',pos);geom.setAttribute('color',rgba);
   const mat=new THREE.MeshBasicMaterial({map,vertexColors:true,transparent:true,
     depthWrite:false,fog:false,blending:lit?THREE.AdditiveBlending:THREE.NormalBlending});
   const mesh=new THREE.Mesh(geom,mat);
   mesh.frustumCulled=false;mesh.renderOrder=lit?5:4;
   mesh.name=lit==='beam'?'Running lights':lit?'Exhaust and sparks':'Tire and thermal plumes';parent.add(mesh);
   const t=new THREE.Vector3(),b=new THREE.Vector3(),right=t.clone(),up=t.clone(),normal=t.clone();
   const palette=new Map();
   let count=0;
   function begin(q){
     count=0;
     right.set(1,0,0).applyQuaternion(q);up.set(0,1,0).applyQuaternion(q);
     normal.crossVectors(right,up);
   }
   function stamp(x,y,z,rgb,a,cone=false){
     if(count>=capacity || a<.004)return;
     let color=palette.get(rgb);
     if(!color){color=new THREE.Color(rgb);palette.set(rgb,color);}
     const i=count++*4;
     if(beam){
       const left=cone?.5:0;
       tex.setXY(i,left,0);tex.setXY(i+1,left+.5,0);
       tex.setXY(i+2,left+.5,1);tex.setXY(i+3,left,1);
     }
     pos.setXYZ(i,x-t.x-b.x,y-t.y-b.y,z-t.z-b.z);
     pos.setXYZ(i+1,x+t.x-b.x,y+t.y-b.y,z+t.z-b.z);
     pos.setXYZ(i+2,x+t.x+b.x,y+t.y+b.y,z+t.z+b.z);
     pos.setXYZ(i+3,x-t.x+b.x,y-t.y+b.y,z-t.z+b.z);
     for(let j=i;j<i+4;j++)rgba.setXYZW(j,color.r,color.g,color.b,a);
   }
   function puff(x,y,z,r,h,angle,rgb,a){
     const s=Math.sin(angle),c=Math.cos(angle);
     t.copy(right).multiplyScalar(c*r).addScaledVector(up,s*r);
     b.copy(up).multiplyScalar(c*h).addScaledVector(right,-s*h);
     stamp(x,y,z,rgb,a);
   }
   function trail(x,y,z,dx,dy,dz,r,rgb,a){
     t.set(dx*.5,dy*.5,dz*.5);
     b.crossVectors(normal,t);
     if(b.lengthSq()<1e-9)b.copy(up);
     b.setLength(r);
     stamp(x+t.x,y+t.y,z+t.z,rgb,a);
   }
   function project(x,z,c,s,rx,rz,rgb,a,cone,dx){
     t.set(c*rx,0,-s*rx);
     b.set(c*dx-s*rz,0,-s*dx-c*rz);
     stamp(x,.033,z,rgb,a,cone);
   }
   function end(){
     mesh.visible=count>0;geom.setDrawRange(0,count*6);
     if(count)pos.needsUpdate=rgba.needsUpdate=true;
     if(beam&&count)tex.needsUpdate=true;
   }
   return {begin,puff,trail,project,end,clear(){count=0;end();},
     dispose(){parent.remove(mesh);release(mesh);}};
 }
 // All headlights, taillight glows and road reflections share one additive
 // mesh. The pools follow heading but stay on the asphalt through pitch and
 // roll, so cornering or hard braking never lifts one beam off the road.
 function roadLighting(world,trackIndex,fixtures=[]){
   const wet=trackIndex===1,night=trackIndex===2;
   if(!wet&&!night)return null;
   const lights=particleBatch(world,'beam',128);
   // The scenery uses unlit materials. Two reusable point lights therefore
   // shade just the cars, using the real position and colour of each passing
   // lamp. The range fades out before we recycle a lamp for a distant post.
   const street=Array.from({length:fixtures.length?2:0},()=>{
     const source=new THREE.PointLight(0xffffff,0,23,2);
     world.add(source);return source;
   });
   const glaze=new THREE.PointLight(night?0x73bdff:0xb4d6ef,night?18:12,6.7,2);
   world.add(glaze);
   const finishes=new WeakSet();
   function shadeChassis(vehicle) {
     // A tighter wet clearcoat catches the reflected sky and overhead metal
     // lamps across the suspension, wing and round shoulders of the tires.
     vehicle.traverse(mesh=>{
       if(!mesh.material?.isMeshPhongMaterial)return;
       mesh.material.specular.setHex(night?0x626276:0x62696f);
       mesh.material.shininess=night?36:43;
     });
     finishes.add(vehicle);
   }
   function nearest(car){
     const origin=car.position,h=car.rotation.y;
     glaze.position.set(origin.x+2.3*Math.cos(h)+2.31*Math.sin(h),3.12,
       origin.z-2.3*Math.sin(h)+2.31*Math.cos(h));
     if(!street.length)return;
     let first=-1,second=-1,near=23*23,next=near;
     for(let i=0;i<fixtures.length;i++){
       const p=fixtures[i].position;
       const sq=(p[0]-origin.x)**2+(p[2]-origin.z)**2+p[1]**2;
       if(sq<near){second=first;next=near;first=i;near=sq;}
       else if(sq<next){second=i;next=sq;}
     }
     for(let i=0;i<2;i++){
       const post=fixtures[i?second:first],source=street[i];
       if(!post){source.intensity=0;continue;}
       source.position.fromArray(post.position);
       source.color.setHex(post.color);
       source.intensity=night?291:205;
     }
   }
   return (vehicles,drivers,cam)=>{
     lights.begin(cam.quaternion);
     if(vehicles.length)nearest(vehicles[0]);
     for(let i=0;i<vehicles.length;i++){
       const car=vehicles[i];
       if(!finishes.has(car))shadeChassis(car);
       if(!car.visible)continue;
       const range=car.position.distanceToSquared(cam.position);
       if(range>145*145)continue;
       const {lamps}=car.userData.motion;
       if(!lamps)continue;
       const {tail,width,nose,rise}=lamps;
       const heading=car.rotation.y,s=Math.sin(heading),c=Math.cos(heading);
       const brake=Lab.clamp(drivers[i]?.brake||0,0,1);
       const gain=1-Math.max(0,(range-3600)/17425);
       const rearGain=.46+.54*brake;
       const wx=(x,z)=>car.position.x+c*x+s*z;
       const wz=(x,z)=>car.position.z-s*x+c*z;
       const pool=(x,z,rx,rz,tint,amount,dx=0)=>
          lights.project(wx(x,z),wz(x,z),c,s,rx,rz,tint,amount*gain,dx!==0,dx);
       const spot=(x,y,z,w,h,tint,amount)=>
          lights.puff(wx(x,z),y-car.rotation.x*z+car.rotation.z*x,wz(x,z),w,h,0,tint,amount*gain);
       const tailColor=0xff2313,white=night?0xb6deff:0xc7edff;
       const visible=(cam.position.x-car.position.x)*s+(cam.position.z-car.position.z)*c;
       for(let d=-1;d<=1;d+=2){
         // A wide, cool throw plus a brighter core close to each lens.
         pool(d*1.37,-12.17,6.15,10.31,white,night?.236:.121,d*.66);
         pool(d*.98,-5.21,2.48,3.26,0xe7f7ff,night?.32:.143,d*.29);
         if(visible<1.2){
           spot(d*nose,rise,-2.224,.58,.36,white,.79);
           spot(d*nose,rise,-2.224,.37,.081,0xffffff,.99);
         }
         if(visible>-.3){
           const x=d*width;
           spot(x,tail-.039,2.247,.48,.23,tailColor,rearGain*.83);
           spot(x,tail-.039,2.252,.23,.049,0xff5229,rearGain);
           if(brake>.01)spot(x,tail-.039,2.252,.57,.024,0xff4930,brake*.8);
           // Short, broken red streaks sit directly beneath the wing LEDs.
           const intensity=(wet?.61:.41)*rearGain;
           pool(x,2.68,.385,.936,tailColor,intensity);
           pool(x,2.835,.12,.958,0xff4927,intensity*.83);
           for(let j=0;j<3;j++)pool(x+d*.036*Math.sin(j*15+heading*8),
             2.45+j*.216,.165+.071*j,.082,0xff6754,intensity*.5);
         }
       }
       if(visible>-.3){
         spot(0,.29,2.027,.43,.42,tailColor,.58+brake*.37);
         spot(0,.29,2.038,.52,.044,0xff7152,rearGain*.64);
         pool(0,2.375,.72,.662,tailColor,rearGain*.74);
         pool(0,2.616,.19,.879,0xff5236,rearGain*.45);
       }
     }
     lights.end();
   };
 }
 // Twin contact patches leave short, fading scuffs on dry asphalt. Samples
 // stay on the ground instead of following the car or cutting across turns.
 function tireMarks(index){
   if(index===1||index===3)return null;
   const capacity=64,history=Array.from({length:capacity},()=>({time:-10}));
   const geo=new THREE.BufferGeometry(),indices=[];
   const pos=new THREE.BufferAttribute(new Float32Array(capacity*8*3),3).setUsage(THREE.DynamicDrawUsage);
   const rgba=new THREE.BufferAttribute(new Float32Array(capacity*8*4),4).setUsage(THREE.DynamicDrawUsage);
   for(let k=0;k<capacity*8;k+=4)indices.push(k,k+1,k+2,k,k+2,k+3);
   geo.setIndex(indices);geo.setAttribute('position',pos);geo.setAttribute('color',rgba);
   const mat=new THREE.MeshBasicMaterial({transparent:true,vertexColors:true,
     depthWrite:false,side:THREE.DoubleSide,forceSinglePass:true});
   const skid=new THREE.Mesh(geo,mat);
   skid.name='Rear tire marks';skid.frustumCulled=false;skid.renderOrder=-2;scene.add(skid);
   let cursor=0,latest=-10;
   function edge(i,s,side,age){
     const a=side*.813,d=.144,x=s.x+s.cs*a,z=s.z-s.sn*a;
     pos.setXYZ(i,x-s.cs*d,.016,z+s.sn*d);
     pos.setXYZ(i+1,x+s.cs*d,.016,z-s.sn*d);
     const alpha=s.ink*Math.max(0,1-age/1.3);
     rgba.setXYZW(i,.025,.026,.03,alpha);rgba.setXYZW(i+1,.025,.026,.03,alpha);
   }
   return (car,dt,time,amount)=>{
     if(amount>.04&&dt>0){
       const s=history[cursor],yaw=car.rotation.y;
       s.cs=Math.cos(yaw);s.sn=Math.sin(yaw);
       s.x=car.position.x+1.39*s.sn;s.z=car.position.z+1.39*s.cs;
       s.ink=amount*.72;s.time=latest=time;
       cursor=(cursor+1)%capacity;
     }
     if(time-latest>1.3){skid.visible=false;return;}
     let n=0;
     for(let j=0;j<capacity;j++){
       const a=history[j],b=history[(j+1)%capacity];
       if(time-a.time>1.3||a.time>=b.time||b.time-a.time>.19||
          (a.x-b.x)**2+(a.z-b.z)**2>76)continue;
       for(let side=-1;side<2;side+=2){
         edge(n,a,side,time-a.time);edge(n+2,b,side,time-b.time);n+=4;
       }
     }
     skid.visible=n>0;geo.setDrawRange(0,n/4*6);pos.needsUpdate=rgba.needsUpdate=true;
   };
 }
 function raceEffects(car,c,rival=false){
   const clouds=particleBatch(car,false,rival?42:86),light=particleBatch(car,true,rival?48:112);
   const orientation=new THREE.Quaternion(),index=c.b.track;
   const marks=tireMarks(index),wet=index===1,snow=index===3;
   const {sin,cos,PI}=Math,clamp=Lab.clamp;
   // Fixed sequences keep a frozen frame or a resized canvas deterministic.
   const random=i=>{const x=sin(i*12.9898+4.76)*43758.545;return x-Math.floor(x);};
   const sparks=Array.from({length:rival?0:37},(_,i)=>{
     const angle=2*PI*random(i),speed=1.4+random(i+82)*3.1;
     return {vx:cos(angle)*speed,vy:1+3.75*random(i+51),vz:sin(angle)*speed*.83,
       life:.23+.48*random(i+26),color:i%3===0?0xff6636:0xffcc66};
   });
   const smokeColor=wet?0xe1edf3:snow?0xf1f8ff:0xc9c8c6;
   const sootRamp=[0xf2f2f0,0xe5e3dd,0xd6d2cd,0xc6c1bd,0xb6b0ab,0xa19b98,
     0x8a8581,0x736e6a,0x5f5b59,0x494749,0x343337,0x28282a];
   function rainMist(state,time,drift,yaw){
     if(!wet||state.v<6)return;
     const level=clamp((state.v-6)/36,0,1)*(1-.6*drift);
     const tint=state.brake>.1?0xf3d8d2:0xd5ecfa;
     for(let d=-1;d<=1;d+=2)for(let j=0;j<8;j++){
       const age=(time*(2.06+state.v*.024)+j/8+.21*(d+1))%1;
       const dist=age*(1.51+.97*level);
       const wave=sin(time*5.73+j*3.43+d);
       const r=.15+.507*age;
       const x=d*(.839+.39*age)+sin(yaw)*dist+wave*.087*age;
       const y=.112+age*(.135+.23*level+.102*wave);
       clouds.puff(x,y,1.6+cos(yaw)*dist,r,r*.75,j+time,tint,
         (rival?.42:.27)*level*(1-age*age));
     }
   }
   function slidePlumes(state,time,drift,yaw){
     const slip=clamp((state.slip||0)*.31,0,.36);
     const strength=Math.max(drift,slip)*clamp(state.v/11,0,1);
     if(strength<.01)return;
     const tint=state.grass&&index===0?0xd5ac80:smokeColor;
     const dx=sin(yaw),dz=cos(yaw);
     for(let side=-1;side<2;side+=2) {
       for(let i=12;i>=0;i--){
         const age=(time*2.48+i/13+(side+1)*.12)%1;
         const wave=sin(2.8*i+side+time*4);
         const distance=.08+age*1.86;
         const x=side*(.846+.35*age)+dx*distance+wave*.12*age;
         const z=1.45+dz*distance+wave*.09;
         const y=.111+age*(wet?.38:.56)+wave*.18*age;
         const radius=(.18+age*.67)*(.62+.38*strength);
         const opacity=strength*(1-age*age)*(.58+.17*wave);
         clouds.puff(x,y,z,radius,radius*.86,i+.66*time,tint,opacity);
       }
     }
   }
   function powerTrail(state,time,boost){
     if(boost<.01)return;
     const pulse=.9+.075*sin(time*28)+.025*sin(time*67);
     const hue=c.ev?0x1beaff:c.bat?0x57aaff:0x6962ff;
     const bright=boost*pulse;
     const jets=c.ev?0:(c.b.engine===2||c.b.engine===5?2:1);
     // Only combustion vehicles have a hot plume at the physical exhaust.
     for(let i=0;i<jets;i++){
       const x=(i-(jets-1)/2)*.147, length=(.55+.61*boost)*pulse;
       light.puff(x,.44,1.976,.28,.24,0,hue,.88*bright);
       light.trail(x,.44,1.89,0,-.018,length*1.30,.155,hue,bright);
       light.trail(x,.44,1.89,0,0,length*.98,.076,0xd5fbff,bright);
       for(let j=0;j<8;j++){
         const u=(time*3.6+j/8)%1;
         const w=(1-u)*.069+.018;
         light.puff(x+.022*sin(time*11+j)*u,.44-.034*u,1.982+length*u,w,w*1.9,0,
           u>.63?0xff9f4e:0xb8f6ff,(1-u*.55)*bright);
       }
     }
     for(let side=-1;side<2;side+=2){
       const x=side*(c.ev?.224:.485);
       light.puff(x,.105,1.987,.64,.171,0,hue,bright*.73);
       light.trail(x,.14,1.76,side*.091,-.053,1.57,.22,hue,bright*.85);
       if(c.ev)light.puff(x,.4,1.895,.39,.25,0,0x33dfff,bright);
       for(let i=0;i<9;i++){
         const u=(time*1.72+i/9+.25*side+1)%1;
         const h=.077+.093*random(i+17);
         const start=.32+.46*random(i+2);
         const alpha=sin(PI*u)*bright;
         light.trail(side*(start+.25*u),h,1.66+1.37*u,side*.058,.034,.39+.31*u,
           .023,i%3?hue:0xe1fcff,alpha);
       }
       if(rival)continue;
       // Slipstream accents stay on the periphery, clear of the racing line.
       for(let i=0;i<10;i++){
         const age=(time*.83+state.s*.021+i*.1+.18*side+1)%1;
         const h=.24+2.96*random(i+25*side),x=1.64+1.63*random(i+72*side);
         light.trail(side*x,h,-1.83+age*5.34,side*.027,.025,1.56,
             .018,i%3?0x9cdeff:0xffffff,bright*.69*sin(PI*age));
       }
     }
   }
   function heatPlume(state,time,age){
     const failed=age!==null;
     const raw=state.stress||0;
     const stress=failed ? .88 : raw>.14 ? Math.min(1,.16+(raw-.14)*1.41) : 0;
     if(stress<.01)return;
     const speed=failed?0:clamp(state.v/61,0,1);
     const anchor=c.b.engine===1?1.018:.896;
     const soot=clamp((stress-.4)*1.87,0,1);
     // Engine-bay steam darkens and spreads as the thermal limit approaches.
     // The car's wake carries it aft. After stopping it rises more vertically.
     for(let i=21;i>=0;i--){
       const u=(time*.79+i/22)%1;
       const wobble=sin(i*4.31+time*2.44);
       const x=(i%2?.084:-.084)+wobble*(.066+u*.201)+(.38+speed*1.12)*u*u;
       const z=1.126+.14*cos(i*2.39)+u*(.21+1.39*speed)+.105*sin(time+u*3);
       const y=anchor+u*(1.13+.60*stress)+.11*wobble*u;
       const r=(.13+.59*u)*(.72+.28*stress);
       const a=(.12+.65*stress)*(1-u*u)*Math.min(1,stress*3.7);
       const tint=sootRamp[Math.round(soot*soot*(i%3?11:7))];
       clouds.puff(x,y,z,r,r*1.19,time*.54+i,tint,a);
     }
     if(soot>0){
       const glow=soot*(failed?.25:.81)*(.93+.07*sin(time*8));
       light.puff(0,anchor+.015,1.165,.46,.32,0,0xff481c,glow);
     }
   }
   function shutdown(age){
     if(age==null||age>1.85)return;
     // Short, localized flare. The cooling failure leaves the chassis intact.
     if(age<.61){
       const t=age/.61;
       const flash=(1-t)**1.65;
       const radius=.33+.96*(1-Math.exp(-t*8));
       light.puff(0,1.074,1.10,radius*1.63,radius*.88,0,0xff5421,flash);
       for(let i=0;i<13;i++){
         const a=2*PI*random(47+i),shift=.11+(.26+random(87+i)*.41)*Math.sin(t*2.1);
         const r=(.195+.255*random(i+31))*(1+.6*t);
         const x=cos(a)*shift,y=1.063+.51*t+sin(a)*shift*.88;
         const z=1.156+random(i+52)*.28;
         clouds.puff(x,y,z,r,r*1.13,a,0xf05016,(1-t)*.94);
         light.puff(x,y+.02,z+.055,r*1.7,r*1.66,a,i%3?0xff9624:0xff4620,flash);
       }
       light.puff(0,1.06+.53*t,1.44,radius,radius*.82,0,0xffefaa,flash);
     }
     for(const p of sparks){
       if(age>=p.life)continue;
       const t=age+.027,y=1.053+t*(p.vy-4.905*t);
       if(y<0)continue;
       const alpha=1-(age/p.life)**2;
       const x=t*p.vx,z=1.07+t*p.vz;
       light.trail(x,y,z,-.087*p.vx,-.087*(p.vy-9.81*t),-.087*p.vz,.022,p.color,alpha);
       light.puff(x,y,z,.043,.043,0,0xffdf99,alpha);
     }
     if(age>.1)for(let i=0;i<10;i++){
       const u=(age-.10)/1.75,theta=i*2.4;
       const r=.175+.58*u;
       clouds.puff(sin(theta)*(.24+u*.65),1.08+u*(1.76+.55*random(i)),
         1.03+cos(theta)*u*.66,r,r*1.25,theta+age,0x484449,Math.sin(PI*u)*.79);
     }
   }
   return (state,dt,drift,yaw,boost,age,time)=>{
     // Only nearby cars need particle cards. Keep aging existing tire marks
     // after their source has retired or left the visible section of track.
     const active=!rival || (car.visible && car.position.distanceToSquared(camera.position)<130*130);
     if(marks)marks(car,dt,time,state.grass||age!==null||!active?0:drift);
     if(!active || (rival && !drift && !state.slip && !boost && !wet)){
       clouds.clear();light.clear();return;
     }
     orientation.copy(car.quaternion).invert().multiply(camera.quaternion);
     clouds.begin(orientation);light.begin(orientation);
     if(age===null){
       rainMist(state,time,drift,yaw);
       slidePlumes(state,time,drift,yaw);
       powerTrail(state,time,boost);
     }
     if(!rival){heatPlume(state,time,age);shutdown(age);}
     clouds.end();light.end();
   };
 }
 function track(node,state,color){
   init(node,'race');sim=state;
   scenery=Scenery.build(scene,state.road,state.c);
   cars=[state,...state.rivals].map((s,i)=>{
    const c=s.c||Lab.design(data,{...state.c.b,name:s.name,engine:[0,4,1,2][i],front:i%3,rear:(i+1)%3});
    const item=Vehicle.make(c,i?s.color:color,i?s.number:'07',false);
    scene.add(item);return item;
   });
   reduced=reducedMotion.matches;
   effects=raceEffects(cars[0],state.c);
   rivalEffects=cars.slice(1).map(item=>({
     draw:raceEffects(item,item.userData.motion.config,true),turn:0,boost:0
   }));
   beams=roadLighting(scene,state.c.b.track,scenery.lamps);
   particles=wake(state.c.b.track);size();
 }
 function raceFrame(state,dt){
   if(mode!=='race'||!scenery)return;
   const {road,s,u,du,v}=state;
   const now=performance.now();
   const age=Number.isFinite(state.burst)?state.burst:null;
   const clock=state.heat.time+(age||0);
   const stopping=age===null?0:Lab.clamp(age/1.2,0,1);
   const stop=stopping*stopping*(3-2*stopping);
   const drift=Lab.clamp(state.drift||0,0,1);
   const side=state.driftSide||0;
   const slide=side*drift;
   const target=Lab.clamp(state.boost||0,0,1);
   thrust=age!==null||state.stress>.14?0:thrust+(target-thrust)*(1-Math.exp(-dt*13));
   if(thrust<.002)thrust=0;
   let slipAngle=0;
   for(let i=0;i<cars.length;i++){
     const item=cars[i],driver=i?state.rivals[i-1]:state;
     item.visible=!driver.retired && !driver.finished && Math.abs((s-driver.s)-road.length*Math.round((s-driver.s)/road.length))<360;
     if(!item.visible)continue;
     const loc=road.at(driver.s,driver.u);
     const lean=Lab.clamp(Math.atan2(driver.du,Math.max(driver.v,16)),-.23,.23);
     // Yaw toward the bend while the front wheels point back across it.
     // The path and collision positions remain those of the physics solver.
     const sideways=i?Lab.clamp(driver.drift||0,0,1):drift;
     const signed=sideways*(driver.driftSide||0);
     const turn=lean*(1-.67*sideways)+signed*.577;
     if(!i)slipAngle=turn;
     else{
       const effect=rivalEffects[i-1];
       effect.turn=turn;
       effect.boost+=((driver.boost||0)-effect.boost)*(1-Math.exp(-dt*13));
       if(effect.boost<.002)effect.boost=0;
     }
     item.position.set(loc.x,0,loc.z);
     item.rotation.order='YXZ';item.rotation.y=loc.yaw-turn;
     item.rotation.x=(i?-driver.brake*.014:Lab.clamp(state.accel*.00145,-.021,.015))*(1-stop);
     item.rotation.z=Lab.clamp(loc.k*driver.v*driver.v*.0019+signed*.018,-.035,.035)*(1-stop);
     const steer=(i?Lab.clamp(loc.k*32,-1,1):state.steer)*(1-sideways)-signed;
     Vehicle.update(item,dt,age===null?driver.v:0,steer,driver.brake||0);
   }
   const narrow=Lab.clamp((.78-camera.aspect)/.38,0,1);
   const here=road.at(s,u),ahead=road.at(s+8.5,u*(.77+narrow*.15));
   const speed=Lab.clamp(v/73,0,1);
   const recoil=age===null||reduced?0:Math.exp(-age*6)*Math.sin(age*20);
   const orbit=reduced?0:stop;
   const chase=5.45+speed*.46+(camera.aspect<.95?1.45:0)+narrow*.21+
     (reduced?0:thrust*.18+drift*(.09+narrow*.77))+recoil*.21;
   const lateral=Lab.clamp(du*.083,-.4,.4)*(1-stop)-(reduced?0:slide*(.36-.24*narrow))+
     orbit*(u>=0?1.86:-1.86);
   const shake=(age===null&&!reduced)?
     (state.grass&&v>3?Math.sin(clock*90)*.046:0)+state.impact*.17*Math.sin(clock*58):recoil*.057;
   particles(state,dt);
   camera.position.set(here.x-here.dx*chase+here.dz*lateral,2.44+speed*.23+shake+orbit*.52,here.z-here.dz*chase-here.dx*lateral);
   // Hold the disabled car in frame as the camera eases toward the road centre.
   camera.lookAt(ahead.x+(here.x-ahead.x)*orbit,.38+orbit*.34,ahead.z+(here.z-ahead.z)*orbit);
   camera.fov=55+speed*10*(1-orbit)+Math.max(0,1-camera.aspect)*18+
     (reduced?0:thrust*5+drift*1.6*(1-stop));
   // Move from a three-quarter grid view to the driving pose before
   // launch. At the finish, pan alongside the rolling car.
   const grid=state.gridCamera||0,finish=state.finishShot||0;
   let screenShift=0;
   if(!reduced&&(grid||finish)){
     const t=grid||Math.min(1,finish*1.4),mix=t*t*(3-2*t);
     const direction=u<0?1:-1;
     const angle=grid?.73*mix:direction*(1.25+.73*finish)*mix;
     const extra=Lab.clamp((1.25-camera.aspect)*3.4,0,4);
     const depth=chase+(6.6+extra-chase)*mix;
     const offset=Lab.clamp(Math.sin(angle)*depth-lateral*(1-mix),-9.5-u,9.5-u);
     const back=Math.cos(angle)*depth;
     // Project the normal gaze onto the plane through the car, then blend
     // that short target. Interpolating straight to the far road pulls the
     // vehicle out of shot partway through an orbit on narrow screens.
     const fraction=chase/(chase+8.5);
     const ax=camera.position.x+(ahead.x-camera.position.x)*fraction;
     const az=camera.position.z+(ahead.z-camera.position.z)*fraction;
     const ay=camera.position.y+(.38-camera.position.y)*fraction;
     camera.position.set(here.x-back*here.dx-here.dz*offset,
       (2.44+speed*.23+shake)*(1-mix)+(grid?1.34:1.05)*mix,here.z-back*here.dz+here.dx*offset);
     camera.lookAt(ax+(here.x-ax)*mix,ay+((grid?1.08:1.36)-ay)*mix,az+(here.z-az)*mix);
     const width=renderer.domElement.clientWidth;
     const panel=grid&&width>740?Math.min(.48,Lab.clamp(.3,330/width,445/width)+.046):0;
     screenShift=panel*mix;
     const fit=2*Math.atan(3.29/(camera.aspect*(1-panel)*(6.6+extra)))*180/Math.PI;
     camera.fov+=(Math.max(45,fit)-camera.fov)*mix;
   }
   camera.updateProjectionMatrix();
   if(screenShift){
     camera.projectionMatrix.elements[8]-=screenShift;
     camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();
   }
   beams?.(cars,[state,...state.rivals],camera);
   effects(state,dt,drift,slipAngle,thrust,age,clock);
   for(let i=0;i<rivalEffects.length;i++){
     const d=state.rivals[i],fx=rivalEffects[i];
     fx.draw(d,dt,d.drift||0,fx.turn,fx.boost,age,clock);
   }
   Scenery.update(scenery,state,camera,clock);
   renderer.render(scene,camera);
   if(dt>0 && now-startedAt>1800){
    lastCost=lastCost*.9+dt*.1;
    if(lastCost>.046 && quality>.56){
      quality-=.15;startedAt=now;lastCost=0;size();
    }
   }
 }
 return {showCar,inspect,track,raceFrame,reset,hide,roadLighting,installDelay};
})();

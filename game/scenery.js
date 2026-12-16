/* Original circuit scenery. Static faces are batched by surface, with generated
   maps for the asphalt, snow banks, sand, grass and city windows. */
const Scenery = (() => {
  const TAU=Math.PI*2, {sin,cos,abs,min,max,floor}=Math;
  const shade=(color,n)=>new THREE.Color(color).multiplyScalar(n);
  function paint(w,h,callback,repeat=false) {
    const canvas=document.createElement('canvas');
    canvas.width=w; canvas.height=h;
    callback(canvas.getContext('2d'),w,h);
    const map=new THREE.CanvasTexture(canvas);
    map.colorSpace=THREE.SRGBColorSpace;
    if(repeat) map.wrapS=map.wrapT=THREE.RepeatWrapping;
    map.anisotropy=4;
    return map;
  }
  function basic(map,opts={}) {
    return new THREE.MeshBasicMaterial({map,vertexColors:true,side:THREE.DoubleSide,...opts});
  }
  function skyDome(scene,style,random) {
    const colors=[
      ['#165791','#2d90c7','#71bdd9','#ffe1ae','#f7a96a'],
      ['#263652','#50687a','#879fae','#e2e9e9','#aabfc8'],
      ['#070d2b','#20235a','#734d92','#fa9088','#592b67'],
      ['#162547','#295385','#668fbd','#ffcdbe','#d5d4df']
    ][style];
    const sky=paint(2048,1024,(g,w,h)=>{
      const grad=g.createLinearGradient(0,0,0,h*0.56);
      [0,0.5,0.78,0.892,1].forEach((v,i)=>grad.addColorStop(v,colors[i]));
      g.fillStyle=grad;g.fillRect(0,0,w,h);
      // Soft bands of maritime haze and wisps of high cloud.
      for(let i=0;i<115;i++){
        const x=random()*w,y=245+random()*248;
        const bright=random()>0.43;
        g.fillStyle=bright?'#fff9df':'#405066';
        for(let j=0;j<9;j++) {
          g.globalAlpha=(style===1?0.13:0.046)*random();
          const xx=x+random()*95, cy=y+random()*8, rx=28+random()*110, ry=3+random()*(style===1?21:9);
          for(let off of [0,-w,w]) {
            g.beginPath();g.ellipse(xx+off,cy,rx,ry,0,0,TAU);
            g.fill();
          }
        }
      }
      g.globalAlpha=1;
      if(style!==1) {
        const sunX=w*0.704,sunY=style===0?438:style===3?422:478;
        const glow=g.createRadialGradient(sunX,sunY,0,sunX,sunY,185);
        for (let [v,c] of [[0,'#fffef8'],[.075,'#fffce7'],[.086,'#ffedbfa8'],[.19,'#ffe7b86c'],[1,'#ffe2a800']]) glow.addColorStop(v,c);
        g.fillStyle=glow;g.fillRect(sunX-185,sunY-185,370,370);
      }
      if(style===2) {
        for(let i=0;i<430;i++){
          g.fillStyle='rgba(238,234,255,'+random()*0.74+')';
          g.fillRect(random()*w,random()*405,1.2,1.2);
        }
      }
      // Backlit cirrus above the snow line. Bands meet across the sky seam.
      if(style===3) {
        for(let x=0;x<w;x++){
          const a=TAU*x/w;
          const y=348+19*sin(4*a)+7*sin(13*a)+5*cos(9*a);
          const light=g.createLinearGradient(0,y-115,0,y+24);
          light.addColorStop(0,'#5ec9ff00');light.addColorStop(.59,'#6df0ff36');
          light.addColorStop(.81,'#b4ffdeaa');light.addColorStop(1,'#b2f9ed00');
          g.globalAlpha=.44+.25*sin(8*a)+.08*sin(173*a);
          g.fillStyle=light;g.fillRect(x,y-115,1,140);
        }
        g.globalAlpha=1;
      }
      // Distant ridges extend the real terrain beyond the camera's far plane.
      for(let k=0;k<3;k++) {
        if (style===2) break;
        g.fillStyle=(style===0?['#d9ae8b','#dda879','#e5b277']:style===3?['#bac7de','#95aaca','#8098b0']:['#afbdc6','#849aa1','#688289'])[k];
        g.beginPath();g.moveTo(0,h);
        let range=0;
        for(let x=0;x<=w;x+=4){
          range=range*0.88+(random()-.5)*(style===1||style===3?12:3);
          const y=style===0?495+k*8:440+k*24;
          const amp=style===0?7:26;
          g.lineTo(x,y+range*min(1,x/18,(w-x)/18)+amp*cos(x*TAU*11/w+k*1.3)+amp*0.38*sin(x*TAU*23/w+k));
        }
        g.lineTo(w,h);g.fill();
      }
    });
    const dome=new THREE.Mesh(new THREE.SphereGeometry(1,64,36),
      new THREE.MeshBasicMaterial({map:sky,fog:false,depthWrite:false,side:THREE.BackSide}));
    dome.frustumCulled=false;dome.renderOrder=-2;scene.add(dome);
    return dome;
  }

  function surface(style,rnd) {
    return paint(768,1024,(g,w,h)=>{
      const image=g.createImageData(w,h), d=image.data;
      const wet=style===1||style===3, night=style===2;
      const base=[[84,82,81],[60,74,85],[44,44,67],[100,118,142]][style];
      const db=new Float32Array(w);
      for(let x=0;x<w;x++) {
        const u=x/w-.5;
        // Wear and surface texture vary across the roadway.
        const groove=(Math.exp(-((abs(u)-.078)**2)/0.0009)+Math.exp(-((abs(u)-.26)**2)/0.0019));
        db[x]=rnd()*5-2.5-groove*10+7*cos(u*9.5)-9*(abs(u)>.435)
          + (wet?15:0)*(1-abs(u)*2)+sin(u*140)*1.7;
      }
      for(let y=0;y<h;y++){
        const wave=cos(TAU*y/h)*.5+.5;
        for(let x=0;x<w;x++){
          const i=(y*w+x)*4;
          const ice=style===3 ? Math.max(0,(abs(x/w-.5)-.34)*440+14*sin(TAU*y/h)+9*sin(x*.06)) : 0;
          const n=(rnd()-.5)*31+(rnd()-.5)*19+db[x]+wave*3+ice;
          for(let ch=0;ch<3;ch++) d[i+ch]=base[ch]+n;
          d[i+3]=255;
        }
      }
      g.putImageData(image,0,0);
      // Small stones, tar seams, and intermittent specular streaks.
      for(let j=0;j<3500;j++){
        const x=rnd()*w,y=rnd()*h;
        g.fillStyle=rnd()<.44?'#19171b38':'#e7e2cc1c';
        g.fillRect(x,y,rnd()*2+1,rnd()*2+1);
      }
      for(let i of [0.042,.484,.956]){
        g.fillStyle='#0c111b42';g.fillRect(w*i,0,1.3,h);
        g.fillStyle='#dad8d716';g.fillRect(w*i+2,0,1,h);
      }
      for(let i=0;i<38;i++) {
        const x=w*rnd(),y=h*rnd();
        g.fillStyle='#0a0e1410';g.fillRect(x,y,rnd()*10,25+rnd()*132);
      }
      if(wet||night) for(let i=0;i<17;i++){
        const x=w*rnd(),y=h*rnd();
        const color=wet?'#d7ecff':(i%2?'#34ecff':'#e979ea');
        const grad=g.createLinearGradient(0,y-175,0,y+175);
        grad.addColorStop(0,color+'00');grad.addColorStop(.5,color+(wet?'16':'0c'));grad.addColorStop(1,color+'00');
        g.fillStyle=grad;
        for(let j=-135;j<=135;j+=2) g.fillRect(x+rnd()*38-25,y+j,8+rnd()*56,2);
      }
      if(night) {
        // Reflections from streetlights and the shopfronts.
        for(let side of [-1,1]){
          const x=side<0?0:w;
          const col=side<0?'#fd51bc':'#3cb6ff';
          const grad=g.createLinearGradient(x,0,x-side*w*.34,0);
          grad.addColorStop(0,col+'40');grad.addColorStop(.35,col+'1f');grad.addColorStop(1,col+'00');
          g.fillStyle=grad;g.fillRect(0,0,w,h);
          for(let i=0;i<53;i++) {
            const xx=x-side*(55+100*sin(3.9*i)**2);
            const glow=g.createLinearGradient(0,0,0,h);
            glow.addColorStop(0,col+'00');glow.addColorStop(.5,col+'0e');glow.addColorStop(1,col+'00');
            g.fillStyle=glow;g.fillRect(xx,0,1+8*cos(i*.763)**2,h);
          }
        }
      }
    },true);
  }
  function windows(rnd,variant) {
    return paint(256,512,(g,w,h)=>{
      const bg=['#24345b','#332854','#133661'][variant];
      g.fillStyle=bg;g.fillRect(0,0,w,h);
      const lit=['#f8bd79','#fdedc5','#3c99be','#63dde5','#a092f3'];
      for(let j=0;j<h;j+=16)for(let i=0;i<w;i+=16){
        g.globalAlpha=0.16+rnd()*0.73;
        g.fillStyle=rnd()<.31?lit[floor(rnd()*lit.length)]:'#0c1839';
        g.fillRect(i+2,j+3,11,9);
      }
      g.globalAlpha=.52;g.fillStyle=['#6dace8','#d264f2','#3ce5f4'][variant];g.fillRect(0,0,w,4);
    },true);
  }

  function build(scene,road,c) {
    const style=c.b.track, sand=style===0, rain=style===1, night=style===2, frost=style===3;
    let seed=7179+style*29;
    const rnd=()=>((seed=(1664525*seed+1013904223)>>>0)/4294967296);
    const pick=a=>a[floor(rnd()*a.length)];
    const background=[0xffd6ac,0xb7cfd6,0x745799,0xccdbf0][style];
    scene.background=new THREE.Color(background);
    scene.fog=new THREE.FogExp2(background,[.0038,.0059,.00435,.0047][style]);
    const sky=skyDome(scene,style,rnd);
    const hemi=new THREE.HemisphereLight([0xfff8ee,0xd5eeff,0xa8cbff,0xd5ebff][style],night?0xb551d4:0xbaada5,night?1.82:1.68);
    const key=new THREE.DirectionalLight(night?0xffc2d6:0xfff2d9,rain?1.08:2.12);
    key.position.set(-50,78,-60);
    const rim=new THREE.DirectionalLight(night?0x27dfff:0xa2d6ff,night?2.55:.69);
    rim.position.set(34,24,50);
    scene.add(hemi,key,rim);

    // Mesh batches keep the static scene independent of the number of objects.
    const batches=new Map(),colors=new Map(),cells=new Map(),chunks=[],motion=[],lamps=[];
    const plain=basic(null), white=0xffffff;
    function batch(m) {
      if(!batches.has(m)) batches.set(m,{p:[],c:[],uv:[]});
      return batches.get(m);
    }
    function colorOf(c) {
      if(c.isColor) return c;
      if(!colors.has(c)) colors.set(c,new THREE.Color(c));
      return colors.get(c);
    }
    function tri(a,b,d,color,m=plain,tex) {
      // Spatial batches let the GPU skip whole mountains and city blocks
      // behind the driver. Group by the first point to keep faces intact.
      let v;
      if(m===plain){
        const id=floor(a[0]/225)*256+floor(a[2]/225);
        v=cells.get(id);
        if(!v){v={p:[],c:[],uv:[]};cells.set(id,v);}
      }else v=batch(m);
      const col=colorOf(color);
      v.p.push(...a,...b,...d);
      for(let i=0;i<3;i++) v.c.push(col.r,col.g,col.b);
      if(m.map) v.uv.push(...tex);
    }
    function quad(a,b,d,e,color,m=plain,u0=0,v0=0,u1=1,v1=1) {
      tri(a,b,d,color,m,[u0,v0,u1,v0,u1,v1]);
      tri(a,d,e,color,m,[u0,v0,u1,v1,u0,v1]);
    }
    function flush(m,b=batches.get(m)) {
      if(!b || !b.p.length) return;
      const g=new THREE.BufferGeometry();
      g.setAttribute('position',new THREE.Float32BufferAttribute(b.p,3));
      g.setAttribute('color',new THREE.Float32BufferAttribute(b.c,3));
      if(m.map) g.setAttribute('uv',new THREE.Float32BufferAttribute(b.uv,2));
      if(m===asphalt&&!sand)g.setAttribute('roadAxis',new THREE.Float32BufferAttribute(axes,2));
      const mesh=new THREE.Mesh(g,m);mesh.matrixAutoUpdate=false;scene.add(mesh);
      if(m===plain) {
        g.computeBoundingSphere();
        const {center,radius}=g.boundingSphere;
        chunks.push({mesh,x:center.x,z:center.z,range:(radius+2.25/scene.fog.density)**2});
      }
      batches.delete(m);
    }
    function frame(p) {
      return (x,y,z)=>[p.x-p.dz*x+p.dx*z,(p.y||0)+y,p.z+p.dx*x+p.dz*z];
    }
    const at=(s,u=0)=>frame(road.at(s,u));
    function box(f,x,y,z,w,h,l,col,cap=true) {
      const a=x-w*.5,b=x+w*.5,i=z-l*.5,j=z+l*.5,s=y+h;
      quad(f(a,y,i),f(b,y,i),f(b,s,i),f(a,s,i),col);
      quad(f(b,y,j),f(a,y,j),f(a,s,j),f(b,s,j),shade(col,.72));
      quad(f(a,y,j),f(a,y,i),f(a,s,i),f(a,s,j),shade(col,.82));
      quad(f(b,y,i),f(b,y,j),f(b,s,j),f(b,s,i),shade(col,.56));
      if(cap)quad(f(a,s,i),f(b,s,i),f(b,s,j),f(a,s,j),shade(col,1.24));
    }
    function tube(a,b,r,col,n=4,r2=r,mat=plain) {
      const axis=new THREE.Vector3(b[0]-a[0],b[1]-a[1],b[2]-a[2]).normalize();
      const rgt=new THREE.Vector3(0,1,0);
      if(abs(axis.y)>.91) rgt.set(1,0,0);
      rgt.cross(axis).normalize();
      const up=new THREE.Vector3().crossVectors(axis,rgt);
      const pt=(p,t,sz)=>p.map((v,i)=>v+sz*(cos(t)*rgt.getComponent(i)+sin(t)*up.getComponent(i)));
      for(let i=0;i<n;i++){
        const t=TAU*i/n,u=TAU*(i+1)/n;
        quad(pt(a,t,r),pt(a,u,r),pt(b,u,r2),pt(b,t,r2),shade(col,.8+.25*cos(t)),mat);
      }
    }

    const asphalt=basic(surface(style,rnd)),axes=[];
    // The road is a continuous reflection probe. As scenery is built, paint
    // two narrow panoramas along the course, one for each verge. A reflected
    // eye ray intersects the strips at a point determined by its view angle.
    // No secondary cameras or extra scene renders during a race.
    const reflective=rain||night;
    const courseWidth=4096;
    const skyline=reflective?paint(courseWidth,256,(g,w,h)=>{
      for(let side=0;side<2;side++){
        const top=side*h/2;
        const sky=g.createLinearGradient(0,top,0,top+h/2);
        const stops=rain?['#dbe9f3','#b5d1de','#7d969a','#425c59']:['#735385','#424675','#28345b','#1e263f'];
        stops.forEach((col,i)=>sky.addColorStop(i/3,col));
        g.fillStyle=sky;g.fillRect(0,top,w,h/2);
      }
    }):null;
    const lights=reflective?paint(courseWidth,128,(g,w,h)=>{
      g.fillStyle='#000';g.fillRect(0,0,w,h);
    }):null;
    if(reflective){
      skyline.wrapS=lights.wrapS=THREE.RepeatWrapping;
      skyline.anisotropy=lights.anisotropy=1;
    }
    function paintStrip(s,u,callback){
      const g=skyline.image.getContext('2d'),bottom=u<0?256:128;
      const scale=courseWidth/road.length;
      for(let x of [s,s<50?s+road.length:s-road.length]) {
        if(x< -50||x>road.length+50)continue;
        g.save();g.beginPath();g.rect(0,bottom-128,courseWidth,128);g.clip();
        g.translate(x*scale,bottom);g.scale(scale,-128/24);
        callback(g);g.restore();
      }
    }
    function lightPool(s,u,color,r=14){
      const g=lights.image.getContext('2d'),scale=courseWidth/road.length;
      g.save();g.scale(scale,128/20);g.globalCompositeOperation='lighter';
      for(let x of [s,s<r?s+road.length:s-road.length]){
        if(x< -r||x>road.length+r)continue;
        const y=10-u,light=g.createRadialGradient(x,y,0,x,y,r);
      light.addColorStop(0,color);light.addColorStop(.26,color+'ae');
      light.addColorStop(.66,color+'3e');light.addColorStop(1,color+'00');
        g.fillStyle=light;g.fillRect(x-r,y-r,r*2,r*2);
      }
      g.restore();
    }
    if(rain||night||frost){
      const glaze=paint(256,256,(g,w,h)=>{
        // Tileable low-frequency puddle mask with small capillary ripples.
        const pixels=g.createImageData(w,h),data=pixels.data;
        for(let i=0;i<w;i++)for(let j=0;j<h;j++){
          const u=TAU*i/w,v=TAU*j/h,b=4*(j*w+i);
          const a=sin(3*u+cos(v*2))+sin(5*v+.53*cos(u*5))+.61*cos(8*u+7*v)+.27*cos(13*u-16*v);
          data[b]=120+54*a;
          data[b+1]=127+46*sin(35*u+13*v)+61*cos(97*v+8*cos(5*u));
          data[b+2]=127+55*cos(77*u-27*v)+55*sin(52*v+67*u);
          data[b+3]=255;
        }
        g.putImageData(pixels,0,0);
      },true);
      glaze.colorSpace=THREE.NoColorSpace;glaze.anisotropy=1;
      // Texture properties are owned by the material for disposal on exit.
      Object.assign(asphalt,{skyline,lightsMap:lights,glaze});
      const clock={value:0};
      if(rain)motion.push(t=>clock.value=t);
      asphalt.customProgramCacheKey=()=> 'track-reflections-'+style;
      asphalt.onBeforeCompile=shader=>{
        Object.assign(shader.uniforms,{uSkyline:{value:skyline},uLight:{value:lights},uGlaze:{value:glaze},
          uTime:clock,uLength:{value:road.length},uTile:{value:tile}});
        const vary='varying vec3 vEye; varying vec2 vAcross;\n';
        shader.vertexShader=vary+'attribute vec2 roadAxis;\n'+shader.vertexShader.replace(
          '#include <project_vertex>',
          '#include <project_vertex>\n vAcross=roadAxis; vEye=cameraPosition-(modelMatrix*vec4(position,1.)).xyz;'
        );
        shader.fragmentShader=vary+
          'uniform sampler2D uSkyline, uLight, uGlaze; uniform float uTime, uLength, uTile;\n'+
          shader.fragmentShader.replace('#include <color_fragment>','#include <color_fragment>\n'+
          'vec3 eye=normalize(vEye); float g=1.0-abs(eye.y); float gloss=g*g*g*g;'+
          'vec3 glaze=texture2D(uGlaze,vMapUv).rgb; float wet=smoothstep(0.20,0.85,glaze.r);'+
          (frost?
            'diffuseColor.rgb+=vec3(.15,.23,.32)*gloss*(.25+.42*wet);':
            'float ds=vMapUv.y*uTile; float lane=(vMapUv.x-.5)*13.1;'+
            'vec2 ortho=normalize(vAcross); float across=dot(-eye.xz,ortho);'+
            'float along=dot(-eye.xz,vec2(ortho.y,-ortho.x));'+
            'float side=across>0.?1.:-1.; float ray=(13.7-lane*side)/max(.03,abs(across));'+
            'float offset=ray*along; float altitude=eye.y*ray;'+
            'vec2 rough=(glaze.gb-.5)*mix(4.6,1.3,wet);'+
            (rain?'rough+=.36*(texture2D(uGlaze,vMapUv*2.3+vec2(0.,uTime*.19)).gb-.5);':'')+
            'vec2 coord=vec2((ds+offset+rough.x)/uLength,step(0.,side)*.5+clamp((altitude+rough.y)/48.,.012,.488));'+
            'vec3 image=texture2D(uSkyline,coord).rgb;'+
            'float fringe=smoothstep(.024,.24,abs(across));'+
            'vec3 pool=texture2D(uLight,vec2(ds/uLength,.5+lane*.05)).rgb;'+
            (rain?
              'vec3 refl=mix(vec3(.42,.54,.66),image,fringe);'+
              'float film=(.097+.45*gloss)*(.34+.66*wet);'+
              'diffuseColor.rgb=mix(diffuseColor.rgb*.70,refl,film)+pool*(.34+.25*wet);':
              'float film=(.085+.34*gloss)*(.41+.59*wet);'+
              'diffuseColor.rgb+=film*image*fringe+pool*(.21+.22*wet);')
          ));
      };
    }
    // Soft additive light cards sit in the local road frame so they shrink
    // with distance. They use the same depth test as the rest of the scene.
    const haze=reflective?basic(paint(128,128,(g,w,h)=>{
      const glow=g.createRadialGradient(64,64,1,64,64,64);
      glow.addColorStop(0,'#fff');glow.addColorStop(.11,'#ffffffcd');
      glow.addColorStop(.33,'#ffffff43');glow.addColorStop(1,'#ffffff00');
      g.fillStyle=glow;g.fillRect(0,0,w,h);
    }),{transparent:true,depthWrite:false,blending:THREE.AdditiveBlending}):null;
    // A glow dims into the fog. An additive card tinted with the fog color
    // would instead brighten into a white dot as it recedes.
    if(haze)haze.onBeforeCompile=shader=>{
      shader.fragmentShader=shader.fragmentShader.replace('#include <fog_fragment>',
        'gl_FragColor.a*=exp(-2.4*fogDensity*fogDensity*vFogDepth*vFogDepth);');
    };
    function lamp(f,x,y,z,r,color) {
      quad(f(x-r,y-r,z),f(x+r,y-r,z),f(x+r,y+r,z),f(x-r,y+r,z),color,haze);
    }


    const floorTone=[0xe7b673,0x6c943f,0x323852,0xe2ecf7][style];
    const fabric=basic(paint(512,512,(g,w,h)=>{
      const pixels=g.createImageData(w,h);
      for(let y=0;y<h;y++) for(let x=0;x<w;x++) {
        const a=(x+y*w)*4;
        const wave=sin(x*TAU*2/w)*sin(y*TAU*3/h+sin(x*TAU/w));
        const n=rain?204+wave*11+rnd()*49:225+wave*6+rnd()*24;
        pixels.data.set([n,n,n,255],a);
      }
      g.putImageData(pixels,0,0);
      for(let i=0;i<1600;i++){
        g.fillStyle=rnd()>.5?'#241d161c':'#fffceb1c';
        g.fillRect(rnd()*w,rnd()*h,1+rnd()*4,1+rnd()*1.7);
      }
    },true));
    const footprints=road.points.filter((_,i)=>i%3===0);
    const clear=(x,z,r)=>!footprints.some(p=>(p.x-x)**2+(p.z-z)**2<(r+10.88)**2);
    const world=(x,y,z)=>[x,y,z];
    quad([-1600,-.055,-1600],[1600,-.055,-1600],[1600,-.055,1600],[-1600,-.055,1600],floorTone,fabric,0,0,152,152);
    const shadeMat=basic(paint(64,64,(g,w,h)=>{
      const a=g.createRadialGradient(32,32,0,32,32,32);
      a.addColorStop(0,'#fff');a.addColorStop(.5,'#fff9');a.addColorStop(1,'#fff0');
      g.fillStyle=a;g.fillRect(0,0,w,h);
    }),{transparent:true,opacity:.36,depthWrite:false});
    function smallShadow(q,r) {
      const a=min(r,abs(q.u)-10.93);
      const point=(ds,du)=>{
        const p=site(q.s+ds,q.u+du);
        return [p.x,p.y+.039,p.z];
      };
      quad(point(-r,-a),point(r,-a),point(r,a),point(-r,a),0x172031,shadeMat);
    }
    // Road mesh follows the same sampled centerline as the vehicle dynamics.
    const n=Math.ceil(road.length/3.57),ds=road.length/n;
    const tile=road.length/Math.round(road.length/24), laneColor=frost?0xe1e8ef:0xebe9db;
    const cross=night?[36,186,455,918,1180,1545,1935,2070,2415]:[];
    const intersection=s=>cross.some(dist=>abs(s-dist)<9);
    const guide=(f,sign,snow)=>{
      const x=sign*10.97;
      const h=snow?1.65:.85;
      let z=0;
      const post=(y0,y1,col,r)=>{
        z-=.014;
        quad(f(x-r,y0,z),f(x+r,y0,z),f(x+r,y1,z),f(x-r,y1,z),col);
      };
      post(-.1,h,snow?0xff7922:0xe6e6db,.067);
      post(h*.72,h*.9,snow?0xf6ede1:0x272f37,.072);
      post(h*.74,h*.82,sign<0?0xffb562:0xffffff,.055);
    };
    function bendSign(f,side) {
      const x=11.49*side;
      tube(f(x,-.11,.12),f(x,1.78,.12),.059,0x626b70);
      const p=(u,v,z=0)=>f(x+u,1.2+v,z);
      quad(p(-.54,0),p(.54,0),p(.54,1.18),p(-.54,1.18),frost||rain?0xf1eeea:0xf9c638);
      const arrow=(u,v)=>p(-side*u,v,-.024);
      for(let y of [.06,1.12]) quad(arrow(-.4,y),arrow(.033,y),arrow(.42,.59),arrow(-.01,.59),rain?0xb41b1f:0x161c22);
    }
    for(let i=0;i<n;i++){
      const s=i*ds, f=at(s), h=at(s+ds);
      // Average across the length of a roadside warning, so a tiny change
      // between spline control points cannot split a barrier into fragments.
      let k=0;
      for(let j=-4;j<=4;j++)k+=road.at(s+ds*.5+j*4).k/9;
      const stripe=(a,b,y,col,dy=0)=>quad(f(a,y,0),h(a,y,0),h(b,y+dy,0),f(b,y+dy,0),col);
      const streetLight=night?.79+.21*cos((s-8)*TAU/24):
        rain?.86+.11*sin(s*.098)*cos(.29*s):.96+.04*sin(s*.123);
      quad(f(-6.55,0,0),f(6.55,0,0),h(6.55,0,0),h(-6.55,0,0),shade(white,streetLight),asphalt,0,s/tile,1,(s+ds)/tile);
      if(!sand) {
        const a=road.at(s),b=road.at(s+ds);
        for(const p of [a,a,b,a,b,b])axes.push(-p.dz,p.dx);
      }
      if(!night){
        if(sand&&abs(k)>.005){
          for(let x of [-.16,.16]) stripe(x-.059,x+.059,.01,0xe1b044);
        } else if(i%3===0) stripe(-.087,.087,.011,sand?0xf4c751:laneColor);
      }
      for(let side of [-1,1]){
        const strip=(a,b,y,col,dy=0)=>stripe(a*side,b*side,y,col,dy);
        if(night){
          if(!intersection(s+ds*.5)) {
            if(i%2===0) strip(2.123,2.28,.01,laneColor);
            strip(6.19,6.29,.01,0xf4c13b);
            strip(6.38,6.48,.01,0xf4c13b);
          }
          const a=road.at(s),b=road.at(s+ds);
          quad(f(6.55*side,0,0),f(10.25*side,0,0),h(10.25*side,0,0),h(6.55*side,0,0),
            shade(0x9fa8ba,streetLight),asphalt,.5+side*.5,s/tile,.5+side*10.25/13.1,(s+ds)/tile);
          for(const p of [a,a,b,a,b,b])axes.push(-p.dz,p.dx);
          strip(10.25,10.32,0,0x9196a3,.107);
          strip(10.32,17,.107,intersection(s+ds*.5)?0x49475c:shade(0x514e66,.89+.13*rnd()));
          strip(10.4,10.54,.11,0x938fab);
          if(i%5===0){
            const x=side*9.92;
            quad(f(x-.21,.006,.1),f(x+.21,.006,.1),f(x+.21,.006,.88),f(x-.21,.006,.88),0x1a1f2d);
            for(let j=0;j<5;j++){
              const z=.14+j*.15;
              quad(f(x-.2,.008,z),f(x+.2,.008,z),f(x+.2,.008,z+.046),f(x-.2,.008,z+.046),0x5b647d);
            }
          }
          if(i%2===0) strip(7.88,8.02,.01,0x565d65);
        }else{
          strip(6.13,6.32,.012,frost?0xf3f8fa:0xf6f3e6);
          const edgeTone=sand?0xd8a978:rain?0x8e8e79:0xc8d6eb;
          const verge=shade(floorTone,rain?.86:.97);
          const width=k=>side*(7.31+.16*sin(TAU*29*k/n+side)+.046*cos(TAU*92*k/n));
          const x=width(i),xx=width(i+1);
          quad(f(6.55*side,0,0),h(6.55*side,0,0),h(xx,0,0),f(x,0,0),shade(edgeTone,.91+(rnd()+rnd())*.081),fabric,0,s/3.8,.25,(s+ds)/3.8);
          quad(f(x,0,0),h(xx,0,0),h(11.8*side,-.036,0),f(11.8*side,-.036,0),
               verge,fabric,0,s/8,.62,(s+ds)/8);
          if(i%(frost?5:rain?9:19)===3)guide(f,side,frost);
          // Raised reflectors delineate the shoulder in fog and snow.
          if(i%3===1){
            const x=side*6.44;
            quad(f(x-.066,.016,0),f(x+.066,.016,0),f(x+.066,.046,.15),f(x-.066,.046,.15),frost?0xfa992e:rain?0xe7dcba:0xffedb0);
          }
        }
        if(!night&&k*side<-(sand?.00835:rain?.008:.00865)){
          if(i%6===0) bendSign(f,side);
          if(rain||(frost&&abs(k)>.00948)){
            const x=side*10.94;
            tube(f(x,-.18,0),f(x,.77,0),.077,0x676f7c);
            strip(10.84,10.89,.43,0x89939d,.16);
            strip(10.89,10.83,.59,0xc6ccd4,.12);
            strip(10.83,10.88,.71,0x959fac,.066);
          }
        }
      }
    }
    // A narrow painted timing line and two shoulder markings.
    const finish=at(0);
    quad(finish(-6.3,.016,0),finish(6.3,.016,0),finish(6.3,.016,.22),finish(-6.3,.016,.22),0xe7e7dc);
    for(let d of [-1,1]){
      const f=at(0,6.72*d);
      quad(f(-.15,.014,-1),f(.15,.014,-1),f(.15,.014,1),f(-.15,.014,1),0xe6ac37);
    }

    // Sculpt continuous strips along the road normal. The shoulder stays level
    // inside the driving envelope. All decoration takes its base from the
    // same profile so the surface never lifts a wheel or changes the solver.
    const ramp=x=>{x=max(0,min(1,x));return x*x*(3-2*x);};
    const cabins=rain?[[64,-27],[261,22],[412,-32],[663,22],[711,-22],
      [1165,-20],[1501,-32],[1835,23],[1893,33],[2391,-25]]:
      frost?[[386,-24],[1255,21],[1725,-29],[2184,20]]:[];
    const pads=cabins.concat(sand?[[147,36],[174,31],[137,-20]]:
      rain?[[128,-32],[159,33],[1338,-36],[1366,32]]:[[136,-32],[225,-32],[309,-32],[1605,43],[1736,46]]);
    function elevation(s,u) {
      const w=abs(u), side=Math.sign(u),a=TAU*s/road.length;
      if(w<=10.88)return -.046;
      const rolling=.55+.26*cos(a*12+side*1.73)+.19*sin(a*21+u*.043);
      const crest=.5+.5*cos(a*8+side*1.5+.047*u);
      const rough=.51+.23*sin(a*55-u*.32)+.15*cos(a*23+.79*u)+.105*sin(a*113+.22*u);
      const bank=ramp((w-10.88)/5)*(frost?.32+1.36*rough:sand?.06+.59*rough:.17+.88*rough);
      const ridge=ramp((w-13)/36)*(sand?3+14*rolling*crest:
        rain?6+32*rolling*crest+5.1*rough:3+21*rolling*crest+4*rough);
      const fold=ramp((w-13)/17)*(sand?2.25:5.5)*sin(.167*u+8*a)*rolling;
      let y=max(bank*.8,bank+ridge+fold);
      // Lower the rock at the lodge, ski-lift and lookout foundations.
      for(const [v,x] of pads){
        const delta=min(abs(s-v),abs(road.length-abs(s-v)));
        if(delta>30||abs(u-x)>30)continue;
        y*=ramp((Math.hypot(delta,u-x)-(sand?14:9))/13);
      }
      return y*ramp((76-w)/21)-.044;
    }
    const strips=new Map();
    function site(s,u) {
      const q=road.at(s,u);
      q.s=s;q.u=u;q.y=elevation(s,u);
      const rows=strips.get(Math.sign(u));
      if(!rows)return q;
      // Barycentric height on the exact visible triangle prevents floating
      // rocks on a steep bank. Only inspect the closest strips along the road.
      const n=rows.length-1, j=floor(s*n/road.length);
      for(let di=-1;di<=1;di++){
        const i=((j+di)%n+n)%n,prev=rows[i],next=rows[i+1];
        for(let k=0;k<prev.length-1;k++) {
          const a=prev[k],b=next[k],c=next[k+1],d=prev[k+1];
          for(const v of [b,d]){
            const ux=v[0]-a[0],uz=v[2]-a[2],vx=c[0]-a[0],vz=c[2]-a[2];
            const x=q.x-a[0],z=q.z-a[2],det=ux*vz-uz*vx;
            const l=(x*vz-z*vx)/det,m=(z*ux-x*uz)/det;
            if(l>=0&&m>=0&&l+m<=1){
              q.y=a[1]+l*(v[1]-a[1])+m*(c[1]-a[1]);return q;
            }
          }
        }
      }
      return q;
    }
    // Pre-light the geometry in world space. Snow collects on gentler faces
    // and bare rock shows through the steeper inclines.
    function facet(a,b,c,col,grain=false) {
      const ux=b[0]-a[0],uy=b[1]-a[1],uz=b[2]-a[2];
      const vx=c[0]-a[0],vy=c[1]-a[1],vz=c[2]-a[2];
      const x=uy*vz-uz*vy,y=uz*vx-ux*vz,z=ux*vy-uy*vx;
      const slope=(x*.49+z*.62)*(y<0?1:-1)/max(.0001,Math.sqrt(x*x+y*y+z*z));
      const color=shade(col,1+slope*(rain?.67:.79));
      if(grain)tri(a,b,c,color,fabric,[a[0]/11,a[2]/11,b[0]/11,b[2]/11,c[0]/11,c[2]/11]);
      else tri(a,b,c,color);
    }
    function relief(side) {
      const count=Math.ceil(road.length/6.3);
      const offsets=[10.93,13,17,23,31,41,54,65,76];
      let last;
      const rows=[];
      for(let i=0;i<=count;i++){
        const row=offsets.map((w,j)=>{
          const s=(i+(.4*sin(j*5+i%count*1.02)))*road.length/count;
          const u=(w+(j===0||j===offsets.length-1?0:min(2,w*.055)*cos(i%count*2.88+j)))*side;
          const p=site(s,u);return [p.x,p.y,p.z];
        });
        if(last)for(let j=0;j<row.length-1;j++){
          const a=last[j],b=row[j],d=row[j+1],e=last[j+1];
          const incline=(abs(e[1]-a[1])+abs(d[1]-b[1]))/(offsets[j+1]-offsets[j])*.5;
          const height=(a[1]+b[1]+d[1]+e[1])/4;
          const color=sand?(incline>.74?0xcb7f4e:height>4?0xf1bd7b:0xefbd78):
            rain?(incline>.9?0x677261:height>7?0x4d784b:0x719844):
            (incline>.84?0x7e94a8:height>4?0xd6e5f8:0xf0f5ff);
          const tint=shade(color,.94+.078*rnd()+.045*sin(i*.45+j));
          facet(a,b,d,tint,true);facet(a,d,e,tint,true);
        }
        rows.push(row);last=row;
      }
      strips.set(side,rows);
    }
    function massif(q,r,h) {
      const count=sand?12:16,seed=TAU*rnd(),lift=(.09+rnd()*.24)*r;
      const x=lift*cos(seed),z=lift*sin(seed);
      const rings=sand?[[1,-.015],[.71,.31],[.48,.76],[.24,.93]]:
        [[1,-.01],[.76,.21],[.53,.41],[.32,.67],[.19,.84]];
      const cuts=Array.from({length:count},(_,j)=>.77+.21*rnd()+.1*sin(j*1.72+seed));
      let prev;
      for(let k=0;k<rings.length;k++){
        const [w,y]=rings[k],pts=[];
        for(let i=0;i<count;i++){
          const angle=TAU*i/count+seed+k*.08;
          const radius=r*w*cuts[i];
          const offset=k===0?0:(.13*sin(i*2.38+seed)+.14*(rnd()-.54))*(k===4?.52:1);
          pts.push([q.x+x*y+radius*cos(angle),h*(y+offset),q.z+z*y+.82*radius*sin(angle)]);
        }
        if(prev)for(let i=0;i<count;i++){
          const j=(i+1)%count;
          const a=prev[i],b=prev[j],c=pts[j],d=pts[i];
          const rock=sand?[0xe3aa69,0xe7a666,0xf2bd77][k-1]:
            rain?[0x395f48,0x476758,0x607875,0x798b98][k-1]:
            [0x58758e,0x536e8b,0x6683a0,0x7797b5][k-1];
          const snow=frost?0xe7f2ff:0xe3ecf1;
          const cap=sand?0:k===4?.84:k===3?(frost?.53:.23):frost?.1:0;
          const t=rnd(),col=t<cap?snow:rock;
          facet(a,b,c,col);
          facet(a,c,d,t<cap+.14&&!sand&&k>1?snow:col);
        }
        prev=pts;
      }
      for(let i=0;i<count;i++)facet(prev[i],prev[(i+1)%count],[q.x+x,h,q.z+z],sand?0xf1b265:0xe8f1fb);
    }
    function boulder(q,r,h) {
      const f=frame(q),m=6;
      const top=f(r*.11,h,-r*.09);
      const color=sand?pick([0xbe693e,0x994833,0xe39957,0xd78947]):
        frost?pick([0x465d77,0x516780,0x5f7384]):pick([0x6a7768,0x68716b,0x515f55]);
      const lower=[],upper=[];
      for(let j=0;j<m;j++){
        const a=j*TAU/m,w=(.78+rnd()*.27)*r;
        lower.push(f(w*cos(a),-r*.51,w*sin(a)*.82));
        upper.push(f(w*.72*cos(a),h*(.47+.42*rnd()),w*.65*sin(a)));
      }
      for(let j=0;j<m;j++){
        const k=(j+1)%m;
        facet(lower[j],lower[k],upper[j],color);
        facet(lower[k],upper[k],upper[j],color);
        facet(upper[j],upper[k],top,frost?0xe4f2ff:shade(color,1.23));
      }
    }
    function palm(f,h){
      const tilt=(rnd()-.5)*1.55;
      tube(f(0,-1.26,0),f(tilt*.72,h*.67,0),.21,0x7c5133,5,.145);
      tube(f(tilt*.72,h*.67,0),f(tilt,h,0),.155,0x865936,5,.125);
      for(let i=0;i<11;i++){
        const t=i*2.4;
        const p=(x,y,z=0)=>f(tilt+x*cos(t)-z*sin(t),h+y,x*sin(t)+z*cos(t));
        const l=(2.35+rnd()*1.08)*h/(night?9.5:7), a=.16+rnd()*1.48;
        const color=night?pick([0x1b5653,0x316973,0x174864]):pick([0x486c33,0x637d32,0x879432,0x477633]);
        const root=p(0,0), high=p(l*.56,a), left=p(l*.55,a-.14,-.32),right=p(l*.55,a-.18,.32),tip=p(l,a-1.95);
        tri(root,left,high,color);tri(root,high,right,shade(color,.76));
        tri(left,tip,high,shade(color,.82));tri(right,high,tip,shade(color,.57));
        if(!night)for(let j=1;j<5;j++) {
          const q=j/5,t=p(l*.56*(1-q)+l*q,a-1.95*q);
          const u=p(l*.56*(1.24-q)+l*(q-.24),a-1.95*(q-.24));
          for(let side of [-1,1])tri(t,u,p(l*(.62+.4*q),a-1.95*q-.4,side*(.62-q*.35)),color);
        }
      }
    }
    function pine(f,h) {
      const r=h*.219, col=frost?pick([0x35556c,0x537185,0x577684]):pick([0x285844,0x24634e,0x174e3d,0x367356]);
      tube(f(0,-2.4,0),f(0,h*.37,0),h*.014,0x584637,4);
      // Faceted fir crowns and snow on the upper boughs.
      for(let j=0;j<3;j++) {
        const y=h*(.11+j*.187), width=r*(1-.189*j), tip=f(0,h*(.531+j*.234),0);
        const corner=i=>f(cos(i*TAU/6+j)*width,y+(i%2)*h*.056,sin(i*TAU/6+j)*width);
        for(let i=0;i<6;i++) tri(corner(i),corner(i+1),tip,shade(frost&&j>0?0xe6f4ff:col,.72+.11*j+.21*cos(i*TAU/6+j)));
      }
    }
    function lodge(f,w,h,col) {
      box(f,0,-.25,0,w,h+.25,w*.69,col);
      box(f,0,-.36,0,w+.22,.84,w*.69+.22,0x67554c);
      box(f,0,h-.25,0,w+.09,.28,w*.69+.09,0x674239);
      box(f,w*.31,h,0,.54,1.86,.68,0x6b5142);
      const x=.55*w,z=w*.38;
      const roof=frost?0xddeaf6:pick([0x8b4634,0x474749,0x883c26]);
      for(let a of [-1,1]){
        tri(f(-w*.5,h,a*w*.345),f(w*.5,h,a*w*.345),f(0,h+w*.19,a*w*.345),col);
        quad(f(a*x,h-.22,-z),f(a*x,h-.22,z),f(0,h+w*.2,z),f(0,h+w*.2,-z),shade(roof,a===1?.8:1));
        for(let j=-1;j<2;j++) {
          const win=(dx,y)=>f(w*j*.28+dx,y,w*a*.348);
          quad(win(-.7,h*.42),win(.7,h*.42),win(.7,h*.75),win(-.7,h*.75),frost?0xffcf77:0x243846);
          box(f,a*(w*.5+.032),h*.36,w*j*.225,.12,1.4,1.2,frost?0xffce7c:0x293a42);
          box(f,a*(w*.5+.08),h*.36,w*j*.225,.12,1.4,.084,0xa98866);
        }
        box(f,a*(w*.5+.05),h*.19,0,.24,.15,w*.7,0x382d2b);
        box(f,0,h*.29,a*w*.363,w,.16,.56,0x48332c);
        for(let i=-3;i<=3;i++)box(f,i*w*.15,h*.3,a*w*.39,.115,.61,.11,0x4a3831);
        box(f,0,h*.3+.61,a*w*.39,w,.11,.11,0x59352d);
      }
    }



    function tableRock(x,z,r,h) {
      // Wind-scoured slabs with a broken crown and bands of exposed strata.
      const count=12;
      let last;
      const bands=[[1,-.01,0xd39a64],[.83,.2,0xd59b5e],[.66,.32,0xc37a4c],[.61,.67,0xae5e36],
        [.6,.73,0xe4955e],[.59,.86,0xba6a39],[.53,1,0xe08c4f]];
      const axis=TAU*rnd(), seed=rnd()*TAU;
      for(let [size,y,col] of bands){
        const ring=[];
        for(let j=0;j<count;j++){
          const angle=TAU*j/count;
          const crag=size*r*(.87+.12*sin(4*angle+seed));
          const a=crag*cos(angle), b=crag*sin(angle)*.61;
          ring.push([x+a*cos(axis)-b*sin(axis),y*h*(.9+.097*cos(angle*3+seed)),z+a*sin(axis)+b*cos(axis)]);
        }
        if(last)for(let j=0;j<count;j++){
          const k=(j+1)%count;
          quad(last[j],last[k],ring[k],ring[j],shade(col,.86+.28*cos(axis+TAU*j/count)));
        }
        last=ring;
      }
      for(let i=0;i<count;i++)tri(last[i],last[(i+1)%count],[x,h*.93,z],0xce8754);
    }
    function tuft(q,r,h,color) {
      for(let j=0;j<5;j++){
        const angle=j*TAU/5;
        tri([q.x+r*.45*cos(angle),q.y-.23,q.z+r*.45*sin(angle)],
            [q.x+r*.45*cos(angle+1.57),q.y-.23,q.z+r*.45*sin(angle+1.57)],
            [q.x+r*cos(angle)*.84,q.y+h*(.52+.48*rnd()),q.z+r*sin(angle)*.94],shade(color,.86+sin(angle)*.27));
      }
    }
    // Each moving landmark is a single mesh. The shared road clock freezes
    // sightseeing traffic when the player pauses or examines race telemetry.
    function moving(draw,animate) {
      const mat=basic(null);
      draw(mat);
      const b=batches.get(mat),g=new THREE.BufferGeometry();
      g.setAttribute('position',new THREE.Float32BufferAttribute(b.p,3));
      g.setAttribute('color',new THREE.Float32BufferAttribute(b.c,3));
      batches.delete(mat);
      const mesh=new THREE.Mesh(g,mat);scene.add(mesh);
      const step=t=>animate(mesh,t);
      motion.push(step);step(0);
    }
    function rotor(s,u,h) {
      const p=site(s,u),f=frame(p),r=h*.395;
      tube(f(0,-1,0),f(0,h,0),1.06,0x849bb3,9,.46);
      tube(f(0,.2,0),f(0,3.4,0),1.11,0xd24825,9,1.06);
      tube(f(0,h,-1.25),f(0,h,2.3),.94,0xd7e5f3,8,.8);
      tube(f(0,h,-1.22),f(0,h,-2.78),.76,0xd74b32,8,.18);
      box(f,0,h+.94,.32,.24,.32,.27,0xff593e);
      moving(mat=>{
        for(let j=0;j<3;j++){
          const a=j*TAU/3;
          const v=(x,y,z=0)=>[x*cos(a)-y*sin(a),x*sin(a)+y*cos(a),z];
          for(let [a,b,wa,wb,color] of [[.27,.24*r,.35,.93,0xb1c4de],[.24*r,.77*r,.93,.53,0xe9f2f6],[.77*r,.9*r,.53,.37,0xdd4221],[.9*r,r,.37,.1,0xdbe1e9]]) {
            const pos=(w,y)=>v(w-y*.062,y);
            quad(pos(-wa,a),pos(0,a),pos(0,b),pos(-wb,b),color,mat);
            quad(pos(0,a),pos(wa,a),pos(wb,b),pos(0,b),shade(color,.44),mat);
          }
        }
      },(mesh,t)=>{
        mesh.position.set(...f(0,h,-1.58));mesh.rotation.order='YXZ';
        mesh.rotation.y=p.yaw;mesh.rotation.z=s+t*.91;
      });
    }
    function gondola(s0,s1) {
      const stops=[site(s0,-32),site(s1,32)];
      for(const stop of stops) {
        const f=frame(stop);
        box(f,0,-1.5,0,3.6,2.2,2.9,0x697572);
        tube(f(0,.4,0),f(0,20,0),.61,0x3b4850,6,.31);
        box(f,0,20,0,.78,.54,6.7,0x363c41);
        for(let sign of [-1,1]){
          tube(f(0,17.8,0),f(0,20,sign*2.53),.11,0x434f53);
          box(f,0,20.32,2.6*sign,.82,.28,.47,0xf25434);
        }
      }
      for(let side of [-1,1]){
        const [a,b]=stops.map(p=>frame(p)(0,20.41,side*2.58));
        const point=t=>[a[0]+(b[0]-a[0])*t,20.41-11*t*(1-t),a[2]+(b[2]-a[2])*t];
        for(let i=0;i<18;i++)tube(point(i/18),point((i+1)/18),.04,0x27343c);
        moving(mat=>{
          const levels=[[.17,-.08,.18,0x162332],[.17,-1.07,.18,0x202539],[1.36,-1.18,1,0xede3bb],
            [1.52,-1.46,1.19,0xec3324],[1.46,-2.75,1.14,0x234856],[1.43,-2.89,1.07,0xf4e0c7],
            [1.2,-3.75,.98,0xeb3422],[.72,-3.88,.7,0x293842]];
          let prev;
          for(let [x,y,z,col] of levels){
            const row=[[-x,y,-z],[x,y,-z],[x,y,z],[-x,y,z]];
            if(prev)for(let j=0;j<4;j++)quad(prev[j],prev[(j+1)%4],row[(j+1)%4],row[j],shade(col,[1,.8,.71,.52][j]),mat);
            prev=row;
          }
          quad(...prev,0x343b41,mat);
          for(let sign of [-1,1])for(let x of [-.58,.58])quad([x-.05,-1.46,sign*1.2],[x+.05,-1.46,sign*1.2],[x+.05,-2.76,sign*1.15],[x-.05,-2.76,sign*1.15],0x171e25,mat);
        },(mesh,t)=>{
          mesh.position.set(...point(.5+side*.439*sin(t*.245+s0*.015)));
          mesh.rotation.order='YXZ';mesh.rotation.y=Math.atan2(a[2]-b[2],b[0]-a[0]);mesh.rotation.z=.036*sin(t*1.5);
        });
      }
    }
    function lookout() {
      const p=site(147,36),f=frame(p);
      // Overhanging white shade fins, blue glass and an observation deck.
      const disc=(r1,r2,y,h,color)=>{
        const pt=(r,j,z)=>f(r*cos(TAU*j/18),z,r*sin(TAU*j/18));
        for(let j=0;j<18;j++)quad(pt(r1,j,y),pt(r1,j+1,y),pt(r2,j+1,y+h),pt(r2,j,y+h),shade(color,.8+.32*cos(j*.349)));
      };
      disc(11,8,0,6,0xd9b584);
      for(let j=0;j<6;j++){
        const y=5+j*3.55,w=8+j*.21;
        disc(w,w+.13,y,3.55,0x335667);
        disc(w+2,w+2,y,.56,0xffedc7);
        disc(w+2,w,y+.56,.36,0xe3cbab);
        disc(w,w+2,y-.71,.71,0xb17449);
        disc(w+.2,w+.2,y+2,.18,0x87a5ad);
      }
      disc(12.7,12.7,26.25,.69,0xf3e9cb);
      disc(12.7,8,26.95,1.36,0xe1b582);
      disc(8,6.6,28.3,3.05,0x192f3d);
      disc(10,10,31.15,.71,0xc63924);
      disc(10,.07,31.86,1.72,0xffddab);
      tube(f(0,32.8,0),f(0,40.1,0),.28,0xf9ead0,6,.08);
      for(let j=0;j<8;j++){
        const x=cos(j*TAU/8),z=sin(j*TAU/8);
        tube(f(11*x,0,11*z),f(x*12.5,26.29,z*12.5),.23,0xf5e7c3);
      }
      const flag=[f(0,40,0),f(-4.75,39.65,.14),f(-4.75,37.47,0),f(0,37.8,0)];
      quad(...flag,0xcb382c);smallShadow(p,15);
    }
    function balloon(s,u,height,r,hue) {
      const p=road.at(s,u);
      moving(mat=>{
        let prev;
        for(let [w,y] of [[.1,-1.41],[.1,-1.24],[.035,-1.17],[.18,-1.01],[.68,-.38],[1,.18],[.94,.65],[.68,1.05],[.28,1.27],[0,1.3]]){
          const pts=Array.from({length:16},(_,i)=>[r*w*cos(i*TAU/16),r*y,r*w*sin(i*TAU/16)]);
          if(prev)for(let i=0;i<16;i++){
            const j=(i+1)%16,color=y<-1.07?0x634334:y===-.38||i%4<2?hue:0xffecbf;
            quad(prev[i],prev[j],pts[j],pts[i],shade(color,.8+.38*cos(TAU*i/16-.51)),mat);
          }
          prev=pts;
        }
      },(mesh,t)=>mesh.position.set(p.x+6*cos(t*.052),height+1.5*sin(t*.26+s),p.z+3*sin(t*.084)));
    }
    if(!night) {
      for(let side of [-1,1])relief(side);
      // Layer broad mountains behind the immediate embankment. Reject any
      // footprint crossing a nearby stretch of road, including tight bends.
      for(let s=0;s<road.length;s+=21) {
        const side=rnd()>.5?1:-1;
        const q=road.at(s,side*(108+rnd()*135)),r=69+rnd()*83;
        if(!clear(q.x,q.z,r*1.04))continue;
        if(sand&&rnd()<.44)tableRock(q.x,q.z,r*.61,r*(.18+rnd()*.32));
        else massif(q,r,r*(sand?.1+rnd()*.19:.64+rnd()*.78));
      }
      if(sand) {
        for(let [s,u,r,h] of [[181,-79,43,37],[206,-65,27,20],[319,88,48,30],[479,59,35,37],
          [714,-76,41,43],[772,-57,24,22],[1158,-97,48,28],[1453,72,42,38],[1809,68,32,18],[2144,-65,42,49]]){
          const p=road.at(s,u);if(clear(p.x,p.z,r))tableRock(p.x,p.z,r,h);
        }
        lookout();
        for(const args of [[326,-90,54,9.3,0xdf3c25],[391,-97,69,7.7,0x23809c],[1202,72,39,7.9,0xe44b29],
          [1684,30,56,8.4,0x008084],[1964,95,51,9.25,0xeb592d],[2061,47,57,7.4,0xe2a32f]])balloon(...args);
        for(let s=68;s<240;s+=6+rnd()*11){
          const p=site(s,sin(.052*s)>.27?-14.8-rnd()*5:14.3+rnd()*7);
          palm(frame(p),6.7+rnd()*4.8);smallShadow(p,2.9);
        }
      }
      if(rain){gondola(128,159);gondola(1338,1366);}
      if(frost){
        for(const args of [[136,-32,36],[225,-32,31],[309,-32,36],[1605,43,41],[1736,46,36]])rotor(...args);
      }
      for(let [s,u] of cabins){
        const p=site(s,u);
        lodge(frame(p),9,3.15+rnd()*2,frost?0xa24033:pick([0xba5140,0xdcc391,0xf3e4c5]));
        smallShadow(p,8.3);
      }
      const clearPad=(s,u)=>!pads.some(([v,x])=>(s-v)**2+(u-x)**2<91);
      if(rain)for(let j=0;j<1260;j++) {
        const s=rnd()*road.length,side=rnd()<.5?1:-1;
        const offset=14.28+46*rnd()**1.4;
        if(offset<32&&sin(.051*s)*side>.39 || !clearPad(s,side*offset))continue;
        const p=site(s,side*offset),h=4.4+rnd()*11;
        pine(frame(p),h);
        const visible=h*min(1,18/offset);
        paintStrip(s,side,g=>{
          const a=visible*.24;
          g.fillStyle=offset>34?'#3e6269':'#143c42';
          g.beginPath();g.moveTo(-a,0);g.lineTo(0,visible);g.lineTo(a,0);g.fill();
        });
        if(offset<25)smallShadow(p,h*.32);
      }
      if(rain)for(const [s,u] of cabins){
        const side=Math.sign(u),x=-side*2.72,col=0xffc26b;
        for(const ds of [-13,13]){
          const p=at(s+ds,11.72*side);
          tube(p(0,-1,0),p(0,6.01,0),.126,0x2a3d43,6,.07);
          tube(p(0,5.25,0),p(x,6.16,0),.078,0x30484b);
          box(p,x,5.92,0,1.13,.26,.51,0x242c30);
          box(p,x,5.83,0,.87,.11,.52,0xfff3bc);
          lamp(p,x,5.84,-.28,2.24,col);
          lamps.push({position:p(x,5.84,-.28),color:col});
          lightPool(s+ds,side*8,'#e6ab66',14);
          paintStrip(s+ds,side,g=>{
            g.fillStyle='#1a2933';g.fillRect(-.14,0,.28,7.1);
            g.fillStyle='#ffca80';g.fillRect(-1.15,6.5,2.3,1.15);
          });
        }
      }
      for(let side of [-1,1]){
        for(let s=0;s<road.length;s+=2.54+rnd()*5.2) {
          const d=11.97+rnd()**2*14;
          if(!clearPad(s,d*side))continue;
          const p=site(s,side*d);
          if(rnd()<(rain?.21:frost?.56:.38)) {
            const r=min(d-10.87,.32+rnd()**1.68*2.63);
            boulder(p,r,r*(.34+rnd()*.52));
            if(r>1.24)smallShadow(p,r*1.35);
          }else if(!frost) {
            tuft(p,.4+rnd()*.74,rnd()*.65+.28,sand?pick([0x7e843d,0xad783b,0xcea454]):pick([0x91a347,0x799842,0x57803b]));
          }
        }
        // Mixed gravel, grass blades and scattered drifts at the road edge.
        for(let j=0;j<1050;j++) {
          const d=6.69+rnd()*4.1,s=rnd()*road.length;
          const q=road.at(s,side*d),x=q.x,z=q.z,r=.023+rnd()*.14;
          const c=rain?pick([0x7f933a,0x524d22,0x9eae54]):frost?pick([0xb5cadf,0xabbfd8,0xf9fdff]):pick([0xb37e55,0xbd8348,0xd09b63]);
          tri([x-r,0,z+r],[x+r,.015,z],[x,rain&&d>7.44?r*.57:.004,z-r],c);
        }
      }
    }

    if(night){
      const glass=[0,1,2].map(i=>basic(windows(rnd,i)));
      const glow=[0x73afff,0xf849f1,0x2ddcf9];
      const blocks=[];
      function skyscraper(f,width,height,kind,near=false) {
        const zone=glow[kind];
        const r=width*.5;
        box(f,0,0,0,width-.1,height,width-.1,0x111b39);
        for(let i of [-1,1]){
          quad(f(-r,0,i*r),f(r,0,i*r),f(r,height,i*r),f(-r,height,i*r),white,glass[kind],0,0,width/29,height/59);
          quad(f(i*r,0,-r),f(i*r,0,r),f(i*r,height,r),f(i*r,height,-r),0xccccda,glass[kind],0,0,width/29,height/59);
          if(rnd()<.47) tube(f(i*r,0,r*i),f(i*r,height,r*i),.21,zone);
          tube(f(-r,height,i*r),f(r,height,i*r),.27,zone);
          tube(f(i*r,height,-r),f(i*r,height,r),.27,zone);
        }
        if(!near&&rnd()<.33){
          box(f,0,height,0,r,4.6,r,0x1b2c49);
          tube(f(0,height+4.6,0),f(0,height+14.6,0),.31,0x40668e);
          box(f,0,height+14.6,0,1,.91,1,0xfd4160);
        }
      }
      // A trio of arcaded towers with a violet sky bridge near the water.
      for(let i of [-1,0,1]){
        const q=road.at(173,-152+i*28);
        if(clear(q.x,q.z,14)){
          skyscraper(frame(q),17,62,2);
          blocks.push([q.x,q.z,17]);
        }
      }
      const tower=at(173,-152);
      box(tower,0,62,0,93,4,19,0x60277b);
      box(tower,0,65.4,0,93.5,.53,19.6,0xf75dea);
      // A moving rim with suspended light pods, separate from its A-frames.
      const f=at(128,47);
      moving(mat=>{
        const p=(t,r,z=0)=>[r*cos(t),r*sin(t),z];
        const beam=(a,b,r,c)=>tube(a,b,r,c,4,r,mat);
        for(let i=0;i<48;i++){
          const t=TAU*i/48,next=TAU*(i+1)/48;
          beam(p(t,25),p(next,25),.28,0xff8fc6);
          beam(p(t,23.4),p(next,23.4),.14,0x7fd6f3);
          beam(p(t,23.4),p(next,25),.115,0x7d79ac);
          beam(p(t,3.2),p(next,3.2),.19,0x6ef7f8);
          if(i%2)continue;
          beam(p(t,23.4),p(0,0),.096,0x919ada);
          const [x,y]=p(t,25);
          beam([x,y,-1.44],[x,y,1.44],1.03,0x293459);
          for(let a of [-1,1]){
            const v=(j,r)=>[x+r*cos(TAU*j/7),y+r*sin(TAU*j/7),a*1.46];
            for(let j=0;j<7;j++){
              tri([x,y,a*1.46],v(j,.91),v(j+1,.91),i%6?0xffbc71:0xafeffd,mat);
              quad(v(j,.91),v(j+1,.91),v(j+1,1.25),v(j,1.25),0xff507c,mat);
            }
          }
        }
      },(mesh,t)=>{
        mesh.position.set(...f(0,29,0));mesh.rotation.z=t*.062;
      });
      for(let side of [-1,1])for(let z of [-1,1]){
        tube(f(side*12,0,z*6),f(0,29,z*1.8),.78,0x8999bd);
        tube(f(side*12,0,z*6-.78),f(0,29,z*1.8-.78),.073,0xd7f5ff);
      }
      tube(f(0,29,-3.13),f(0,29,3.13),1.7,0x92c3d7);
      // The inlet is open to the skyline from the starting straight. Short
      // broken highlights give the water a distinct texture from the asphalt.
      const water=basic(paint(512,512,(g,w,h)=>{
        g.fillStyle='#183558';g.fillRect(0,0,w,h);
        const colors=['#8f689f','#ff67be','#54def6','#fbd9b3','#676bb9'];
        for(let i=0;i<84;i++){
          const x=(i*139)%w,col=colors[i%5];
          for(let j=0;j<220;j++){
            const y=(j*7+i*21)%h;
            g.fillStyle=col+['16','39','73','28','4f'][(j+i)%5];
            g.fillRect(x+9*cos(j*1.75)+5*cos(y*.14),y,4+5*sin(j*1.76),1.24);
          }
        }
      }),{side:THREE.DoubleSide});
      quad([17,.009,4],[90,.009,4],[90,.009,-115],[17,.009,-115],white,water);
      for(let i=0;i<32;i++)box(world,16.53,.1,-3.56*i,.12,1.01,.14,0x576879);
      for(let y of [.44,1.03])box(world,16.53,y,-55.2,.12,.09,111,y>.5?0x99e9fe:0x495e78);
      function skywalk(s,tint,arch) {
        const f=at(s);
        lightPool(s,0,arch?'#62e2ff':'#a982fc',9.6);
        for(const side of [-1,1]){
          const x=side*12.15;
          box(f,x,0,0,1.53,7.14,3.61,0x2b3050);
          box(f,x,1.1,-1.83,.17,5.29,.08,tint);
          tube(f(x,4.16,0),f(side*8.61,7,0),.46,0x566781);
        }
        box(f,0,6.95,0,29.8,.86,4.39,0x242e4c);
        box(f,0,7.81,0,29.6,2.61,3.2,0x35557b);
        box(f,0,10.42,0,30,.32,4.26,0x243556);
        for(const side of [-1,1]) {
          const z=side*2.18;
          box(f,0,7.41,z,29.8,.24,.12,tint);
          box(f,0,10.67,z,30,.114,.12,0xdaf4ff);
          for(let j=-8;j<=8;j++) {
            const x=j*1.72;
            tube(f(x-.86,7.82,z),f(x+.86,10.39,z),.11,0x93a8bd);
            if(!arch)tube(f(x+.86,7.82,z),f(x-.86,10.39,z),.084,tint);
            if(arch) {
              const y=x=>16.6-.027*x*x;
              tube(f(x-.86,y(x-.86),z),f(x+.86,y(x+.86),z),.235,tint);
              tube(f(x,y(x),z),f(x,10.73,z),.052,0x7d97c8);
            }
          }
        }
        for(let x=-9;x<=9;x+=3)box(f,x,6.91,0,.43,.12,3.65,0xaadfff);
      }
      for(const args of [[162,0x5ff6ff,true],[827,0xff5caf,false],[1604,0x5cf2ff,false],[2258,0xff6a92,true]])skywalk(...args);


      const facade=[0,1,2,3].map(idx=>basic(paint(512,192,(g,w,h)=>{
        // Unbranded glowing storefronts reflected on the road.
        const color=['#61e1e9','#fc8595','#f3b37a','#87b3ff'][idx];
        g.fillStyle='#141932';g.fillRect(0,0,w,h);
        const transmission=g.createLinearGradient(0,0,0,h);
        transmission.addColorStop(0,'#fff8d3');transmission.addColorStop(.26,color);
        transmission.addColorStop(.87,'#4a395f');
        for(let j=0;j<6;j++){
          g.fillStyle=transmission;g.fillRect(j*84+7,14,77,161);
          g.fillStyle='#eae7ff';g.fillRect(j*84+11,21,69,4);
          for(let y of [66,92,120,144]){
            for(let x=0;x<5;x++){
              g.fillStyle=pick(['#ffcc9455','#17072985','#e3fcff70']);
              g.fillRect(j*84+9+x*14,y-16,9,16);
            }
            g.fillStyle='#181e4a77';g.fillRect(j*84+7,y,77,6);
          }
          g.fillStyle='#121e43af';g.fillRect(j*84+7,150,77,28);
          g.fillStyle='#ffffff21';g.beginPath();
          g.moveTo(j*84+7,110);g.lineTo(j*84+71,14);g.lineTo(j*84+82,14);g.lineTo(j*84+7,143);g.fill();
        }
        g.fillStyle='#212537';g.fillRect(174,14,164,165);
        g.fillStyle='#46416d';g.fillRect(181,24,69,158);g.fillRect(261,24,69,158);
        g.fillStyle=color;g.fillRect(239,83,4,36);g.fillRect(268,83,4,36);
        g.fillStyle='#fbc583';g.fillRect(196,26,116,9);
      })));
      const emit=[0x78fffa,0xfe548b,0xffca6d,0x888bff];
      const spacingOK=(q,w)=>!blocks.some(([x,z,d])=>(x-q.x)**2+(z-q.z)**2<((w+d)*.57)**2);
      for(let side of [-1,1]){
        for(let s=3;s<road.length-6;s+=12+rnd()*13){
          if(intersection(s)||s<144&&side===1 || s>142&&s<202 && side===-1)continue;
          const w=11.5+rnd()*7.25,r=w*.5;
          const q=road.at(s,side*(14+r+4*rnd()));
          if(!clear(q.x,q.z,w*.68)||!spacingOK(q,w))continue;
          blocks.push([q.x,q.z,w]);
          const f=frame(q), h=6+rnd()**1.85*64, theme=floor(rnd()*4);
          skyscraper(f,w,h,floor(rnd()*3),true);
          paintStrip(s,side,g=>{
            g.fillStyle=['#205675','#462556','#3b3658','#222555'][theme];
            g.fillRect(-r,0,w,h);
            g.drawImage(facade[theme].map.image,-r,0,w,4);
            g.fillStyle=['#4ae1ee','#f2569c','#ffc76d','#837aff'][theme];
            g.fillRect(-r,4.4,w,.36);g.fillRect(-r,0,.26,h);
            for(let j=6;j<min(h,23);j+=2.5)for(let k=-r+1;k<r-1;k+=2.6)
              if(sin(k*8+j*9)>.29)g.fillRect(k,j,1.51,1.22);
          });
          lightPool(s,side*12,['#33b1df','#d53291','#ec9845','#676aca'][theme],14);
          const x=-side*r;
          const corner=(x1,y,z)=>f(x1,y,z*side);
          box(f,x-.29*side,0,0,1.13,5.36,w+.11,0x26243e);
          const face=(xx,y0,y1,col,mat=plain)=>{
            const z=r-.38;
            quad(corner(xx,y0,z),corner(xx,y0,-z),corner(xx,y1,-z),corner(xx,y1,z),col,mat);
          };
          face(x-.9*side,.24,3.66,white,facade[theme]);
          box(f,x-1.26*side,3.81,0,1.52,.23,w,0x15192c);
          face(x-2.03*side,3.81,3.97,emit[theme]);
          face(x-.9*side,4.62,4.77,emit[theme]);
          if(rnd()<.43) {
            const z=side*(r-.82);
            box(f,x-1.24*side,4.7,z,.9,4.6,.39,emit[theme]);
            for(let j=0;j<4;j++){
              const y=5.37+j*.93;
              quad(f(x-1.57*side,y,z-.2),f(x-.9*side,y,z-.2),f(x-.9*side,y+.45,z-.2),f(x-1.57*side,y+.45,z-.2),0x302c58);
            }
          }
        }
      }
      for(let i=0;i<650;i++){
        const w=17+rnd()*23, p=road.at(rnd()*road.length,(rnd()<.5?-1:1)*(43+rnd()*180));
        if(!clear(p.x,p.z,w*.76)||!spacingOK(p,w)) continue;
        // Reserve the whole observation wheel and its sightline from the start.
        if(abs(p.x-47)<29+w*.72 && p.z<0 && p.z>-140-w*.72) continue;
        blocks.push([p.x,p.z,w]);
        const f=frame({x:p.x,z:p.z,dx:0,dz:-1});
        skyscraper(f,w,24+rnd()**1.7*116,floor(rnd()*3));
      }

      // Plaza planters and side lighting leave the timing line unobstructed.
      for(let side of [-1,1])for(let s=16;s<road.length;s+=36) {
        if(intersection(s)||[162,827,1604,2258].some(x=>abs(x-s)<6))continue;
        const f=at(s,side*11.64);
        box(f,0,.11,0,1.37,.52,6.4,0x242e4c);
        box(f,0,.59,0,1.46,.081,6.5,0x536787);
        box(f,-side*.713,.24,0,.057,.098,6.32,side>0?0x47ddef:0xf98992);
        for(let j=-2;j<=2;j++) {
          const z=j*1.23, h=1.13+.4*rnd();
          for(let t of [-1,1]){
            const x=t*.64;
            quad(f(x,.68,z-.63),f(x,.68,z+.63),f(x*.44,h,z+.45),f(x*.35,h-.08,z-.48),t===side?0x17404e:0x216051);
            tri(f(x*.44,h,z+.45),f(x*.35,h-.08,z-.48),f(0,h+.23,z),0x457872);
          }
        }
      }
      for(let s=8,j=0;s<road.length;s+=24,j++){
        if(intersection(s))continue;
        const side=j%2===0?-1:1, post=at(s,side*10.94);
        const warm=side<0, tint=warm?0xffb269:0x87dfff;
        lightPool(s,side*7.94,warm?'#ffb677':'#83d8ff',15.68);
        paintStrip(s,side,g=>{
          g.fillStyle=warm?'#ffc17e':'#9edbff';
          g.fillRect(-1.02,5.6,2.04,7.9);
          g.fillStyle='#fff6ea';g.fillRect(-.66,8.2,1.32,2.9);
        });
        tube(post(0,0,0),post(0,7.28,0),.119,0x395066,5,.077);
        tube(post(0,7.26,0),post(-side*2.39,7.97,0),.075,0x718599);
        const x=-side*2.64;
        box(post,x,7.77,0,1.54,.26,.39,0x344565);
        box(post,x,7.69,0,1.42,.13,.42,warm?0xffedb1:0xb2f1ff);
        lamp(post,x,7.72,-.23,4.1,tint);
        lamps.push({position:post(x,7.72,-.23),color:tint});
        lamp(post,x,7.7,-.28,1.66,0xfff8e5);
        if(j%4!==0)palm(at(s,-side*13.87),5.45+rnd()*2.7);
      }
      for(let dist of cross){
        const f=at(dist);
        for(let j=-7;j<=7;j++) {
          const x=j*.87;
          quad(f(x-.26,.017,-1.36),f(x+.26,.017,-1.36),f(x+.26,.017,1.36),f(x-.26,.017,1.36),0xd0d6d6);
        }
        quad(f(-6.45,.015,-3.6),f(6.45,.015,-3.6),f(6.45,.015,-3.3),f(-6.45,.015,-3.3),0xd4d7da);
        for(let side of [-1,1]) {
          tube(f(side*10.83,0,3),f(side*10.83,6.6,3),.15,0x4b5c79,6,.12);
          tube(f(side*10.83,6.2,3),f(side*4.62,6.2,3),.098,0x4a506a);
          const x=side*4.83;
          box(f,x,4.77,3,.63,1.58,.33,0x0c1521);
          for(let i=0;i<3;i++){
            const y=5+i*.51;
            box(f,x,y-.16,2.78,.34,.34,.14,i?0x272b41:0x5cffa5);
          }
          lamp(f,x,5,2.67,.88,0x47ff91);
        }
      }
    }

    for(const [m,b] of batches) flush(m,b);
    for(const b of cells.values())flush(plain,b);

    // Camera-local precipitation. Only this small buffer will
    // change during the race. Weather remains independent of cockpit frame rate.
    let weather=null;
    if(rain||frost) {
      const count=rain?1250:2200;
      const particles=Array.from({length:count},()=>[rnd()*44-22,rnd()*19-5,rnd()*44-22]);
      const geo=new THREE.BufferGeometry(), size=frost?3:6;
      const attr=new THREE.BufferAttribute(new Float32Array(count*size),3);
      attr.setUsage(THREE.DynamicDrawUsage);geo.setAttribute('position',attr);
      const flake=frost?paint(32,32,g=>{
        const grad=g.createRadialGradient(16,16,0,16,16,16);
        grad.addColorStop(0,'#fff');grad.addColorStop(.45,'#fffd');grad.addColorStop(1,'#fff0');
        g.fillStyle=grad;g.fillRect(0,0,32,32);
      }):null;
      const field=frost?
        new THREE.Points(geo,new THREE.PointsMaterial({map:flake,color:0xfefeff,size:.082,opacity:.91,transparent:true,depthWrite:false})):
        new THREE.LineSegments(geo,new THREE.LineBasicMaterial({color:0xc9e5fe,opacity:.27,transparent:true,depthWrite:false}));
      field.frustumCulled=false;field.renderOrder=4;scene.add(field);
      weather={field,particles,attr,frost};
    }
    return {sky,weather,chunks,motion,lamps};
  }
  function update(state,sim,camera,seconds) {
    const {sky,weather,chunks,motion}=state;
    sky.position.copy(camera.position);
    sky.scale.setScalar(camera.far*.89);
    const t=sim?.heat?.time||0;
    const now=Number.isFinite(seconds)?seconds:t;
    for(const a of chunks)a.mesh.visible=(a.x-camera.position.x)**2+(a.z-camera.position.z)**2<a.range;
    for(const advance of motion)advance(now);
    if(!weather) return;
    const {field,particles,attr,frost}=weather;
    field.position.copy(camera.position);
    const stride=frost?3:6;
    const z=camera.position.z,x=camera.position.x;
    const mod=(v,size)=>v-size*floor(v/size);
    const data=attr.array;
    for(let i=0;i<particles.length;i++){
      const [a,b,c]=particles[i];
      const dx=mod(a-x+now*(frost?1.1:3.7),44)-22;
      const dy=mod(b-now*(frost?2.3:15),19)-6;
      const dz=mod(c-z,44)-22;
      const n=i*stride;
      data[n]=dx;data[n+1]=dy;data[n+2]=dz;
      if(!frost){data[n+3]=dx+.083;data[n+4]=dy-.3;data[n+5]=dz+.067;}
    }
    attr.needsUpdate=true;
  }
  return {build,update};
})();

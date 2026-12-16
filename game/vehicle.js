/* Redline 07 • original parametric Formula chassis and service bay.
   Coordinates in metres, +Y up, nose along -Z. Race meshes use vertex-colour
   batches so the suspension, airfoils and drivetrain need few draw calls. */
const Vehicle = (() => {
  const T = THREE, PI = Math.PI, v = (...args) => new T.Vector3(...args);
  const shell = 0x171b22, graphite = 0x282d35, trim = 0x525862;
  const black = 0x090b10, steel = 0xb4b9bf, ivory = 0xf7f6ed, gold = 0xffc550;
  const group = (parent,x=0,y=0,z=0) => {
    const obj=new T.Group(); obj.position.set(x,y,z); parent.add(obj); return obj;
  };
  function canvas(w,h,draw) {
    const el=document.createElement('canvas');
    el.width=w; el.height=h; draw(el.getContext('2d'),w,h); return el;
  }
  function texture(w,h,draw) {
    const tx=new T.CanvasTexture(canvas(w,h,draw)); tx.colorSpace=T.SRGBColorSpace;
    tx.anisotropy=4; return tx;
  }
  function plane(parent,w,h,pos,rot,tex,options={}) {
    const mat=new T.MeshBasicMaterial({map:tex,transparent:true,depthWrite:false,
                                     polygonOffset:true,polygonOffsetFactor:-1,
                                     polygonOffsetUnits:-1,...options});
    const mesh=new T.Mesh(new T.PlaneGeometry(w,h),mat);
    mesh.position.set(...pos); mesh.rotation.set(...rot); parent.add(mesh); return mesh;
  }
  function word(ctx,text,size,x,y,width,color='#fff',style='italic 900') {
    ctx.fillStyle=color;
    ctx.textAlign='center'; ctx.textBaseline='middle';
    ctx.font=style+' '+size+'px "Arial Black",Arial,sans-serif';
    const measure=ctx.measureText(text).width;
    if(!measure)return;
    ctx.save();ctx.translate(x,y); ctx.scale(width/measure,1);
    ctx.fillText(text,0,0); ctx.restore();
  }
  function decal(text,col='#fff') {
    return texture(512,144,(ctx,w,h)=>word(ctx,text,169,w/2,h*0.54,w*0.9,col));
  }
  function mark(ctx,x,y,w,h,ink) {
    ctx.save(); ctx.translate(x,y); ctx.scale(w/58,h/36);
    ctx.fillStyle=ink;
    ctx.fill(new Path2D('M1 33 16 3h10L11 33zm15 0L31 3h23c4 0 5 3 3 7l-4 8q-2 4-8 4l5 11H37l-7-16h12l3-6h-8L26 33z'));
    ctx.restore();
  }
  function stripes(ctx,x,y,d,h,col) {
    ctx.save(); ctx.translate(x,y); ctx.transform(1,0,-0.38,1,0,0);
    ctx.fillStyle=col;
    for(let i=0;i<3;i++)ctx.fillRect(i*d*1.5,0,d,h);
    ctx.restore();
  }
  function shadow(parent,detail) {
    const tx=texture(512,1024,(ctx,w,h)=>{
      function blur(x,y,dx,dy,alpha) {
        ctx.save();
        ctx.translate(w*(0.5+x/3.25),h*(0.5+y/6.2));
        ctx.scale(w*dx/3.25,h*dy/6.2);
        const grad=ctx.createRadialGradient(0,0,0,0,0,1);
        grad.addColorStop(0,'rgba(0,0,0,'+alpha+')');
        grad.addColorStop(0.40,'rgba(0,0,0,'+alpha*0.82+')');
        grad.addColorStop(0.70,'rgba(0,0,0,'+alpha*0.31+')');
        grad.addColorStop(0.90,'rgba(0,0,0,'+alpha*0.04+')');
        grad.addColorStop(1,'rgba(0,0,0,0)');
        ctx.fillStyle=grad; ctx.fillRect(-1,-1,2,2);ctx.restore();
      }
      blur(0,0,1.58,2.98,0.64);
      blur(0,0,1.10,2.50,0.98);
      blur(0,0.17,1.15,1.82,0.95);
      blur(0,-2.02,1.38,0.5,0.88);
      blur(0,-1.34,1.4,0.44,0.75);
      blur(0,1.45,1.45,0.59,0.74);
      blur(0,1.93,0.91,0.38,0.83);
      for (const side of [-1,1]) for(const z of [-1.35,1.39]) {
        blur(0.835*side,z,0.54,0.49,0.8);
        blur(0.835*side,z,0.34,0.25,1);
        blur(0.835*side,z,0.27,0.17,1);
      }
    });
    // Race paint and crossing stripes extend up to 17 mm above the asphalt.
    const mesh=plane(parent,3.25,6.2,[0,detail?.012:.021,0],[-PI/2,0,0],tx,{polygonOffset:false});
    mesh.name='contactShadow';
    if(detail)return;
    const flat=mesh.quaternion.clone(), yaw=new T.Quaternion(), up=v(0,1,0);
    return ()=>{
      // Cancel suspension pitch and roll. In world space the footprint
      // follows the car's heading, even during a broadside slide.
      yaw.setFromAxisAngle(up,parent.rotation.y);
      mesh.quaternion.copy(parent.quaternion).invert();
      mesh.position.set(0,.021,0).applyQuaternion(mesh.quaternion);
      mesh.quaternion.multiply(yaw).multiply(flat);
    };
  }
  // The studio's light panels are also reflected in the painted coachwork.
  function studioMap() {
    const faces=Array.from({length:6},(_,face)=>canvas(256,256,(ctx,w,h)=>{
      ctx.fillStyle='#08090b'; ctx.fillRect(0,0,w,h);
      const band=(y,height,color)=>{
        ctx.fillStyle=color; ctx.fillRect(4,y,w-8,height);
      };
      if(face===2) {
        band(24,55,'#e8eeff'); band(101,8,'#fffffc'); band(150,83,'#e6e8ed');
      } else if(face!==3) {
        band(28,48,'#8995a5');band(90,8,'#fffffb');
        band(105,2,'#fff'); band(143,80,'#62656b');
        ctx.fillStyle='#10141a'; ctx.fillRect(107,0,9,130);
      }
    }));
    const tex=new T.CubeTexture(faces); tex.colorSpace=T.SRGBColorSpace; tex.needsUpdate=true;
    return tex;
  }
  // Batch disconnected geometries by finish. Shared vertex normals on the
  // loft sections provide highlights along the length of each fairing.
  function kit(parent,detail,studio=null) {
    // Garage parts stay independently detachable for the next installation.
    // Race versions remain merged by material.
    const sections=new Map();
    let target,batches;
    function use(node=parent){
      target=node;
      if(!sections.has(node))sections.set(node,{});
      batches=sections.get(node);
    }
    use();
    function add(shape,color,style='satin',pos,rot) {
      const rubber=style==='tire';
      if(!detail && style!=='lamp') style='satin';
      const part=batches[style] || (batches[style]={pos:[],norm:[],col:[]});
      if(rot) {
        if(rot.isQuaternion) shape.applyQuaternion(rot);
        else shape.applyQuaternion(new T.Quaternion().setFromEuler(new T.Euler(...rot)));
      }
      if(pos)shape.translate(...pos);
      const a=shape.attributes.position.array,n=shape.attributes.normal.array;
      const ix=shape.index?.array, color3=new T.Color(color);
      for(let i=0;i<(ix?ix.length:a.length/3);i++) {
        const j=(ix?ix[i]:i)*3;
        part.pos.push(a[j],a[j+1],a[j+2]);
        part.norm.push(n[j],n[j+1],n[j+2]);
        // Contact occlusion along the floor and beneath the sidepod lip.
        let ambient=style==='paint' ? 0.49+0.51*Math.min(1,Math.max(0,(a[j+1]-0.075)/0.39)) : 1;
        if(rubber && !detail) {
          // Soft uneven wear travels with the rotating rear tires in chase view.
          const angle=Math.atan2(a[j+1],a[j+2]);
          ambient+=0.31*Math.cos(angle*2)+0.16*Math.sin(angle*5);
        }
        part.col.push(color3.r*ambient,color3.g*ambient,color3.b*ambient);
      }
      shape.dispose();
    }
    function box(color,p,d,rot,style) { add(new T.BoxGeometry(...d),color,style,p,rot); }
    function cyl(color,p,r,l,rot,style,n=detail?24:12) {
      add(new T.CylinderGeometry(r,r,l,detail?n:Math.min(n,12)),color,style,p,rot);
    }
    function bulb(color,p,d,style) {
      add(new T.SphereGeometry(1,detail?24:9,detail?14:5).scale(...d),color,style,p);
    }
    function rod(color,a,b,r,style,sides=detail?10:6) {
      const av=v(...a),bv=v(...b),delta=bv.clone().sub(av);
      const q=new T.Quaternion().setFromUnitVectors(v(0,1,0),delta.clone().normalize());
      if(detail)cyl(color,av.lerp(bv,0.5).toArray(),r,delta.length(),q,style,sides);
      else add(new T.CylinderGeometry(r,r,delta.length(),4,1,true),color,style,av.lerp(bv,0.5).toArray(),q);
    }
    function tube(color,path,r,style) {
      const points=path.map(a=>v(...a));
      const curve=new T.CatmullRomCurve3(points);
      add(new T.TubeGeometry(curve,(detail?6:2)*points.length,r,detail?10:5,false),color,style);
    }
    function surface(color,rows,style,closed=false) {
      const g=new T.BufferGeometry(),indices=[],n=rows[0].length;
      const vertices=rows.flat(2);
      for(let i=1;i<rows.length;i++)for(let j=0;j<n-(closed?0:1);j++) {
        const a=(i-1)*n+j,b=(i-1)*n+(j+1)%n;
        indices.push(a,b,a+n,b,b+n,a+n);
      }
      if(closed) for(let j=1; j<n-1; j++) {
        const k=(rows.length-1)*n;
        indices.push(0,j+1,j,k,k+j,k+j+1);
      }
      g.setAttribute('position',new T.Float32BufferAttribute(vertices,3));
      g.setIndex(indices); g.computeVertexNormals(); add(g,color,style);
    }
    // z, half-width, bottom, top, x-offset. Chamfered asymmetric section.
    function loft(color,profiles,style='paint') {
      const arc=[[-0.72,0],[-1,0.15],[-1,0.60],[-0.94,0.85],[-0.78,0.975],
                 [-0.52,1],[0.52,1],[0.78,0.975],[0.94,0.85],[1,0.60],[1,0.15],[0.72,0]];
      const section=detail?arc:arc.filter((_,i)=>![2,4,7,9].includes(i));
      surface(color,profiles.map(([z,w,b,t,x=0])=>section.map(([u,y])=>[x+w*u,b+(t-b)*y,z])),style,true);
    }
    // Side plate, given perimeter points in (z,y).
    function plate(color,x,width,points,style='satin') {
      const s=new T.Shape(points.map(([z,y])=>new T.Vector2(-z,y)));
      const g=new T.ExtrudeGeometry(s,{depth:width,bevelEnabled:false});
      add(g,color,style,[x-width*0.5,0,0],[0,PI/2,0]);
    }
    function finish() {
      for(const [owner,section] of sections)for(const [type,p] of Object.entries(section)) {
        const geom=new T.BufferGeometry();
        for(const [attr,data] of [['position',p.pos],['normal',p.norm],['color',p.col]]) {
          geom.setAttribute(attr,new T.Float32BufferAttribute(data,3));
        }
        const props={side:T.DoubleSide,vertexColors:true};
        const options={
          satin:{shininess:26,specular:detail?0x232734:0x242528},
          metal:{shininess:58,specular:0x787d80,...(studio ? {
            envMap:studio,combine:T.AddOperation,reflectivity:.11
          }:{})},
          tire:{shininess:33,specular:0x272931},
          paint:{shininess:92,specular:0x413c39,...(studio ? {
            envMap:studio, combine:T.AddOperation, reflectivity:0.106
          }:{})},
          glass:{shininess:120,specular:0xaaaacc,...(studio ? {
            envMap:studio, combine:T.AddOperation, reflectivity:0.34
          }:{})}
        };
        const mat=type==='lamp' ? new T.MeshBasicMaterial(props) :
            new T.MeshPhongMaterial({...props,...options[type]});
        const mesh=new T.Mesh(geom,mat); mesh.name=type; owner.add(mesh);
      }
    }
    return {box,cyl,bulb,rod,tube,surface,loft,plate,finish,add,use,owner:()=>target};
  }
  function tireArt(text,tire) {
    return texture(512,512,(ctx,w,h)=>{
      ctx.translate(w/2,h/2);
      const yellow=['#ff5751','#ffdc57','#50c7ff'][tire];
      for(const [radius,width,color] of [[238,5,yellow],[231,1,'#544f3a'],[192,2,'#81858a'],[181,3,'#161920']]){
        ctx.beginPath();ctx.arc(0,0,radius,0,PI*2);ctx.strokeStyle=color;ctx.lineWidth=width;ctx.stroke();
      }
      function arc(text,start,step,color,size) {
        ctx.save(); ctx.rotate(start);
        ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillStyle=color;
        ctx.font='italic 900 '+size+'px "Arial Black",Arial,sans-serif';
        for(const ch of text) {ctx.fillText(ch,0,-212);ctx.rotate(step);}
        ctx.restore();
      }
      const letters=Array.from(text);
      const step=Math.min(.15,2.09/Math.max(1,letters.length));
      arc(letters,-step*(letters.length-1)/2,step,yellow,Math.min(36,step*244));
      arc(['SOFT','HARD','WET'][tire],PI-(tire===2?.162:.243),.162,yellow,37);
      for(let i=0;i<2;i++) {
        ctx.rotate(PI/2+i*PI/2);
        stripes(ctx,-24,-221,12,22,yellow);
        for(let j=0;j<7;j++)ctx.fillRect(-80+j*5,-217,2,10);
      }
    });
  }
  function wheel(root,x,z,w,detail,art,tire,brakes) {
    const side=Math.sign(x), hub=group(root,x,0.345,z), rim=group(hub);
    const {add,cyl,rod,finish,use}=kit(rim,detail), depth=w/2, E=[0,0,PI/2];
    const rotor=detail?group(hub):null;
    if(rotor)rotor.name='Brake assembly';
    const profile=[
      [0.225,-depth+0.011],[0.24,-depth],[0.30,-depth-0.006],
      [0.321,-depth],[0.341,-depth+0.024],[0.344,-depth+0.048],
      [0.345,0],[0.344,depth-0.048],[0.341,depth-0.024],[0.321,depth],
      [0.30,depth+0.006],[0.24,depth],[0.225,depth-0.011],
      [0.225,-depth+0.011]
    ];
    const n=detail?52:20;
    const curve=detail?profile:profile.filter((_,i)=>[0,2,4,8,10,11,12].includes(i));
    add(new T.LatheGeometry(curve.map(p=>new T.Vector2(...p)),n),0x1e2025,'tire',null,E);
    if(tire===2) {
      // Directional tread blocks rotate with the wheel. In contrast, the
      // calipers attach to the non-spinning hub below.
      const tracks=detail?34:18;
      const radius=detail?.346:.343;
      const block=new T.BufferGeometry(),tris=[];
      function tread(d,a,hw,offset) {
        return [d*hw,Math.sin(a+offset)*radius,Math.cos(a+offset)*radius];
      }
      for(let j=0;j<tracks;j++)for(const d of [-1,1]) {
        const a=2*PI*j/tracks,w=.05;
        const A=tread(d,a,.001,0), B=tread(d,a,depth*.775,.2);
        const C=tread(d,a,.001,w), D=tread(d,a,depth*.775,.2+w);
        tris.push(...A,...B,...C,...B,...D,...C);
      }
      block.setAttribute('position',new T.Float32BufferAttribute(tris,3));block.computeVertexNormals();
      add(block,0x07080b,'satin');
    }
    const ext=depth*side;
    cyl(shell,[0,0,0],0.227,w-0.015,E,'metal',n);
    cyl(0x08090d,[ext-side*0.008,0,0],0.209,0.01,E,'satin',n);
    function ring(r,x,d,color) {
      add(new T.TorusGeometry(r,d,detail?6:4,n),color,'metal',[x,0,0],[0,PI/2,0]);
    }
    if(detail) {
      plane(rim,0.69,0.69,[ext+side*0.008,0,0],[0,side*PI/2,0],art);
      ring(0.222,ext,0.009,0x838789);ring(0.205,ext,0.006,0x383a3c);
      ring(0.234,ext+side*0.004,0.004,0x131415);
      ring(0.32,ext,0.002,0x27282a);
      for(const d of [-1,1]) {
        add(new T.TorusGeometry(0.3441,0.0018,4,n),0x131418,'tire',
          [d*(depth-0.049),0,0],[0,PI/2,0]);
      }
      // The disc and fixed caliper stay on the spindle when a tire comes off.
      use(rotor);
      const disk=[.147,.169,.185][brakes],caliper=[0x9cabb6,0xfa342b,0xffb02b][brakes];
      cyl([0x787b80,0x686870,0x363b43][brakes],[ext-side*0.001,0,0],disk,0.005,E,'metal',n);
      cyl(black,[ext+side*0.002,0,0],0.097,0.006,E,'satin',n);
      ring(disk-.003,ext+side*0.003,0.003,0x8b8984);
      const fixed=kit(rotor,true);
      fixed.cyl(trim,[ext-side*.012,0,0],.073,.027,E,'metal',18);
      fixed.cyl(steel,[ext+side*.009,0,0],.049,.021,E,'metal',18);
      fixed.cyl(black,[ext+side*.023,0,0],.026,.011,E,'satin',6);
      for(let j=0;j<5;j++){
        const a=2*PI*j/5;
        fixed.cyl(steel,[ext+side*.013,.06*Math.cos(a),.06*Math.sin(a)],.008,.019,E,'metal',6);
      }
      fixed.box(caliper,[ext+side*.009,.007,disk-.022],[.016,.134,.061],[.04,0,0],'paint');
      fixed.box(black,[ext+side*.018,.007,disk-.022],[.003,.074,.012],[.04,0,0]);
      fixed.finish();
      for(let i=0;i<24;i++){
        const a=PI*i/12;
        cyl(black,[ext+side*0.004,(disk-.023)*Math.cos(a),(disk-.023)*Math.sin(a)],0.006,0.004,E,'satin',6);
      }
      use();
    }
    for(let i=0;i<(detail?10:6);i++) {
      const a=i*PI*2/(detail?10:6);
      const r=(depth+0.016)*side;
      const tip=[r,0.207*Math.cos(a+0.13),0.207*Math.sin(a+0.13)];
      const center=[ext+side*0.033,0.048*Math.cos(a),0.048*Math.sin(a)];
      rod(0x363942,center,tip,detail?0.012:0.019,'metal',6);
      if(detail) {
        rod(0x454850,center,[r,0.206*Math.cos(a-0.05),0.206*Math.sin(a-0.05)],0.008,'metal',5);
      }
    }
    if(!detail) {
      add(new T.RingGeometry(0.286,0.303,n),[0xfc514c,0xf2c83b,0x40b3ed][tire],'satin',
        [ext+side*0.008,0,0],[0,side*PI/2,0]);
    }
    if(detail)cyl(0x43454d,[ext+side*0.02,0,0],0.073,0.05,E,'metal',16);
    cyl([steel,gold,0xff812b][brakes],[ext+side*0.049,0,0],0.041,0.022,E,'metal',6);
    if(detail)cyl(black,[ext+side*0.061,0,0],0.025,0.008,E,'metal',12);
    if(detail)for(let i=0;i<5;i++) {
      const a=i*PI*2/5;
      cyl(black,[ext+side*0.045,0.055*Math.cos(a),0.055*Math.sin(a)],0.008,0.006,E,'metal',6);
    }
    finish(); return {hub,rim,rotor,front:z<0};
  }
  // The lower inspection tray is an exploded view, separate from the race
  // mesh. X is across the chassis, Z runs from nose to gearbox. The tray's
  // local +Y points out of the car once the camera rig rolls the chassis.
  function lowerTray(root,c) {
    const deck=group(root);
    deck.name='coolingHardware'; deck.rotation.z=PI;
    const p=kit(deck,true);
    const motion=root.userData.motion;
    // The fan travels with a complete radiator swap but can be serviced by
    // itself. These groups inherit the inspection tray's inverted axes.
    const select=key=>p.use(motion.mount(key,key==='fan'?motion.slots.rad:deck));
    const {box,cyl,rod,tube,add}=p;
    const hot=0xf25e36,cold=0x10a7e6,teal=0x52d7c1;
    const navy=0x1f2833,alloy=0x9eabb7;
    const b=c.b,frame=[0x53616c,0xbcc8d3,0x16191d][b.body];
    const paths=[],spinners=[],labels=[];
    function tag(title,x,z,width,col) {
      const map=texture(768,144,(ctx,w,h)=>{
        ctx.fillStyle='#0b0e14';ctx.fillRect(0,0,w,h);
        ctx.strokeStyle='#515d6d';ctx.lineWidth=6;ctx.strokeRect(0,0,w,h);
        ctx.fillStyle=col;ctx.fillRect(0,0,19,h);
        word(ctx,title,118,394,77,675,'#fcfcfc','bold');
      });
      const sprite=new T.Sprite(new T.SpriteMaterial({map,transparent:true,depthTest:false,
        depthWrite:false,fog:false}));
      sprite.renderOrder=8; sprite.scale.set(width,0.117,1);
      sprite.position.set(x,0.238,z);sprite.name=title;deck.add(sprite);labels.push(sprite);
    }
    function disc(x,z,y,r,t,col=alloy,finish='metal',sides=28) {
      cyl(col,[x,y,z],r,t,null,finish,sides);
    }
    function hoop(x,z,y,r,thick,col) {
      add(new T.TorusGeometry(r,thick,6,38),col,'metal',[x,y,z],[PI/2,0,0]);
    }
    function screw(x,z,y,r=.012) {
      disc(x,z,y,r,.012,steel,'metal',6);
      disc(x,z,y+.006,r*.52,.003,black,'satin',6);
    }
    function route(points,col,speed=1) {
      const path=points.map(([x,z,y=.123])=>[x,y,z]);
      tube(black,path,.039);
      tube(col,path.map(([x,y,z])=>[x,y+.014,z]),.029,'lamp');
      const curve=new T.CatmullRomCurve3(path.map(([x,y,z])=>v(x,y+.047,z)));
      const length=curve.getLength();
      const n=Math.max(1,Math.round(length/.18));
      paths.push({curve,length,n,speed});
    }
    function nozzle(x,z,angle=0) {
      const dx=Math.cos(angle), dz=Math.sin(angle);
      for(const [offset,r,metal] of [[-.018,.049,trim],[.0,.052,alloy],[.021,.047,trim]]) {
        rod(metal,[x+dx*(offset-.01),.123,z+dz*(offset-.01)],
          [x+dx*(offset+.01),.123,z+dz*(offset+.01)],r,'metal',8);
      }
    }
    function blades(x,z,y,r,count,speed,color) {
      const fan=group(p.owner(),x,y,z);
      const k=kit(fan,true);
      for(let i=0;i<count;i++) {
        const a=i*PI*2/count;
        const point=(d,offset,height)=>[Math.cos(a+offset)*d*r,height,Math.sin(a+offset)*d*r];
        k.surface(i===0?ivory:color,[[
          point(.19,0,.002),point(.44,.024,.003),point(.69,.106,.006),point(.95,.32,.006)
        ],[
          point(.19,.61,-.004),point(.44,.53,-.005),point(.69,.62,-.008),point(.95,.69,-.006)
        ]],'metal');
      }
      k.finish(); spinners.push({fan,speed});
      disc(x,z,y,r*.28,.03,navy);
      disc(x,z,y+.017,r*.17,.01,color);
      screw(x,z,y+.02,r*.088);
    }
    // Structural rails and service-panel fasteners.
    box(black,[0,-.017,.078],[1.612,.091,2.151]);
    box(navy,[0,.027,.07],[1.54,.025,2.083]);
    for(const side of [-1,1]) {
      box(frame,[side*.774,.053,.07],[.067,.065,2.17],null,'metal');
      box(frame,[0,.053,.07+side*1.055],[1.50,.065,.061],null,'metal');
      for(let j=0;j<8;j++)screw(side*.774,-.91+j*.281,.092,.015);
      for(let j=0;j<3;j++)screw(-.506+j*.509,.07+side*1.055,.092,.015);
      box(0x465360,[side*.665,.047,.077],[.107,.019,1.97]);
      for(let j=0;j<35;j++)box(0x1b232f,[side*.665,.061,-.888+j*.056],[.084,.01,.018],[-.18,0,-.23]);
    }
    // Gear cases and half-shafts flank the open service tray on driven axles.
    for(const z of b.drive===0?[-1.35]:b.drive===1?[1.39]:[-1.35,1.39]) {
      const tint=[0x636e7a,0xbd8d49,0x577a9b][b.diff??1];
      const sideAxis=[0,0,PI/2];
      cyl(0x313942,[0,-.028,z],.127,.329,sideAxis,'metal',14);
      cyl(tint,[0,-.021,z],.136,.085,sideAxis,'metal',18);
      for(const d of [-1,1]){
        cyl(0x76808a,[d*.143,-.028,z],.134,.023,sideAxis,'metal',14);
        cyl(shell,[d*.202,-.025,z],.075,.099,sideAxis,'metal',14);
        cyl(tint,[d*.221,-.025,z],.081,.026,sideAxis,'metal',14);
        rod(trim,[d*.248,-.025,z],[d*.452,-.045,z],.023,'metal');
        rod(trim,[d*.452,-.045,z],[d*.683,-.248,z],.023,'metal');
        cyl(black,[d*.442,-.035,z],.034,.021,sideAxis,'satin',12);
        for(let j=0;j<=b.diff;j++)
          cyl(steel,[d*(.053+j*.029),-.028,z],.132,.008,sideAxis,'metal',16);
      }
      const dir=z>0?1:-1;
      rod(graphite,[0,-.017,z-dir*.044],[0,-.017,z-dir*.354],.058,'metal');
      cyl(steel,[0,-.017,z-dir*.192],.068,.029,[PI/2,0,0],'metal',16);
    }
    // Hot jacket outlet to heat exchanger. Cold outlet to retained liquid,
    // then pump to jacket. The optional battery plate gets a parallel branch.
    const coreX=.292, coreZ=-.537, rz=[.42,.626,.815][b.rad], rx=[.302,.407,.519][b.rad];
    const motorX=.295,motorZ=.675;
    const tankX=-.319,tankZ=-.604,tr=[.11,.144,.187][b.tank],tl=[.235,.318,.419][b.tank];
    const pumpX=-.307,pumpZ=.026,pr=[.132,.16,.196][b.pump];
    route([[.448,motorZ-.19],[.448,.267],[.393,.14],[.393,coreZ+rz*.437]],hot);
    route([[coreX-rx*.41,coreZ-.087],[.012,coreZ-.087],[-.056,tankZ],[tankX+tr*.74,tankZ]],cold);
    route([[tankX,tankZ+tl*.38],[tankX,-.251],[pumpX,pumpZ-pr*.76]],cold);
    route([[pumpX,pumpZ+pr*.7],[pumpX,.207],[-.204,.246],[.032,.246],[.165,.293],[.165,motorZ-.16]],cold);
    nozzle(.448,motorZ-.232,PI/2);nozzle(.393,coreZ+rz*.49,PI/2);
    nozzle(coreX-rx*.5,coreZ-.087);
    nozzle(tankX+tr,tankZ);nozzle(tankX,tankZ+tl*.49,PI/2);
    nozzle(pumpX,pumpZ-pr*.94,PI/2); nozzle(.165,motorZ-.231,PI/2);
    if(b.plate&&c.bat) {
      route([[-.201,.246],[-.254,.337],[-.254,.494]],cold,.58);
      route([[-.25,.862],[-.25,1.004],[-.053,1.031],[-.018,.978],[-.018,.581],
        [.007,.36,.184],[.172,.203,.202],[.395,.14]],teal,.58);
      nozzle(-.254,.466,PI/2);nozzle(-.254,.902,PI/2);
      disc(-.201,.246,.155,.044,.024,alloy);
    }
    // Fine radiator fins and perimeter header tanks. Core dimensions and the
    // animated fan swept area grow with the actual selected radiator tier.
    select('rad');
    box(black,[coreX,.096,coreZ],[rx,.122,rz]);
    for(const d of [-1,1]) {
      box(alloy,[coreX+d*rx*.5,.123,coreZ],[.031,.102,rz+.031],null,'metal');
      box(trim,[coreX,.112,coreZ+d*rz*.485],[rx,.148,.061],null,'metal');
      for(const e of [-1,1])screw(coreX+e*(rx*.5-.016),coreZ+d*rz*.481,.191);
    }
    // The compact unit has bare alloy tanks. The two larger cores get
    // color-coded header rails and the long core an extra cross-brace.
    const rail=[0x677782,0xdc7e38,0x529cba][b.rad];
    for(const d of [-1,1]){
      box(rail,[coreX,.19,coreZ+d*rz*.485],[rx-.074,.019,.039],null,'metal');
      if(b.rad)for(let i=0;i<b.rad;i++)
        box(rail,[coreX+d*(rx*.5-.033-.017*i),.18,coreZ],[.011,.014,rz-.083],null,'metal');
      if(b.rad===2)box(alloy,[coreX,.185,coreZ+d*.28],[rx-.039,.012,.021],null,'metal');
    }
    const cells=10+6*b.rad;
    for(let j=0;j<cells;j++)
      box(0x738895,[coreX,.151,coreZ+(.5-(j+.5)/cells)*(rz-.091)],[rx-.039,.032,.014],null,'metal');
    for(let j=0;j<=5;j++)box(0x46505a,[coreX+(j-2.5)*(rx-.065)*.2,.168,coreZ],
      [.009,.009,rz-.068],null,'metal');
    if(b.fan) {
      select('fan');
      const fr=rx*.45;
      hoop(coreX,coreZ,.202,fr,.019,black);
      hoop(coreX,coreZ,.213,fr,.008,trim);
      for(const d of [-1,1])for(const e of [-1,1]){
        rod(shell,[coreX+d*fr*.66,.2,coreZ+e*fr*.67],[coreX+d*rx*.43,.2,coreZ+e*rz*.453],.013);
      }
      blades(coreX,coreZ,.21,fr-.011,7,-4.6,0xa6b8c4);
      hoop(coreX,coreZ,.227,fr*.25,.007,rail);
    }
    p.use();
    tag(b.fan?'RADIATOR + FAN':'RADIATOR',.673,coreZ,b.fan ? .876 : .607,'#fb8b59');
    // Heat source with jacket channels, ribs, manifold and service screws.
    box(graphite,[motorX,.098,motorZ],[.536,.117,.442],null,'metal');
    box(0x51271c,[motorX,.153,motorZ],[.496,.024,.399],null,'metal');
    for(let i=-2;i<=2;i++){
      box(0xc06f41,[motorX+i*.087,.176,motorZ],[.057,.031,.337],null,'metal');
      for(const d of [-1,1])box(0x5e321f,[motorX+i*.087,.195,motorZ+d*.137],[.031,.007,.046]);
    }
    for(const d of [-1,1]) {
      box(alloy,[motorX+d*.248,.158,motorZ],[.038,.051,.441],null,'metal');
      box(alloy,[motorX,.155,motorZ+d*.20],[.481,.051,.033],null,'metal');
      for(const e of [-1,1])screw(motorX+d*.245,motorZ+e*.184,.189,.017);
    }
    box(black,[motorX,.193,motorZ],[.151,.047,.248]);
    box(0xe5783f,[motorX,.22,motorZ],[.019,.008,.207],null,'lamp');
    tag(c.ev?'MOTOR JACKET':'ENGINE JACKET',.674,motorZ,.824,'#fb8b59');
    // Expansion tank with a visible liquid column, bands and filler neck.
    select('tank');
    box(trim,[tankX,.093,tankZ],[tr*2.04,.126,tl],null,'metal');
    box(0x074362,[tankX,.151,tankZ],[tr*1.94,.082,tl*.88],null,'glass');
    box(0x1887be,[tankX-tr*.25,.195,tankZ],[tr*1.34,.009,tl*.85],null,'lamp');
    box(0x7fe8ff,[tankX+tr*.35,.202,tankZ],[.013,.009,tl*.81],null,'lamp');
    for(const d of [-1,1]) {
      box(alloy,[tankX,.13,tankZ+d*tl*.456],[tr*2.16,.17,.034],null,'metal');
      box(trim,[tankX+tr*d*.91,.15,tankZ],[.026,.112,tl*.94],null,'metal');
      screw(tankX+tr*d*.862,tankZ-tl*.444,.216,.012);
    }
    // Standard and endurance reservoirs use retaining straps. A second
    // inspection cap marks the extra chamber on the endurance reservoir.
    if(b.tank)for(let i=0;i<b.tank;i++){
      const z=tankZ+tl*(.035+i*.143);
      box(0x455567,[tankX,.203,z],[tr*2.01,.022,.029],null,'metal');
      box(alloy,[tankX,.215,z],[tr*1.95,.006,.014],null,'metal');
      for(const d of [-1,1])screw(tankX+tr*d*.88,z,.216,.013);
    }
    if(b.tank===2){
      disc(tankX-tr*.584,tankZ-tl*.218,.203,tr*.263,.028,black);
      disc(tankX-tr*.584,tankZ-tl*.218,.226,tr*.174,.018,alloy,'metal',6);
    }
    disc(tankX+tr*.181,tankZ-tl*.22,.207,tr*.41,.038,graphite,'metal',10);
    disc(tankX+tr*.181,tankZ-tl*.22,.231,tr*.255,.009,gold,'metal',10);
    for(let i=-2;i<=2;i++)box(ivory,[tankX+i*tr*.27,.204,tankZ+tl*.282],[.007,.008,.043-(i%2)*.012]);
    tag('RESERVOIR',-.657,tankZ,.657,'#36bae9');
    // Open pump impeller so its relative RPM is visible during inspection.
    select('pump');
    disc(pumpX,pumpZ,.113,pr+.027,.126,trim);
    disc(pumpX,pumpZ,.178,pr,.027,0x073552);
    const outer=[trim,alloy,0xdc8545][b.pump];
    const fins=4+b.pump*2;
    hoop(pumpX,pumpZ,.181,pr,.019,outer);
    hoop(pumpX,pumpZ,.197,pr-.018,.005,cold);
    for(let i=0;i<fins;i++){
      const angle=(i+.5)*2*PI/fins;
      const x=pumpX+Math.cos(angle)*(pr+.007),z=pumpZ+Math.sin(angle)*(pr+.007);
      disc(x,z,.174,.021,.041,outer);
      screw(x,z,.199,.014);
    }
    blades(pumpX,pumpZ,.202,pr-.02,fins,2.15+c.pump.rpm/2380,[0x55b3ca,0x43c7ef,0x60e2ce][b.pump]);
    tag('PUMP',-.657,pumpZ,.377,'#36bae9');
    p.use();
    if(c.bat) {
      const tx=-.314,tz=.679;
      box(black,[tx,.089,tz],[.397,.096,.446]);
      if(b.plate)select('plate');
      box(b.plate?alloy:trim,[tx,.148,tz],[.36,.037,.416],null,'metal');
      for(let i=-2;i<=2;i++){
        box(b.plate?0x0b6071:navy,[tx+i*.062,.177,tz],[.048,.024,.348],null,'metal');
        box(b.plate?teal:0xa3acb3,[tx+i*.062,.192,tz],[.015,.007,.282],null,'lamp');
      }
      for(const d of [-1,1])for(const e of [-1,1])screw(tx+d*.163,tz+e*.18,.173);
      if(b.plate){
        for(const side of [-1,1]){
          box(0x18b9ac,[tx,.18,tz+side*.165],[.291,.022,.023],null,'metal');
          disc(tx+.092*side,tz+side*.165,.192,.024,.021,alloy,'metal',6);
        }
      }
      tag(b.plate?'COLD PLATE':'AIR-COOLED PACK',-.657,tz,b.plate ? .66 : .907,'#5cddc2');
    } else {
      // The combustion-only chassis retains the air duct, with no battery.
      box(black,[-.315,.091,.689],[.41,.082,.569]);
      for(let j=0;j<8;j++)box(trim,[-.315,.123,.473+j*.063],[.351,.029,.047],[-.36,0,0],'metal');
    }
    p.finish();
    const dots=new T.InstancedMesh(new T.SphereGeometry(.017,7,5),
      new T.MeshBasicMaterial({color:0xf3ffff}),paths.reduce((count,p)=>count+p.n,0));
    dots.instanceMatrix.setUsage(T.DynamicDrawUsage);dots.frustumCulled=false;deck.add(dots);
    motion.labels=labels;motion.flow=dots;
    const point=v(),m=new T.Matrix4();
    return function(seconds) {
      deck.visible=seconds!=null;
      if(!deck.visible)return;
      // A sprite faces the camera, so fade it in only when the tray faces up.
      const opacity=Math.min(1,Math.max(0,(-Math.cos(root.rotation.z)-.35)*2.9));
      for(const label of labels)label.material.opacity=opacity;
      for(const {fan,speed} of spinners)fan.rotation.y=seconds*speed;
      let i=0;
      const rate=.21+c.pump.flow*.005;
      for(const {curve,length,n,speed} of paths) {
        for(let j=0;j<n;j++) {
          curve.getPointAt((j/n+seconds*rate*speed/length)%1,point);
          dots.setMatrixAt(i++,m.makeTranslation(point.x,point.y,point.z));
        }
      }
      dots.instanceMatrix.needsUpdate=true;
    };
  }
  function inspect(obj,seconds) {
    const m=obj?.userData?.motion;
    if(!m || !m.detail)return;
    if(!m.tray && seconds!=null)m.tray=lowerTray(obj,m.config);
    if(m.tray)m.tray(seconds);
  }
  // Exposed rear assemblies are silhouettes for the six different layouts.
  // The race LOD drops individual clamps, pipes, port lips and cooling fins.
  function powerUnit(parts,c,detail,color) {
    const {box,cyl,rod,tube,add}=parts;
    const engine=c.b.engine, copper=0xea802c, zinc=0x92a1a9, sand=0xb8925c;
    const long=[PI/2,0,0], across=[0,0,PI/2];
    box(black,[0,.496,1.01],[.53,.124,.815]);
    box(0x4d555e,[0,.552,1.019],[.43,.119,.721],null,'metal');
    parts.use(parts.mount('diff'));
    // The differential casing occupies the driven axle or both axles.
    for(const z of c.b.drive===0?[-1.35]:c.b.drive===1?[1.39]:[-1.35,1.39]) {
      const variant=c.b.diff??1;
      const gearColor=[0x7e8991,0xb78446,0x28394a][variant];
      cyl(trim,[0,.339,z],.138,.437,across,'metal',10);
      if(detail)for(const side of [-1,1]) {
        cyl(gearColor,[side*.23,.339,z],.109,.058,across,'metal',10);
        cyl(gearColor,[side*.069,.339,z],.145,.103,across,'metal',20);
        for(let j=0;j<8;j++){
          const a=2*PI*j/8;
          cyl(steel,[side*.131,.339+.117*Math.cos(a),z+.117*Math.sin(a)],.011,.023,across,'metal',6);
        }
        cyl(shell,[side*.271,.339,z],.067,.042,across,'metal',12);
        for(let j=0;j<variant+1;j++)cyl(steel,[side*(.208+j*.019),.339,z],.113,.006,across,'metal',10);
      }
    }
    parts.use(parts.mount('engine'));
    function motor(z,r,yy) {
      const length=.564;
      cyl(0x35454f,[0,yy,z],r,length,across,'metal',detail?36:14);
      for(const d of [-1,1]) {
        cyl(copper,[d*.178,yy,z],r*1.055,.127,across,'metal',detail?32:12);
        if(detail)for(let j=-2;j<=2;j++)cyl(0x995134,[d*.178+j*.023,yy,z],r*1.073,.006,across,'metal',32);
        cyl(zinc,[d*.26,yy,z],r*1.1,.055,across,'metal',detail?32:12);
        cyl(black,[d*.298,yy,z],r*.858,.036,across,'satin',detail?32:12);
        cyl(0x27bfdf,[d*.32,yy,z],r*.674,.009,across,'lamp',detail?28:10);
        cyl(0x283344,[d*.329,yy,z],r*.536,.021,across,'metal',detail?24:10);
        cyl(steel,[d*.344,yy,z],r*.273,.016,across,'metal',8);
        if(detail) {
          for(let j=0;j<8;j++){
            const a=PI*j/4;
            cyl(steel,[d*.294,yy+r*.949*Math.cos(a),z+r*.949*Math.sin(a)],.009,.017,across,'metal',6);
          }
          tube(0xf38925,[[d*.093,yy+.83*r,z],[d*.135,yy+1.2*r,z-.074],
            [d*.226,yy+r*.843,z-.177],[d*.268,.559,z-.22]],.016);
        }
      }
      box(black,[0,yy+.938*r,z],[.191,.036,r*1.04]);
      for(let j=-2;j<=2;j++)box(0x62e7ff,[j*.032,yy+.938*r+.022,z],[.011,.008,.109],null,'lamp');
    }
    function trumpet(x,y,z,r) {
      cyl(zinc,[x,y-.057,z],r*.714,.128,null,'metal',detail?16:8);
      cyl(sand,[x,y,z],r,.026,null,'metal',detail?16:8);
      cyl(black,[x,y+.014,z],r*.754,.006,null,'satin',detail?16:8);
    }
    if(engine===3 || engine===4) {
      if(engine===3)motor(1.018,.219,.727);
      else {motor(.812,.164,.747);motor(1.228,.164,.694);}
      box(0x222d39,[0,.66,.579],[.402,.117,.157]);
      for(let i=-2;i<=2;i++)box(steel,[.064*i,.722,.579],[.021,.033,.124],null,'metal');
    } else if(engine===0) {
      box(trim,[0,.661,.934],[.355,.166,.619],null,'metal');
      box(color,[0,.755,.934],[.39,.05,.626],null,'paint');
      for(let i=-1;i<=1;i++) {
        const z=.93+i*.183;
        trumpet(0,.846,z,.075);
        for(const d of [-1,1]) {
          cyl(zinc,[d*.139,.786,z],.024,.02,null,'metal',6);
          if(detail)tube(d<0?sand:steel,[[d*.14,.71,z],[d*.245,.709,z],
            [d*.294,.65,z+.034],[d*.274,.561,z+.145],[d*.218,.502,z+.201]],.023,'metal');
        }
      }
    } else if(engine===1) {
      // Opposed cylinders and a belt-driven supercharger with a three-port scoop.
      for(const d of [-1,1]) {
        for(let i=-1;i<=1;i++){
          const z=.963+i*.192;
          cyl(0x697783,[d*.232,.61,z],.091,.188,across,'metal',detail?16:8);
          if(detail)for(let j=0;j<4;j++)cyl(zinc,[d*(.231+.019*j),.61,z],.098,.01,across,'metal',16);
        }
        box(0x2f3945,[d*.326,.611,.961],[.065,.178,.611],null,'metal');
        box(color,[d*.361,.617,.966],[.012,.076,.531],null,'paint');
        if(detail)for(let i=-1;i<=1;i++){
          const z=.966+i*.174;
          tube(sand,[[d*.226,.554,z],[d*.346,.509,z+.051],
            [d*.347,.465,z+.102],[d*.309,.396,z+.275]],.021,'metal');
          cyl(steel,[d*.371,.617,z],.018,.024,across,'metal',6);
        }
        cyl(steel,[d*.095,.751,.979],.102,.561,long,'metal',detail?24:12);
        cyl(trim,[d*.095,.751,1.269],.078,.04,long,'metal',detail?24:12);
        cyl(zinc,[d*.095,.751,1.293],.047,.018,long,'metal',8);
      }
      box(zinc,[0,.858,.932],[.358,.111,.382],null,'metal');
      box(steel,[0,.944,.879],[.449,.156,.362],null,'metal');
      box(black,[0,.937,.691],[.405,.122,.024]);
      for(let i=-1;i<=1;i++) {
        cyl(0x9b3929,[.131*i,.938,.674],.048,.018,long,'metal',detail?16:8);
        box(0xf48256,[.131*i,.938,.66],[.077,.012,.007],null,'metal');
      }
      // Toothed belt and idler at the rear of the compressor.
      for(const d of [-1,1]) {
        cyl(black,[d*.095,.751,1.308],.071,.024,long,'satin',detail?22:10);
        cyl(zinc,[d*.095,.751,1.325],.051,.013,long,'metal',detail?22:10);
        cyl(0x454955,[d*.095,.751,1.34],.026,.018,long,'metal',6);
        rod(shell,[d*.161,.758,1.316],[d*.056,.584,1.316],.018);
      }
      box(black,[0,.813,1.311],[.206,.03,.036]);
      cyl(trim,[0,.578,1.31],.065,.047,long,'metal',12);
      cyl(steel,[0,.578,1.34],.035,.023,long,'metal',8);
      for(let j=0;j<6;j++)box(0x5b6169,[0,1.024,.761+j*.042],[.354,.014,.019],null,'metal');
      if(detail) {
        for(const d of [-1,1]) for(let i=0;i<5;i++)
          box(0x42494f,[d*.226,.941,.769+i*.06],[.007,.079,.026],[-.19,0,0]);
      }
    } else {
      // V12 carries two turbos. The shorter V8 leaves room for an electric stage.
      const count=engine===2?6:4;
      const center=engine===2?.984:.855;
      for(const d of [-1,1]) {
        box(0x5a636c,[d*.169,.684,center],[.207,.195,.117*count],[0,0,-d*.39],'metal');
        box(color,[d*.237,.763,center],[.123,.054,.12*count],[0,0,-d*.39],'paint');
        for(let i=0;i<count;i++) {
          const z=center+(i-(count-1)/2)*.112;
          trumpet(d*.126,.849,z,.048);
          if(detail) {
            tube(sand,[[d*.231,.689,z],[d*.299,.685,z],[d*.332,.623,z+.032],
               [d*.334,.56,z+.106],[d*.278,.501,z+.171]],.018,'metal');
            cyl(steel,[d*.249,.781,z],.014,.024,null,'metal',6);
          }
        }
        if(engine===2) {
          const hub=[d*.34,.696,1.23];
          add(new T.TorusGeometry(.106,.037,detail?10:5,detail?24:12),steel,'metal',hub,[0,PI/2,0]);
          cyl(black,hub,.084,.067,across,'satin',detail?20:9);
          cyl(copper,[d*.386,.696,1.23],.035,.057,across,'metal',8);
          if(detail) {
            for(let i=0;i<7;i++){
              const a=PI*2*i/7;
              rod(zinc,[d*.391,.696,1.23],[d*.384,.696+.066*Math.sin(a),1.23+.066*Math.cos(a)],.01,'metal');
            }
            tube(steel,[[d*.336,.818,1.232],[d*.336,.821,1.08],
              [d*.293,.779,.95],[d*.246,.751,.856]],.038,'metal');
          }
        }
      }
      if(engine===5)motor(1.273,.149,.645);
    }
  }
  function frameSkin(kind) {
    return texture(1024,96,(ctx,w,h)=>{
      const gradient=ctx.createLinearGradient(0,0,0,h);
      const tones=[['#a0a5a8','#48545d','#252d35'],['#f0f1ee','#a0acb8','#c3cbd4'],['#34404b','#141922','#0b0c12']][kind];
      for(let i=0;i<3;i++)gradient.addColorStop(i/2,tones[i]);
      ctx.fillStyle=gradient;ctx.fillRect(0,0,w,h);
      if(kind===2) {
        ctx.save();ctx.rotate(-.51);
        for(let i=-5;i<145;i++)for(let j=-3;j<50;j++){
          ctx.fillStyle=(i+j)%2?'#101319':'#323843';
          ctx.fillRect(i*9,j*18,8,17);
        }
        ctx.restore();
      } else {
        for(let i=0;i<h;i++){
          ctx.fillStyle='rgba(255,255,255,'+(Math.sin(i*3.3)*.046+.05)+')';ctx.fillRect(0,i,w,1);
        }
      }
      const title=['STEEL','ALUMINUM','CARBON'][kind];
      ctx.fillStyle='#14191f';ctx.fillRect(391,8,242,80);
      word(ctx,title,50,512,52,title.length*22,'#fafbfd','bold');
      for(const x of [28,190,834,996]){
        ctx.fillStyle='#171b22';ctx.beginPath();ctx.arc(x,47,12,0,2*PI);ctx.fill();
        ctx.fillStyle='#8a979f';ctx.beginPath();ctx.arc(x,46,7,0,2*PI);ctx.fill();
      }
    });
  }
  function make(c,color='#ed312b',number='07',detail=true,changedKey=null) {
    const root=new T.Group(), studio=detail?studioMap():null;
    const {box,cyl,bulb,rod,tube,surface,loft,plate,finish,add:kitAdd,use}=kit(root,detail,studio);
    const slots=Object.create(null);
    function mount(key,parent=root){
      if(!detail)return root;
      if(!slots[key]){
        slots[key]=group(parent);
        slots[key].name='Assembly '+key;
      }
      return slots[key];
    }
    const tire=c.b.tires??1, brakes=c.b.brakes??1;
    const team=Array.from(String(c.b.name||'').trim().toUpperCase()).slice(0,30).join('')||'PENKOVA';
    const logoScale=Math.min(1,Array.from(team).length/5);
    const art=detail?tireArt(team,tire):null, wheels=[];
    const paint=new T.Color(color), bright=(paint.r+2*paint.g+paint.b)/4>0.42;
    const ink=bright?'#12141b':'#fff', stripe=bright?shell:ivory;
    const no=decal(number), noseNo=bright?decal(number,ink):no;
    const name=detail?decal(team,ink):null;
    const rearBrand=decal(team.length<10?Array.from(team).join(' '):team);
    // A drift exposes the player's sidepod to the chase camera.
    const sideMark=(detail || number==='07')?texture(768,160,(ctx,w,h)=>{
      mark(ctx,8,10,184,136,ink);
      word(ctx,team,136,475,88,541*logoScale,ink);
    }):null;
    const tinyWord=detail?decal('THERMAL'):null;
    const f=c.b.front, r=c.b.rear, radiator=c.b.rad;
    const ev=c.ev, electric=c.bat;
    const body=[0x626e7a,0xc9d1d7,0x16181c][c.b.body];
    const skin=detail?frameSkin(c.b.body):null;
    const powerColor=electric?0x57d9fe:gold;
    const engineHeight=[0.87,0.948,1.02,0.759,0.828,0.994][c.b.engine];
    const fairingWidth=[0.164,0.20,0.228,0.172,0.222,0.241][c.b.engine];
    const groundShadow=shadow(root,detail);
    // Venturi floor, side skirts and rear diffuser.
    loft(0x101216,[[-1.01,0.21,0.061,0.104],[-0.83,0.72,0.066,0.12],
                   [-0.48,0.828,0.053,0.10],[0.85,0.825,0.05,0.114],
                   [1.05,0.58,0.041,0.14],[1.34,0.55,0.06,0.14],
                   [1.72,0.54,0.11,0.218],[1.95,0.58,0.182,0.223]],'satin');
    for(let i=-3;i<=3;i++) {
      plate(graphite,i*0.172,0.023,[[1.22,0.063],[1.88,0.095],[1.98,0.19],[1.48,0.184]]);
    }
    loft(body,[[-1.49,0.123,0.16,0.37],[-0.95,0.234,0.067,0.53],
               [-0.67,0.29,0.074,0.54],[0.61,0.31,0.076,0.58],
               [1.33,0.187,0.09,0.441],[1.85,0.14,0.19,0.412]],'satin');
    if(detail){
      // The under-skin frame is revealed when exchanging the chassis rails.
      // Its braces sit inside the fixed body shell while assembled.
      use(mount('body'));
      for(const d of [-1,1]){
        const x=d*.19;
        const path=[[-.724,.24],[-.51,.385],[.518,.385],[.861,.238]];
        tube(body,path.map(([z,y])=>[x,y,z]),.031,'metal');
        rod(body,[x,.151,-.724],[x,.151,.861],.035,'metal');
        for(let i=0;i<6;i++){
          const z=-.679+i*.278;
          const top=i===0||i===5?.247:.368;
          rod(body,[x,.15,z],[x,top,z],.021,'metal');
          if(i<5)rod(body,[x,top,z],[x,.15,z+.278],.017,'metal');
          cyl(steel,[x,.155,z],.027,.061,[0,0,PI/2],'metal',6);
          if(d===1&&i%2===0)rod(body,[-x,.15,z],[x,.15,z],.023,'metal');
        }
      }
      use();
      if(c.b.drive===2){
        use(mount('drive'));
        cyl(trim,[0,.294,.019],.033,2.719,[PI/2,0,0],'metal',16);
        for(const d of [-1,1]){
          cyl(steel,[0,.294,.02+d*.91],.045,.51,[PI/2,0,0],'metal',16);
          cyl(gold,[0,.294,.02+d*1.13],.057,.059,[PI/2,0,0],'metal',12);
        }
        use();
      }
    }
    // Central spring box and gently rising nose. The contrasting ridges carry
    // the visual line from the wing pylons all the way to the cockpit.
    loft(color,[[-2.29,0.058,0.128,0.179],[-2.265,0.086,0.101,0.212],
                [-2.16,0.097,0.10,0.248],[-1.98,0.106,0.134,0.294],
                [-1.62,0.128,0.188,0.419],[-1.34,0.164,0.217,0.514],
                [-0.954,0.222,0.203,0.602],[-0.71,0.265,0.152,0.651],
                [-0.52,0.29,0.157,0.67],[-0.39,0.295,0.192,0.664],
                [-0.21,0.297,0.23,0.565],[0.31,0.291,0.263,0.64],
                [0.49,0.29,0.231,0.595],[0.8,0.239,0.23,0.523],
                [1.24,0.18,0.23,0.46]]);
    const noseRows=[[-2.18,0.094,0.244],[-1.98,0.106,0.296],[-1.62,0.128,0.421],
                    [-1.34,0.164,0.517],[-0.954,0.222,0.605],[-0.71,0.265,0.654],
                    [-0.52,0.29,0.673]];
    for(const d of [-1,1]) {
      surface(stripe,noseRows.map(([z,w,t],i)=>[
        [w*d*0.58,t,z],[w*d*0.80,t-0.004,z],[w*d*0.914,t-0.019-i*0.004,z]
      ]),'paint');
      surface(black,noseRows.map(([z,w,t],i)=>[
        [w*d*0.942,t-0.022-i*0.004,z],[w*d*1.007,t-0.064-i*0.007,z],
        [w*d*1.009,t-0.091-i*0.011,z]
      ]),'satin');
    }
    plane(root,0.166,0.249,[0,0.480,-1.464],[-PI/2-0.324,0,PI],noseNo);
    if(detail) {
      plane(root,0.246*logoScale,0.084,[0,0.632,-0.867],[-PI/2-0.212,0,PI],name);
      plane(root,0.128,0.104,[0,0.336,-1.866],[-PI/2-0.324,0,PI],texture(192,120,(ctx)=>{
        mark(ctx,12,4,169,107,ink);
      }));
      cyl(0x292a30,[0,0.67,-0.595],0.011,0.22,[0.28,0,0]);
      bulb(black,[0,0.778,-0.566],[0.012,0.017,0.012]);
    }
    // The short fairing exposes the selected power unit behind the driver.
    loft(color,[[0.21,0.157,0.491,engineHeight-0.142],[0.293,fairingWidth,0.423,engineHeight-0.032],
       [0.442,fairingWidth*1.12,0.384,engineHeight],[0.523,fairingWidth*1.05,0.32,engineHeight-0.045],
       [0.632,fairingWidth,0.282,0.54],[1.36,0.119,0.292,0.402],[1.695,0.085,0.32,0.42]]);
    use(mount('engine'));
    powerUnit({box,cyl,rod,tube,add:kitAdd,use,mount},c,detail,color);
    use();
    if(!ev) {
      loft(black,[[0.226,0.103,engineHeight-0.162,engineHeight-0.038],
        [0.253,0.112,engineHeight-0.164,engineHeight-0.019],
        [0.323,0.121,engineHeight-0.187,engineHeight-0.008]],'satin');
      loft(color,[[0.24,0.126,engineHeight-0.201,engineHeight-0.008],
         [0.35,0.155,engineHeight-0.198,engineHeight+0.016]]);
      const pipes=c.b.engine===2 || c.b.engine===5 ? 2 : 1;
      const size=c.b.engine===0?0.049:0.069;
      for(let i=0;i<pipes;i++){
        const x=(i-(pipes-1)/2)*0.147;
        cyl(trim,[x,0.437,1.754],size,0.395,[PI/2,0,0],'metal');
        cyl(black,[x,0.437,1.956],size*0.82,0.012,[PI/2,0,0]);
      }
    } else {
      box(0x0e343f,[0,.48,1.37],[.36,.051,.113]);
      box(0x283546,[0,0.367,1.646],[0.317,0.126,0.391]);
      for(let i=-2;i<=2;i++)box(0x76def6,[0.055*i,0.381,1.847],[0.022,0.07,0.009],null,'lamp');
    }
    // Cockpit surround, steering wheel, driver, visor and halo.
    bulb(black,[0,0.61,-0.055],[0.249,0.075,0.427]);
    const rim=[];
    for(let i=0;i<=16;i++){
      const a=i*PI/8;
      rim.push([0.251*Math.cos(a),0.634+0.027*Math.abs(Math.sin(a)),-0.066+0.375*Math.sin(a)]);
    }
    tube(shell,rim,0.028);
    box(black,[0,0.658,-0.219],[0.257,0.096,0.07],[0.175,0,0]);
    if(detail){
      box(0x44b1bf,[0,0.668,-0.176],[0.121,0.048,0.012],[0.18,0,0],'glass');
      for(const d of [-1,1]) {
        bulb(graphite,[d*0.118,0.647,-0.211],[0.039,0.053,0.047]);
        rod(color,[d*0.177,0.61,-0.061],[d*0.121,0.658,-0.212],0.041);
      }
    }
    bulb(ivory,[0,0.723,0.049],[0.132,0.145,0.155],'paint');
    bulb(powerColor,[0,0.76,0.042],[0.134,0.090,0.16],'paint');
    bulb(0x152331,[0,0.75,-0.019],[0.132,0.058,0.126],'glass');
    bulb(color,[0,0.85,0.056],[0.084,0.021,0.096],'paint');
    const halo=[[0.216,0.674,0.254],[0.242,0.819,0.111],[0.209,0.829,-0.185],
                [0.141,0.823,-0.307],[0,0.814,-0.363],[-0.141,0.823,-0.307],
                [-0.209,0.829,-0.185],[-0.242,0.819,0.111],[-0.216,0.674,0.254]];
    tube(shell,halo,0.027);
    rod(shell,[0,0.648,-0.425],[0,0.811,-0.368],0.025);
    if(detail) tube(color,halo.slice(1,-1).map(([x,y,z])=>[x,y+0.023,z]),0.007,'paint');
    // Three front assemblies range from a narrow single plane to a stacked
    // high-incidence cascade. Endplates follow each assembly's true span.
    use(mount('front'));
    const half=[.787,.988,1.072][f],layers=[1,3,4][f];
    for(let i=0;i<layers;i++) {
      const z=-2.35+i*.115, rise=i*(.031+.013*f), chord=i===0?(f?.212:.252):.132;
      const span=[-1,-.945,-.82,-.62,-.36,-.18,0,.18,.36,.62,.82,.945,1];
      const flap=span.map(u=>{
        const x=u*half;
        const h=.071+rise*Math.min(1,.14+Math.abs(u)*2.43)+.021*u*u+(.008+f*.015)*Math.cos(u*PI*2);
        const skew=(.116+f*.008)*u*u;
        const tilt=i===0?.021:(.035+.021*f)*Math.min(1,.52+Math.abs(u)*2.49);
        return [[x,h,z+skew],[x,h+.014,z+skew+.022],[x,h+.02+tilt*.28,z+skew+chord*.61],
           [x,h+tilt+.009,z+skew+chord],[x,h+tilt-.007,z+skew+chord],[x,h-.006,z+skew+.026]];
      });
      const last=i===layers-1;
      surface(last?color:i===0?graphite:black,flap,last?'paint':'satin',true);
      if(i===0||detail)surface(i===0?ivory:trim,flap.map(row=>[row[0],row[1]]),'metal');
      if(f===2 && i===2)surface(ivory,flap.map(row=>[row[3],row[4]]),'paint');
    }
    use(mount('rear'));
    const tail=[.635,.85,.984][r], wing=[1.192,1.506,1.872][r], chord=[.212,.364,.45][r];
    // Narrow low-drag beam, balanced aerofoil or high-load stacked foil.
    box(shell,[0,tail-.061,1.971],[wing,.063,chord],[-.26-.05*r,0,0]);
    box(color,[0,tail+.041,2.064],[wing-.013,.052,.201],[-.41-.098*r,0,0],'paint');
    box(black,[0,tail+.058,2.193],[wing,.167,.044],[-.31,0,0]);
    box(color,[0,tail+.15,2.165],[wing+.008,.017,.05],[-.31,0,0],'paint');
    plane(mount('rear'),wing*.788*logoScale,.149,[0,tail+.067,2.222],[-.31,0,0],rearBrand);
    if(r===2) {
      box(ivory,[0,tail-.197,1.938],[wing-.022,.038,.313],[-.18,0,0]);
      box(graphite,[0,tail-.242,1.812],[wing-.026,.041,.164],[-.24,0,0]);
      box(color,[0,tail-.151,2.084],[wing-.014,.032,.09],[-.26,0,0],'paint');
    }
    if(detail) {
      for(const d of [-1,1]) {
        const theta=.26+.05*r,depth=r?.076:.043;
        plane(mount('rear'),wing*.311*logoScale,r?.119:.077,[d*wing*.289,tail-.061+(.035-depth*Math.sin(theta))/Math.cos(theta),1.971-depth],
          [-PI/2-theta,0,PI],rearBrand);
      }
      box(graphite,[0,tail+.113,2.019],[.059,.051,.31],[-.23,0,0]);
    }
    use();
    for(const side of [-1,1]) {
      const sx=x=>x*side;
      wheels.push(wheel(root,sx(0.842),-1.35,0.304,detail,art,tire,brakes));
      wheels.push(wheel(root,sx(0.813),1.39,0.366,detail,art,tire,brakes));
      // Structural A-arms and steering links occupy their own visible planes.
      for(const [axle,inner] of [[-1.35,0.676],[1.39,0.631]]) {
        const front=axle<0;
        for(const height of [0.228,0.419]) {
          const low=height<0.3;
          for(const advance of [-0.287,0.262]) {
            const endpoint=front?0.103:0.104;
            const joint=front && advance<0 ? (low?0.249:0.372) : height+(low?0.004:0.013);
            rod(graphite,[sx(endpoint),joint,axle+advance],
              [sx(inner+0.038),height,axle],low?0.022:0.019);
          }
        }
        rod(trim,[sx(0.155),0.451,axle+0.153],[sx(inner),0.27,axle],0.015,'metal');
        if (c.b.drive===2 || (front ? c.b.drive===0 : c.b.drive===1)){
          use(mount('drive'));
          rod(black,[sx(0.103),0.343,axle],[sx(inner+0.075),0.343,axle],0.031);
          if(detail){
            const axis=[0,0,PI/2];
            cyl(steel,[sx(.402),.343,axle],.031,.22,axis,'metal',18);
            for(const end of [.315,inner-.045]){
              cyl(shell,[sx(end),.343,axle],.058,.095,axis,'metal',14);
              for(let j=-2;j<=2;j++)
                cyl(j===2?gold:trim,[sx(end+j*.018),.343,axle],.065,.009,axis,'metal',14);
            }
          }
          use();
        }
        cyl(graphite,[sx(inner),0.345,axle],0.152,0.10,[0,0,PI/2],'satin',detail?22:10);
        if(detail)cyl(trim,[sx(.827),.345,axle],.054,.301,[0,0,PI/2],'metal',16);
        if(detail) {
          rod(0x5a6069,[sx(0.295),0.315,axle+0.13],[sx(inner-0.026),0.373,axle],0.012,'metal');
          for(const h of [0.225,0.425])bulb(trim,[sx(inner),h,axle],[0.027,0.023,0.028],'metal');
          box([steel,0xfa342b,0xffb02b][brakes],[sx(inner-0.069),0.331,axle-0.084],[0.029,0.094,0.089],null,'paint');
        }
      }
      use(mount('front'));
      if(f===0) {
        plate(graphite,sx(half),.03,[[-2.244,.062],[-2.162,.156],[-1.973,.183],[-1.963,.065]]);
      } else {
        const top=f===2?.415:.268;
        plate(color,sx(half),.026,[[-2.23,.058],[-2.173,.162],[-1.997,top*.85],
          [-1.786,top],[-1.748,.088],[-1.83,.055]],'paint');
        box(shell,[sx(half-.032),.047,-1.993],[.124,.022,.452]);
        if(detail) {
          plate(ivory,sx(half+.016),.003,[[-2.172,.104],[-2.097,.139],[-1.771,.15],[-1.794,.13]],'paint');
          const count=f===1?2:0;
          for(let i=0;i<count;i++)plate(shell,sx(.55+i*.116),.012,
            [[-2.162,.094],[-2.04,.154],[-1.871,top*.69],[-1.926,.073]]);
        }
        if(f===2) {
          plate(black,sx(half+.018),.011,[[-2.13,.175],[-1.857,.288],[-1.793,.271],[-1.809,.212]]);
          plate(ivory,sx(half+.019),.012,[[-2.056,.294],[-1.886,.359],[-1.794,.381],[-1.838,.342]],'paint');
          plate(shell,sx(half-.142),.02,[[-2.18,.116],[-1.848,.395],[-1.794,.349],[-1.836,.115]]);
        }
      }
      if(detail) {
        const h=[.116,.181,.226][f];
        plane(mount('front'),(f?.246:.171)*logoScale,f?.055:.041,[sx(half+(f===2?.03:.017)),h,f?-1.948:-2.083],
          [f===2?-.235:-.124,side*PI/2,0],f===1?name:rearBrand);
      }
      plate(shell,sx(.078),.028,[[-2.24,.083],[-2.24,.161],[-2.035,.222],[-2.063,.086]]);
      use(mount('rear'));
      const edge=wing/2+.008;
      plate(shell,sx(edge),.03,[[r===0?1.847:1.769,tail+.043],[2.092,tail+.188],[2.26,tail+.173],
         [2.26,tail-.157],[2.073,tail-(r===2?.337:.211)],[1.831,tail-(r===2?.29:.194)]]);
      plate(color,sx(edge+.019),.012,[[r===0?1.847:1.776,tail+.043],[2.094,tail+.189],[2.265,tail+.173],
         [2.265,tail+.103],[2.10,tail+.119]],'paint');
      if(r===2)plate(color,sx(edge+.02),.012,[[1.832,tail-.243],[2.237,tail-.145],
         [2.105,tail-.282],[1.871,tail-.282]],'paint');
      plane(mount('rear'),.3,.195,[sx(edge+.031),tail-.022,2.035],[0,side*PI/2,0],no);
      plate(graphite,sx(.143),.041,[[1.547,.356],[1.885,tail+.011],[2.053,tail+.044],
          [1.931,tail-.146],[1.786,.309]]);
      use();
      // Floating side radiators: intake throat, upper body, black undercut,
      // angled lower graphics, mirror arms and visible cooling louvers.
      const w=[.147,.23,.303][radiator];
      loft(shell,[[-0.6,0.167,0.148,0.423,sx(0.435)],[-0.51,0.206,0.114,0.442,sx(0.503)],
           [-0.24,0.264,0.083,0.39,sx(0.469)],[0.411,0.238,0.09,0.36,sx(0.449)],
           [0.69,0.175,0.123,0.29,sx(0.41)],[1.016,0.127,0.117,0.3,sx(0.325)],
           [1.284,0.104,0.187,0.317,sx(0.204)]],'satin');
      loft(color,[[-0.679,w,0.321,0.542,sx(0.489)],[-0.588,0.245,0.278,0.566,sx(0.50)],
           [-0.429,0.267,0.233,0.576,sx(0.502)],[0.34,0.267,0.193,0.56,sx(0.502)],
           [0.62,0.215,0.167,0.506,sx(0.445)],[0.885,0.192,0.174,0.456,sx(0.341)],
           [1.24,0.132,0.218,0.404,sx(0.254)]]);
      loft(black,[[-0.693,w-0.026,0.345,0.509,sx(0.489)],[-0.67,w-0.025,0.344,0.51,sx(0.489)]],'satin');
      if(detail&&c.b.fan) {
        for(const x of [0.489-w*0.42,0.489+w*0.42]) {
          cyl(0x252c35,[sx(x),0.423,-0.701],0.073,0.014,[PI/2,0,0]);
          for(let i=0;i<5;i++) {
            const a=i*PI*2/5;
            rod(0x4b5361,[sx(x),0.423,-0.709],
              [sx(x+Math.cos(a)*0.057),0.423+Math.sin(a)*0.057,-0.709],0.008);
          }
          cyl(black,[sx(x),0.423,-0.711],0.017,0.018,[PI/2,0,0]);
        }
      }
      for(let i=-2-radiator;i<=2+radiator;i++){
        rod(0x353c46,[sx(0.489+i*0.045),0.36,-0.719],[sx(0.489+i*0.045),0.499,-0.719],0.004);
      }
      const pitch=.068, vents=[3,6,10][radiator], width=[.172,.259,.338][radiator];
      for(let i=0;i<vents;i++) {
        const z=.029+pitch*(i-(vents-1)/2);
        box(black,[sx(.469),.577-z*.022,z],[width,.018,.044],[.021,-.21*side,0]);
        if(detail)box(trim,[sx(.469),.588-z*.022,z+.016],[width-.013,.007,.014],[.14,-.21*side,0],'metal');
      }
      if(c.b.plate && electric) {
        const rail=[[sx(0.242),0.565,0.394],[sx(0.268),0.546,0.536],[sx(0.289),0.499,0.687],
                    [sx(0.287),0.475,0.818],[sx(0.234),0.427,0.984]];
        tube(0x1eb5de,rail,0.013,'metal');
        cyl(steel,[sx(0.289),0.494,0.717],0.018,0.032,[PI/2+0.144,0,0],'metal');
      }
      surface(stripe,[
        [0.669,0.322,-0.642],[0.778,0.281,-0.412],[0.779,0.235,0.326],
        [0.678,0.184,0.61],[0.537,0.184,0.891],[0.421,0.197,1.096]
      ].map(([x,y,z])=>[[sx(x),y+0.016,z],[sx(x),y-0.026,z]]),'paint');
      const skirt=mount(side<0?'leftRail':'rightRail');
      use(skirt);
      box(body,[sx(.772),.149,.079],[.089,.111,1.135],null,'metal');
      plate(body,sx(.77),.089,[[-.652,.108],[-.507,.205],[-.483,.205],[-.483,.108]],'metal');
      plate(body,sx(.77),.089,[[.631,.109],[.631,.205],[.684,.205],[.838,.109]],'metal');
      if(detail) {
        plane(skirt,1.136,.107,[sx(.821),.148,.079],[0,side*PI/2,0],skin);
        for(let i=0;i<4;i++){
          const z=-.471+i*.281;
          rod(body,[sx(.792),.109,z],[sx(.793),.207,z+.117],.012,'metal');
        }
        use();
        plane(root,0.202,0.042,[sx(0.268),0.531,-0.81],[0,side*PI/2,0],tinyWord);
        for(let i=0;i<2;i++)plate(graphite,sx(0.774-i*0.045),0.015,
          [[-0.881,0.106],[-0.693,0.408-i*0.05],[-0.631,0.424-i*0.03],[-0.545,0.121]]);
        tube(black,[[sx(0.267),0.584,-0.498],[sx(0.421),0.643,-0.46],[sx(0.477),0.657,-0.444]],0.012);
        bulb(color,[sx(0.496),0.673,-0.461],[0.084,0.035,0.049],'paint');
        bulb(trim,[sx(0.496),0.68,-0.43],[0.071,0.026,0.021],'glass');
        box(color,[sx(0.824),0.103,0.089],[0.013,0.013,1.45],null,'paint');
        for(let i=0;i<3;i++) plate(graphite,sx(0.749-i*0.066),0.018,
          [[0.33,0.103],[0.876,0.165],[0.915,0.104]]);
      }
      use();
      if(sideMark)plane(root,0.754,0.167,[sx(0.775),0.392,-0.052],[0,side*PI/2,0],sideMark);
    }
    // Wet and low-light race setups use wing-mounted marker lights.
    // Their optical centres also locate the batched pools in the chase view.
    let lamps=null;
    if(!detail&&(c.b.track===1||c.b.track===2)){
      const width=wing*.391,nose=half*.82,rise=[.136,.176,.231][f];
      lamps={tail,width,nose,rise};
      for(const d of [-1,1]){
        box(shell,[d*nose,rise,-2.156],[.197,.074,.094]);
        box(0xe5f8ff,[d*nose,rise,-2.208],[.171,.036,.013],null,'lamp');
        box(black,[d*width,tail-.039,2.208],[.221,.054,.041],[-.31,0,0]);
        box(0xff2c1f,[d*width,tail-.039,2.233],[.195,.027,.012],[-.31,0,0],'lamp');
        box(0xffac92,[d*width,tail-.04,2.241],[.147,.009,.005],[-.31,0,0],'lamp');
      }
    }
    // Rain / brake lamp. Retain its material as a runtime control.
    const light=new T.Mesh(new T.BoxGeometry(0.081,0.169,0.035),new T.MeshBasicMaterial({color:0x8a110b}));
    light.position.set(0,0.289,1.963); root.add(light);
    for(let i=-2;i<=2;i++) {
      box(black,[0,0.289+i*0.03,1.982],[0.086,0.005,0.006]);
    }
    const bloom=texture(64,64,ctx=>{
      const glow=ctx.createRadialGradient(32,32,0,32,32,32);
      glow.addColorStop(0,'rgba(255,84,49,0.95)');glow.addColorStop(0.4,'rgba(255,20,8,0.38)');
      glow.addColorStop(1,'rgba(255,20,8,0)');ctx.fillStyle=glow;ctx.fillRect(0,0,64,64);
    });
    const flare=plane(root,0.32,0.42,[0,0.289,1.992],[0,0,0],bloom,{blending:T.AdditiveBlending});
    flare.visible=false;
    finish();
    root.userData.motion={wheels,light,flare,detail,config:c,slots,mount,changedKey,lamps,groundShadow};
    return root;
  }
  // A movable spreader bar with two steel slings follows the engine until
  // its mounts seat. The hoist retracts independently after the drop.
  function hoist(root) {
    const lift=group(root), {box,cyl,rod,finish}=kit(lift,true);
    lift.name='Engine hoist';
    const orange=0xffb42c;
    box(black,[0,1.43,1.014],[.672,.085,.125]);
    for(const d of [-1,1]){
      box(orange,[d*.202,1.43,1.014],[.313,.065,.145]);
      box(trim,[d*.315,1.411,1.014],[.055,.151,.169],null,'metal');
      for(let i=0;i<4;i++)
        box(shell,[d*(.081+i*.055),1.43,1.014],[.023,.073,.147],[0,0,-.45]);
      for(const end of [-1,1]){
        rod(steel,[d*.305,1.394,1.014],[d*.225,.729,1.014+end*.221],.01,'metal');
        rod(orange,[d*.225,.749,1.014+end*.221],[d*.211,.69,1.014+end*.236],.025);
      }
      rod(black,[d*.055,1.515,1.014],[d*.055,6.7,1.014],.015);
    }
    cyl(orange,[0,1.51,1.014],.107,.141,[PI/2,0,0],null,10);
    cyl(trim,[0,1.51,1.014],.07,.154,[PI/2,0,0],'metal',12);
    finish();
    return lift;
  }
  // Service moves are authored in chassis metres. The old assembly leaves
  // before the replacement arrives. A fast second choice can settle any
  // current move immediately and reuse the installed car as its starting pose.
  function fit(obj,key,t,outgoing,side) {
    const m=obj.userData.motion,parts=m.slots;
    const wing=key==='front'||key==='rear',engine=key==='engine';
    const seat=engine?1.12:wing?.94:.93;
    const smooth=n=>{const q=Math.max(0,Math.min(1,n));return q*q*(3-2*q);};
    const removal=smooth((t-.08)/.37);
    const u=Math.max(0,Math.min(1,(t-.5)/(seat-.5)));
    const contact=t-seat;
    const settle=contact>0&&contact<.17?.045*Math.sin(contact*37)*Math.exp(-contact*12):0;
    const offset=outgoing?removal:1-u*u*(1.8-.8*u)+settle;
    const exit=(outgoing?-1:1)*offset*offset;
    const visible=outgoing?t<.45:t>=.5;
    const set=(part,x,y,z)=>{
      if(!part)return;
      part.visible=visible;
      part.position.set(x,y,z);
    };
    const item=parts[key];
    m.moving=item;
    if(engine){
      if(!m.hoist)m.hoist=hoist(obj);
      const dx=.53*exit,dy=1.18*offset;
      set(item,dx,dy,0);
      m.hoist.position.set(dx,dy+Math.max(0,contact)**2*29,0);
      m.hoist.visible=visible&&contact<.37;
    }else if(wing){
      set(item,.48*exit,(key==='front'?.51:.59)*offset,(key==='front'?-.78:.82)*offset);
    }else if(key==='body'){
      set(item,0,.96*offset,.29*exit);
      set(parts.leftRail,-.67*offset,.47*offset,.72*exit);
      set(parts.rightRail,.67*offset,.47*offset,.72*exit);
    }else if(key==='drive'||key==='diff'){
      // Lift the driven axles into the open. The gearbox clears the body
      // via the near side and the half-shafts follow it on a drive swap.
      set(parts.diff,side*.42*offset,1.22*offset,.29*exit);
      if(key==='drive')set(item,side*.42*offset,1.22*offset,.29*exit);
    }else if(key==='tires'||key==='brakes'){
      // A brake service parks the wheels alongside the chassis for access.
      const park=smooth(t/.21)*(1-smooth((t-1.04)/.29));
      for(const {hub,rim,rotor,front} of m.wheels){
        const d=Math.sign(hub.position.x),toward=front?1:-1;
        if(key==='brakes'){
          rim.position.set(d*.49*park,.045*park,toward*.928*park);
          rim.rotation.x=toward*park*2.53;
          set(rotor,d*.57*offset,.37*offset,-.41*toward*offset);
          rotor.rotation.x=exit*1.49;
        }else{
          set(rim,d*.83*offset,.54*offset,.76*exit);
          rim.rotation.x=2.61*exit;
        }
      }
    }else{
      // Out of the tray, then sideways, so the user can see the socket,
      // even when looking nearly straight down at the cooling system.
      set(item,0,.54*offset,.62*exit);
      if(m.labels){
        const fade=1-smooth(t/.17)+smooth((t-1.48)/.42);
        for(const label of m.labels)label.material.opacity*=fade;
        m.flow.visible=t<.09||t>1.03;
      }
    }
  }
  function update(obj,dt=0,speed=0,steer=0,brake=0) {
    const motion=obj.userData.motion;
    if(!motion) return;
    motion.groundShadow?.();
    for(const {hub,rim,front} of motion.wheels) {
      if(front)hub.rotation.y=-steer*0.29;
      rim.rotation.x=(rim.rotation.x-dt*speed/0.345)%(PI*2);
    }
    motion.light.material.color.setHex(brake>0.05?0xff8157:motion.lamps?0xff2a15:0x8a110b);
    motion.flare.visible=brake>0.05;
  }
  function floorMap() {
    return texture(2048,2048,(ctx,w,h)=>{
      const m=w/12,mid=w/2;
      const rad=ctx.createRadialGradient(mid,mid,0,mid,mid,m*5.9);
      rad.addColorStop(0,'#5e6269');rad.addColorStop(0.53,'#363941');rad.addColorStop(1,'#171a1f');
      ctx.fillStyle=rad;ctx.fillRect(0,0,w,h);
      // Wide, soft pools from the workshop lights.
      function glow(x,z,dx,dz,tint) {
        ctx.save();ctx.translate(mid+x*m,mid+z*m); ctx.scale(dx*m,dz*m);
        const g=ctx.createRadialGradient(0,0,0,0,0,1);
        g.addColorStop(0,tint);g.addColorStop(1,'rgba(157,170,203,0)');
        ctx.fillStyle=g;ctx.fillRect(-1,-1,2,2);ctx.restore();
      }
      for(const s of [-1,1]) {
        glow(1.8*s,0,0.75,3.27,'rgba(220,233,255,0.19)');
        glow(3.19*s,0,.062,3.21,'rgba(217,239,255,.52)');
        for(const d of [-1,1]){
          glow(2.9*s,2.57*d,.88,.086,'rgba(213,232,255,.38)');
          glow(2.21*s,3.3*d,.078,1.29,'rgba(205,230,255,.38)');
          glow(2.933*s,3.49*d,.765,.735,'rgba(4,5,9,.88)');
          glow(2.807*s,3.167*d,.596,.388,'rgba(11,14,18,.85)');
          glow(2.994*s,2.216*d,.621,.125,'rgba(246,52,23,.14)');
        }
        glow(0,3.28*s,3.9,0.64,'rgba(233,246,255,0.18)');
        glow(0,4.05*s,3.8,0.5,'rgba(0,0,7,0.8)');
        glow(3.47*s,0,0.4,5.1,'rgba(0,0,4,0.95)');
        glow(2.85*s,-2.2,0.75,0.9,'rgba(220,239,255,0.35)');
        glow(2.87*s,1.76,0.53,1.26,'rgba(220,239,255,0.28)');
        glow(1.94*s,-1.39,0.62,0.43,'rgba(240,249,255,0.12)');
        glow(1.94*s,1.41,0.63,0.43,'rgba(240,249,255,0.12)');
      }
      ctx.save();ctx.translate(mid,mid); ctx.scale(m,m);
      for(let i=-3;i<=3;i++) {
        const o=(i+0.5)*1.84;
        ctx.fillStyle='rgba(14,17,20,0.7)';ctx.fillRect(o,-6,0.011,12);ctx.fillRect(-6,o,12,0.011);
        ctx.fillStyle='rgba(184,193,208,0.24)';ctx.fillRect(o+0.011,-6,0.006,12);ctx.fillRect(-6,o+0.011,12,0.006);
      }
      for(const s of [-1,1]){
        ctx.save(); ctx.scale(s,s);
        ctx.fillStyle='rgba(195,200,204,0.63)';
        ctx.fillRect(1.30,-2.49,0.027,4.98);ctx.fillRect(-1.30,2.48,2.627,0.027);
        ctx.fillStyle='#e94238';
        ctx.fillRect(1.293,-2.548,0.113,0.627);ctx.fillRect(1.293,1.919,0.113,0.629);
        ctx.fillRect(0.736,2.477,0.643,0.071);ctx.fillRect(-1.406,2.477,0.669,0.071);
        ctx.fillStyle='rgba(210,219,231,0.57)';
        for(let i=0;i<=16;i++)ctx.fillRect(1.38,-1.72+0.215*i,i%4?0.057:0.105,0.011);
        ctx.fillStyle='rgba(110,114,121,0.4)';ctx.fillRect(2.5,-4,0.028,8);
        // Recessed grates along the walls and short service-lane dashes.
        ctx.fillStyle='#141820';ctx.fillRect(3.11,-2.54,.138,5.08);
        ctx.fillStyle='#3a414c';
        for(let i=0;i<103;i++)ctx.fillRect(3.119,-2.529+i*.0492,.12,.019);
        ctx.fillStyle='rgba(228,235,250,.3)';
        for(let i=0;i<11;i++)ctx.fillRect(-1.21+i*.222,3.286,.117,.028);
        ctx.restore();
      }
      ctx.restore();
      // Concrete grain, including low-frequency mottling, stays fixed in world space.
      let seed=4759;
      const rand=()=>((seed=Math.imul(1664525,seed)+1013904223>>>0)/4294967296);
      const grain=canvas(256,256,(c,w,h)=>{
        const img=c.createImageData(w,h),data=img.data;
        for(let p=0;p<data.length;p+=4){
          const tone=rand()*255;
          data[p]=data[p+1]=data[p+2]=tone; data[p+3]=255;
        }
        c.putImageData(img,0,0);
      });
      ctx.globalCompositeOperation='soft-light';
      for(const scale of [2048,511,205]) {
        ctx.globalAlpha=scale>1000?0.052:0.082;
        for(let x=0;x<w;x+=scale)for(let y=0;y<h;y+=scale)ctx.drawImage(grain,x,y,scale,scale);
      }
    });
  }
  function wallArt(door,id) {
    return texture(2048,1024,(ctx,w,h)=>{
      const fill=(x,y,ww,hh,col)=>{ctx.fillStyle=col;ctx.fillRect(x,y,ww,hh);};
      const gradient=ctx.createLinearGradient(0,0,0,h);
      gradient.addColorStop(0,'#0b0d12');gradient.addColorStop(0.5,'#363b45');
      gradient.addColorStop(0.86,'#20232b');gradient.addColorStop(1,'#101217');
      fill(0,0,w,h,gradient);
      for(let i=0;i<8;i++){
        fill(i*256,0,4,h,'#14171c');fill(i*256+4,0,3,h,'#414650');
        fill(i*256+24,902,6,6,'#525661');fill(i*256+233,902,6,6,'#525661');
      }
      fill(0,727,w,18,'#d1352d');fill(0,754,w,1,'#a4524e');
      fill(0,958,w,66,'#101217');
      if(door) {
        fill(388,84,1293,940,'#0f1216');fill(413,119,1245,884,'#282b30');
        for(let i=0;i<33;i++) {
          const y=120+i*26;
          fill(415,y,1241,8,'#31363d'); fill(415,y+17,1241,7,'#1e2126');
          fill(415,y+24,1241,3,'#15171a');
        }
        ctx.globalAlpha=0.40;
        mark(ctx,563,630,228,156,'#e3443b');
        word(ctx,'REDLINE',167,1136,723,602,'#c6ccd1');
        ctx.globalAlpha=1;
        fill(410,978,1252,32,'#0b0d10');
        fill(1741,520,185,159,'#171a20');
        mark(ctx,1763,544,141,104,'#b73630');
        stripes(ctx,1774,819,39,39,'#b63932');
      } else {
        fill(510,0,1026,h,'#1c1f24');
        ctx.save();ctx.transform(1,0,-0.44,1,325,0);
        fill(556,0,47,h,'#e44538');fill(619,0,27,h,'#87332f');
        fill(665,0,14,h,'#492422');ctx.restore();
        word(ctx,id,367,1001,785,432,'#747881');
        word(ctx,'P I T    /    B A Y',39,1024,596,352,'#aaaeb4','bold');
        fill(440,959,1115,72,'#0f1116');
        stripes(ctx,1784,602,26,42,'#797d84');
      }
      for (const x of [390,1660]) {
        const grad=ctx.createRadialGradient(x,531,2,x,531,485);
        grad.addColorStop(0,'rgba(200,220,255,0.145)');grad.addColorStop(1,'rgba(190,218,239,0)');
        fill(0,0,w,h,grad);
      }
    });
  }
  // Workshop props share a static screen texture and the same batched
  // geometry as the architecture. No separate render pass or live UI.
  function analyzer() {
    return texture(512,280,(ctx,w,h)=>{
      ctx.fillStyle='#101a26';ctx.fillRect(0,0,w,h);
      mark(ctx,21,14,61,41,'#ff5748');
      word(ctx,'RACE CONTROL',27,211,37,218,'#cad4e1','bold');
      for(let i=0;i<4;i++){
        ctx.fillStyle=i?'#355168':'#26d8a6';ctx.fillRect(401+i*22,27,14,14);
      }
      ctx.strokeStyle='#344555';ctx.lineWidth=2;
      for(let i=0;i<8;i++){
        ctx.beginPath();ctx.moveTo(22,73+i*25);ctx.lineTo(490,73+i*25);ctx.stroke();
        ctx.beginPath();ctx.moveTo(24+i*66,72);ctx.lineTo(24+i*66,249);ctx.stroke();
      }
      for(let k=0;k<3;k++){
        ctx.beginPath();
        for(let i=0;i<467;i++){
          const value=Math.min(1,Math.max(0,.44+.51*Math.sin(i*.046+k*1.61)+.13*Math.cos(i*.113)));
          ctx.lineTo(i+23,123+56*k-43*value);
        }
        ctx.strokeStyle=['#59eaff','#fa6850','#f4cb77'][k];ctx.lineWidth=5;ctx.stroke();
      }
    });
  }
  function workshopTools(wall,k,half,alongX,screen) {
    const {box,cyl,tube,add}=k;
    const x=half*.79;
    const axis=[PI/2,0,0];
    if(!alongX){
      // The technician's monitor sits on the end wall tool chest.
      const mx=-half*.795;
      box(graphite,[mx,1.086,.28],[.056,.335,.081]);
      box(shell,[mx,1.312,.313],[.858,.491,.064]);
      box(trim,[mx,.955,.277],[.45,.024,.198],null,'metal');
      plane(wall,.816,.445,[mx,1.318,.347],[0,0,0],screen);
      box(0x33f9b4,[mx+.374,1.084,.349],[.036,.009,.004],null,'lamp');
      // Coiled air line, wall-mounted reel, hose and brass connector.
      cyl(black,[mx,1.876,.096],.209,.141,axis);
      cyl(0xb3332d,[mx,1.876,.18],.222,.051,axis,'metal');
      cyl(shell,[mx,1.876,.219],.125,.038,axis);
      cyl(steel,[mx,1.876,.239],.037,.028,axis,'metal',8);
      tube(black,[[mx+.19,1.89,.145],[mx+.371,1.768,.181],[mx+.401,1.324,.175],
        [mx+.372,1.065,.205],[mx+.334,1.012,.375],[mx+.253,.978,.431]],.016);
      cyl(0xd7a363,[mx+.219,.978,.431],.023,.091,[0,0,PI/2],'metal',8);
    }else{
      // Rolling trolley of slicks. Rounded tread shoulders and coloured
      // identification bands are visible from either side of the car.
      for(const d of [-1,1]){
        cyl(black,[x+d*.343,.074,.615],.067,.049,axis);
        box(trim,[x+d*.394,.73,.171],[.035,1.31,.035],null,'metal');
        box(0xec4233,[x+d*.398,.253,.489],[.029,.22,.527]);
      }
      box(shell,[x,.161,.424],[.882,.089,.722]);
      box(trim,[x,1.381,.171],[.821,.033,.035],null,'metal');
      for(let i=0;i<3;i++){
        const y=.349+i*.298;
        cyl(black,[x,y,.434],.341,.243,null,'tire',36);
        for(const d of [-1,1]){
          add(new T.TorusGeometry(.312,.028,7,32),0x10151b,'tire',[x,y+d*.119,.434],axis);
          cyl(graphite,[x,y+d*.14,.434],.302,.014,null,'tire');
        }
        cyl(shell,[x,y+.147,.434],.23,.011);
        cyl(black,[x,y+.154,.434],.196,.006);
        box(i===2?0xe7bd46:0x9ba8b5,[x,y,.778],[.105,.071,.009]);
        box(trim,[x+.011,y,.788],[.048,.017,.005]);
      }
    }
  }
  function garage(scene) {
    scene.background=new T.Color(0x12151b);
    scene.add(new T.HemisphereLight(0xfffdf8,0x9296a1,1.44));
    const spot=(x,y,z,tint,energy)=>{
      const lamp=new T.DirectionalLight(tint,energy); lamp.position.set(x,y,z); scene.add(lamp);
    };
    spot(-3.5,7.4,-4.3,0xfff8eb,1.69);
    spot(5.6,3.7,0.9,0xe1efff,1.53);
    spot(-2.3,2.4,6.6,0xf3f6ff,1.16);
    const floor=plane(scene,12,12,[0,0,0],[-PI/2,0,0],floorMap(),
      {transparent:false,depthWrite:true,polygonOffset:false});
    floor.name='Workshop';
    const signs=[wallArt(true,'07'),wallArt(false,'07')];
    const panels=[],screen=analyzer();
    const halo=texture(128,128,(ctx,w,h)=>{
      const g=ctx.createRadialGradient(64,64,0,64,64,64);
      g.addColorStop(0,'rgba(184,220,255,.30)');g.addColorStop(.3,'rgba(153,193,255,.14)');
      g.addColorStop(1,'rgba(123,164,255,0)');
      ctx.fillStyle=g;ctx.fillRect(0,0,w,h);
    });
    for(let i=0;i<4;i++) {
      const wall=group(scene), alongX=i%2===0;
      const sign=i<2?1:-1;
      const depth=alongX?3.51:4.12,half=alongX?4.12:3.51;
      wall.position.set(alongX?depth*sign:0,0,alongX?0:depth*sign);
      wall.rotation.y=alongX?-sign*PI/2:sign===1?PI:0;
      panels.push(wall);
      plane(wall,half*2,3.66,[0,1.83,0],[0,0,0],signs[i%2],
        {transparent:false,depthWrite:true,polygonOffset:false});
      const tools=kit(wall,true);
      const {box,cyl,finish}=tools;
      for(const side of [-1,1]) {
        const x=side*half*0.623;
        box(shell,[x,1.76,0.073],[0.167,3.52,0.14]);
        box(0x44474d,[x,1.79,0.148],[0.127,3.47,0.015]);
        box(0xf7faff,[x,1.63,0.161],[0.039,2.68,0.006],null,'lamp');
        plane(wall,.546,3.73,[x,1.483,.191],[0,0,0],halo,{blending:T.AdditiveBlending});
        box(black,[x,0.187,0.087],[0.226,0.374,0.205]);
        box(0xd23931,[x,0.326,0.196],[0.196,0.034,0.018],null,'lamp');
        for(let n=0;n<3;n++)
          box(trim,[x,.093+.063*n,.19],[.129,.017,.031],null,'metal');
        box(trim,[side*(half-0.145),1.91,0.085],[0.163,3.8,0.12]);
        box(black,[side*(half-0.145),1.91,0.148],[0.037,3.8,0.019]);
      }
      // Light canopy and the frame of the roll-up shutter.
      for(const y of [1.74,2.87]){
        box(shell,[0,y,.051],[half*1.145,.109,.108]);
        box(trim,[0,y-.046,.108],[half*1.134,.024,.017],null,'metal');
        box(0xe1eeff,[0,y-.053,.124],[half*1.08,.029,.021],null,'lamp');
        plane(wall,half*1.6,.556,[0,y-.05,.168],[0,0,0],halo,{blending:T.AdditiveBlending});
      }
      box(black,[0,3.15,0.114],[half*1.32,0.203,0.27]);
      box(0xf3f9ff,[0,3.115,0.254],[half*1.14,0.075,0.015],null,'lamp');
      box(0x9b9ea3,[0,0.047,0.044],[half*1.21,0.034,0.034]);
      if(alongX){
        box(0xddeafb,[0,0.127,0.035],[4.83,0.026,0.013],null,'lamp');
        plane(wall,5.8,.344,[0,.129,.063],[0,0,0],halo,{blending:T.AdditiveBlending});
        for(const d of [-1,1]){
          box(graphite,[d*2.37,.639,.024],[.048,.949,.021],null,'metal');
          for(let n=0;n<3;n++)box(0xf54636,[d*(2.18-.108*n),.235,.018],[.063,.072,.011],[0,0,-.4],'lamp');
        }
      }
      const drawer=(x,width,height)=>{
        box(black,[x,height/2,0.285],[width,height,0.515]);
        box(trim,[x,height+0.011,0.283],[width+0.04,0.046,0.557]);
        box(0xc92e28,[x,height-0.051,0.551],[width-0.035,0.028,0.012],null,'lamp');
        for(let i=0;i<5;i++) {
          const y=height-0.138-i*0.127;
          box(graphite,[x,y,0.548],[width-0.048,0.111,0.014]);
          box(trim,[x,y+0.032,0.564],[width-0.103,0.012,0.018]);
        }
        for(const u of [-1,1]){
          cyl(black,[x+u*(width/2-0.102),0.074,0.404],0.073,0.052,[PI/2,0,0]);
        }
      };
      drawer(-half*0.795,0.96,0.91);
      workshopTools(wall,tools,half,alongX,screen);
      if(!alongX) {
        drawer(half*0.79,0.799,0.943);
        box(graphite,[half*0.79,1.146,0.286],[0.046,0.382,0.05]);
        box(shell,[half*0.79,1.34,0.326],[0.75,0.443,0.048]);
        box(0x293d4b,[half*0.79,1.34,0.352],[0.687,0.384,0.007],null,'lamp');
        for(let j=0;j<6;j++) {
          const count=0.27+0.16*Math.sin(j*1.205);
          box(j===3?0xf14235:0x729191,[half*0.79-0.28+count/2,1.468-j*0.048,0.359],
            [count,0.011,0.005],null,'lamp');
        }
      }
      finish();
    }
    // Hide the wall behind an orbiting camera, even when it leaves the bay.
    const previous=scene.onBeforeRender;
    scene.onBeforeRender=function(renderer,world,camera,...args) {
      if(previous)previous.call(this,renderer,world,camera,...args);
      const p=camera.position;
      panels[0].visible=p.x<2.86; panels[1].visible=p.z<3.45;
      panels[2].visible=p.x>-2.86; panels[3].visible=p.z>-3.45;
    };
    return ()=>{};
  }
  return {make,update,garage,inspect,fit};
})();

'use strict';
/* Yerel dış model seçimi. Her gövdeyi tek renkli-köşe ağına toplar. */
const Fleet = (() => {
  const types = {"0":["Jet","F-16","F-35","KAAN","Su-57","B-2","Delta 6"],"1":["Araba","Apex GT","Toros Raid"],"2":["Tank","Altay","Leopard 2","T-90","Tiger","Kale 90","Bozkır"],"3":["Uçaksavar","Kalkan","Gözcü"],"4":["Hücumbot","İkiz Akıntı","Zırhlı Devriye"],"5":["Denizaltı","Vatoz","Derin İz"],"6":["Dev Robot","Atlas","Burç"],"7":["Ejder","Ayaz","Kor"],"8":["UFO","Halka","Kuzgun"],"9":["Helikopter","ATAK","Apache","Black Hawk","Sahil 04"],"10":["Okçu Meka","Anka","Avcı"]};
  const key='alcak.filo.v1', cache=new Map(), active=new Map();
  let picks={};
  try{picks=JSON.parse(localStorage.getItem(key))||{};}catch(_){}
  const pick=i=>types[i]&&Number.isInteger(picks[i])&&picks[i]>0&&picks[i]<types[i].length?picks[i]:0;
  const steel=0x414d54,black=0x192329,glass=0x233d4a,red=0xcc352c,white=0xd8e1df;
  function build(i,k){
    const vertices=[],colors=[],v=new THREE.Vector3(),color=new THREE.Color(),e=new THREE.Euler();
    function push(x,y,z,c){vertices.push(x,y,z);color.setHex(c);colors.push(color.r,color.g,color.b);}
    function add(g,c,x,y,z,rx=0,ry=0,rz=0){
      const p=g.attributes.position;e.set(rx,ry,rz);
      for(let t=0;t<(g.index?g.index.count:p.count);t++){
        v.fromBufferAttribute(p,g.index?g.index.getX(t):t).applyEuler(e);
        push(x+v.x,y+v.y,z+v.z,c);
      }
      g.dispose();
    }
    const box=(c,x,y,z,w,h,d,rx,ry,rz)=>add(new THREE.BoxGeometry(w,h,d),c,x,y,z,rx,ry,rz);
    const tube=(c,x,y,z,r,l,axial=true,r2=r)=>add(new THREE.CylinderGeometry(r,r2,l,16),c,x,y,z,axial?Math.PI/2:0);
    function plate(c,pts,h){
      const q=(a,t)=>push(a[0],a[1]+t,a[2],c);
      for(let j=1;j<pts.length-1;j++)for(const t of [-h,h]){q(pts[0],t);q(pts[j],t);q(pts[j+1],t);}
      for(let j=0;j<pts.length;j++){
        const a=pts[j],b=pts[(j+1)%pts.length];
        q(a,h);q(a,-h);q(b,h);q(a,-h);q(b,h);q(b,-h);
      }
    }
    function loft(c,sections,n=12){
      const point=([z,w,h,y],a)=>[w*Math.cos(a),y+h*Math.sin(a),z];
      for(let j=1;j<sections.length;j++)for(let r=0;r<n;r++){
        const a=r*2*Math.PI/n,b=(r+1)*2*Math.PI/n;
        const l=sections[j-1],m=sections[j];
        for(const p of [point(l,a),point(l,b),point(m,a),point(l,b),point(m,b),point(m,a)])push(...p,c);
      }
    }
    if(i===0&&k===5){
      loft(0x333d48,[[-8,.02,.03,0],[-5.3,1.3,.52,.05],[-2,2.4,.86,0],[2,2.6,.61,0],[6.5,.06,.09,0]]);
      for(const s of [-1,1]){
        const panel=(c,pts,h)=>plate(c,pts.map(([x,z,y=0])=>[s*x,y,z]),h);
        for(const [x,z,a,b] of [[0,6.5,3.5,3.3],[3.5,3.3,6.8,6],[6.8,6,10,3.6],[10,3.6,16.5,7.2]]){
          panel(0x35414c,[[x,-8+x*.82],[a,-8+a*.82],[a,b],[x,z]],.17);
          panel(0x56636f,[[x,-8+x*.82],[a,-8+a*.82],[a,-7.7+a*.82],[x,-7.7+x*.82]],.18);
          panel(0x232d37,[[x,z-.29],[a,b-.29],[a,b],[x,z]],.18);
        }
        box(0x49545d,s*2.6,.31,.35,2.18,.49,5.2,0,s*-.06);
        box(black,s*2.44,.38,-2.3,1.84,.31,.18);
        box(black,s*2.69,.29,3.1,1.6,.17,.73);
        for(let j=0;j<8;j++)box(0x252c34,s*2.62,.57,1.45+j*.123,1.58,.045,.05);
        panel(0x46515c,[[4,-3.62],[11.3,2.24],[9,2.35],[4,.1]],.182);
        panel(0x25313a,[[4,.1],[9,2.35],[9,2.44],[4,.2]],.19);
        panel(0x77848a,[[13.1,3.11],[13.5,3.4],[13.52,5.24],[13.1,4.98]],.185);
      }
    }else if(i===0){
      const slim=k===1,twin=k===3||k===4,C=[0,0x8999a8,0x535f6c,0x78838c,0x738da3][k],edge=[0,0xb8c4ca,0x78838e,0xa5b1bc,0xb4c4cb][k];
      const W=slim?1:twin?1.75:1.46,span=slim?5.5:k===4?7.65:twin?7:6;
      loft(steel,[[-(twin?10:8.9),.015,.015,0],[-7.3,.36,.31,0],[-6,.55,.47,0]],16);
      loft(C,[[-6,.55,.47,0],[-4.5,.72,.62,.01],[-2.5,.88,.7,.06],[-1,W,.81,.04],[2,W,.75,.06],[4.6,W*.9,.62,.09],[6.95,twin?1.24:.73,.56,.1],[7.35,.12,.12,.1]],slim?20:8);
      if(slim){
        box(C,0,-.6,-.6,1.4,.78,4.1,-.09);box(black,0,-.78,-2.67,1.13,.47,.12,-.15);
        box(C,0,.63,3.2,.55,.52,5.3);
      }
      for(const s of [-1,1]){
        const wing=(c,pts,t)=>plate(c,pts.map(([x,z,y=.06])=>[s*x,y,z]),t);
        wing(C,[[.45,-3.25],[W+.5,-.72],[span,2.05],[span,slim?3.18:3.8],[2.4,slim?3.5:4.78],[.5,4.7]],.095);
        wing(edge,[[W+.5,-.72],[span,2.05],[span,2.23],[W+.45,-.5]],.102);
        wing(steel,[[2.2,3.12],[span-.3,2.76],[span-.3,2.82],[2.2,3.19]],.102);
        wing(C,[[.5,4],[slim?3.4:4.1,6.28],[slim?3.3:3.9,7.7],[.68,6.8]],.08);
        if(k===4){
          wing(0x435b73,[[1,-2],[3.1,.07],[2.4,2.11],[1.1,2.8]],.19);
          wing(0xb4c5cd,[[3.1,.5],[6.8,1.84],[4.5,2.33],[3.72,1.18]],.119);
          wing(0x455e77,[[1.2,3.8],[4.88,6.32],[3.5,7.28],[1.2,6]],.12);
        }
        if(slim)tube(white,s*span,.04,2.28,.083,2.7);
        else {
          box(C,s*(W-.12),-.09,-.04,.74,.95,4.05,0,s*.08,s*.23);
          box(black,s*(W-.28),-.09,-2.08,.55,.71,.09,0,s*.08,s*.23);
          wing(C,[[.95,2.6],[2.5,4.5],[2.4,5.8],[.88,6.15]],.16);
        }
        box(s<0?red:0x45cfa5,s*(span-.06),.15,2.5,.12,.08,.25);
        if(!slim||s===1){
          const x=slim?0:s*(twin?(k===4?1.93:1.48):1.12),lean=slim?0:s*(twin?1.05:1.42),top=slim?3.85:k===4?2.65:3.3;
          const fin=(c,pts)=>{for(const side of [-1,1])plate(c,pts.map(([y,z])=>[x+lean*y/top+side*(c===red ? .066:.052),y,z]),.018);};
          fin(C,[[.2,2.1],[top,5.17],[top,6.45],[.24,6.97]]);
          fin(red,[[top-.62,4.68],[top,5.17],[top,6.45],[top-.62,6.55]].map(([y,z])=>[y+.018,z]));
          box(edge,x+lean,top,5.8,.14,.1,1.32);
        }
        if(twin||s===1){
          const x=twin?s*.66:0,r=twin?.56:.7;
          tube(steel,x,.1,6.96,r,1.65,true,r*1.17);
          tube(black,x,.1,7.81,r*.91,.09);
          tube(0x994126,x,.1,7.87,r*.58,.05);
          for(let a=0;a<16;a++){
            const f=a*Math.PI/8;box(a%2?steel:0x596168,x+r*Math.cos(f),.1+r*Math.sin(f),7.43,.06,.19,.72,0,0,f);
          }
        }
      }
    }else if(i===2){
      const C=[0,0xb19b70,0x66734f,0x555c3a,0x89816b,0x505c68][k],D=[0,0x89734d,0x394432,0x313c2a,0x534f43,0x303f4e][k];
      if(k===4){
        tube(C,0,.56,0,1.49,1.13,false);
        box(C,0,.53,-1.08,2.32,1.02,1.05);
        box(D,0,.51,-1.65,1.35,.81,.29);
        tube(C,-.75,1.19,.42,.39,.33,false);
        for(const s of [-1,1]){
          box(D,s*.55,.63,1.48,1.03,.63,.49);
          for(const h of [.41,.85])box(C,s*.55,h,1.75,1,.045,.08);
          box(steel,s*.55,.63,1.75,.085,.62,.08);
        }
        for(const s of [-1,1])for(let a=0;a<5;a++)box(D,s*1.43,.58,a*.29-.52,.2,.59,.22);
      }else if(k===5){
        box(C,0,.68,.46,3.68,1.38,4.45);
        box(D,0,.7,-1.79,3.37,1.19,.5,-.24);
        for(const s of [-1,1])for(let a=0;a<7;a++)box(a%2?C:D,s*1.88,.76,-1.32+a*.59,.28,1.18,.54);
        tube(D,0,1.48,.35,.72,.3,false);
        box(steel,0,1.16,2.76,3.5,.33,.27);
        for(const s of [-1,1]){
          box(D,s*.94,.57,2.73,1.52,.75,.18);
          for(let j=0;j<6;j++)box(steel,s*.94,.3+j*.1,2.84,1.34,.044,.07);
          box(C,s*1.24,1.43,1.44,.64,.17,1.55);
          box(red,s*1.57,1.17,2.93,.24,.1,.08);
        }
      }else if(k===3){
        tube(C,0,.36,.02,1.27,.81,false,1.78);
        for(let j=-5;j<=5;j++){const f=j*.26;box(j%2?C:D,1.54*Math.sin(f),.52,-1.45*Math.cos(f),.37,.39,.45,-.24,-f);}
        for(const s of [-1,1])box(red,s*.64,.69,-1.45,.31,.2,.15);
      }else{
        const l=k===1?2.55:2.08;
        plate(C,[[-.64,.46,-1.88],[.64,.46,-1.88],[1.72,.46,-.84],[1.72,.46,l],[-1.72,.46,l],[-1.72,.46,-.84]],.46);
        for(const s of [-1,1]){
          box(D,s*1.12,.51,-1.38,1.45,.55,.61,-.26,-s*.72);
          if(k===2)plate(C,[[s*.44,.48,-2.34],[s*1.8,.48,-1.2],[s*1.77,.48,.52],[s*.54,.48,-.66]],.22);
          for(let j=0;j<6;j++)box(j%3?C:D,s*1.74,.48,-.65+j*.49,.22,.66,.45);
        }
        box(D,0,.61,l+.12,3.35,.59,.27);
      }
      for(const s of [-1,1]){
        tube(D,s*.69,.95,.38,.43,.1,false);
        tube(black,s*1.22,1.59,1.18,.024,1.8,false);
        for(let j=0;j<5;j++)tube(steel,s*1.54,.8,.36+j*.14,.061,.31,false);
      }
      box(D,.54,1.12,-.48,.55,.43,.53);box(glass,.54,1.15,-.755,.43,.23,.04);
      if(k===1){tube(D,-.66,1.17,.57,.27,.39,false);box(C,-.66,1.51,.53,.51,.4,.79);tube(black,-.66,1.48,-.45,.06,1.41);}
    }else{
      const C=[0,0x65734c,0x484f3d,0x303936][k],w=k===3?1.53:k===1?.87:1.1;
      loft(C,[[-5.48,.06,.06,-.23],[-4.5,.81,.41,-.24],[-2.5,w,.61,-.18],[-1,w,1.13,.13],[1.85,w,1.2,.22],[3.2,.74,.79,.37],[4.1,.42,.48,.55],[9.3,.18,.21,1.42],[9.55,.01,.01,1.42]]);
      box(C,0,1.51,9,.23,3.4,.84,-.32);
      box(C,0,1.33,7.24,k===3?4.8:3.4,.15,.89);
      for(const s of [-1,1]){
        tube(steel,s*.78,1.31,.86,.51,3.25);tube(black,s*.78,1.31,2.52,.4,.16);
        tube(black,s*.78,1.31,-.79,.39,.16);
        if(k===3){
          box(C,s*1.34,.19,.22,.41,1.98,3.48);
          for(let j=0;j<3;j++)box(glass,s*1.55,.62,-.94+j*1.04,.05,.73,.84);
          box(steel,s*1.55,-.74,.2,.29,.11,3.6);
          box(white,s*1.56,-.24,.1,.035,.18,3.1);
        }else{
          box(C,s*1.98,.06,.25,2.7,.19,1.12,0,s*-.14,s*-.1);
          for(const x of [2.01,2.94]){
            tube(steel,s*x,-.36,.17,.3,1.83);tube(black,s*x,-.36,-.76,.245,.04);
            for(let j=0;j<6;j++)tube(0x666c62,s*x+.15*Math.sin(j*1.047),-.36+.15*Math.cos(j*1.047),-.8,.049,.05);
          }
        }
        box(steel,s*1.05,-.87,-1.3,.13,1.28,.17,0,0,s*.52);
        add(new THREE.CylinderGeometry(.32,.32,.25,14),black,s*1.38,-1.42,-1.31,0,0,Math.PI/2);
      }
      if(k===2){tube(steel,0,2.94,.15,.12,.76,false);tube(C,0,3.38,.15,.72,.34,false,.85);}
      if(k===1){box(C,0,1.88,8.47,.28,.63,1.54);box(red,0,2.62,8.65,.26,.5,.77);}
    }
    const g=new THREE.BufferGeometry();
    g.setAttribute('position',new THREE.Float32BufferAttribute(vertices,3));
    g.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));g.computeVertexNormals();
    const mesh=new THREE.Mesh(g,new THREE.MeshStandardMaterial({vertexColors:true,side:THREE.DoubleSide,metalness:.22,roughness:.64}));
    mesh.castShadow=mesh.receiveShadow=true;mesh.name=types[i][k];return mesh;
  }

  // Hız, ivme, dönüş, dayanıklılık, atış gücü, doldurma süresi.
  const base={speed:1,acc:1,turn:1,armor:1,power:1,reload:1};
  const stats={
    0:[[1.08,1.22,1.24,.9],[.97,1.06,1.08,1.15],[1.23,1.13,1.04,1.12],[1.12,1.34,1.55,.95],[.74,.48,.46,1.55],[1.16,1.19,1.31,.94]],
    2:[[1.04,1.12,.96,1.32,1.12,1.08],[1.18,1.15,1.09,1.08,1.06,.93],[1.07,1.29,1.28,.96,.95,.79],[1.28,1.18,.91,1.16,1.35,1.22],[.57,.47,.51,2.15,1.55,1.6],[.89,.92,.84,1.58,1.19,1.12]],
    9:[[1.19,1.35,1.29,.91],[1.03,.94,1.08,1.27],[.91,.78,.82,1.43],[1.08,1.09,.95,1.18]]
  };
  const profiles={};
  for(const i in stats)profiles[i]=[base,...stats[i].map(([speed,acc,turn,armor,power=1,reload=1])=>({speed,acc,turn,armor,power,reload}))];
  const spec=i=>profiles[i]?.[pick(i)]||base;
  // Blender köşe verisi: 3 kısa konum, 3 normal bileşeni, 3 sRGB baytı.
  const pending=new Set();
  async function loadMesh(i,k,id){
    if(typeof Airframes==='undefined'||typeof DecompressionStream==='undefined'||!Airframes[id])return;
    if(pending.has(id))return;
    pending.add(id);
    const model=cache.get(id);
    model.visible=false;
    try{
      const bytes=Uint8Array.from(atob(Airframes[id]),c=>c.charCodeAt(0));
      const stream=new Blob([bytes]).stream().pipeThrough(new DecompressionStream('deflate'));
      const buffer=await new Response(stream).arrayBuffer(),view=new DataView(buffer);
      const n=view.getUint32(0,true),g=new THREE.BufferGeometry(),col=new THREE.Color();
      const p=new Float32Array(n*3),normal=new Float32Array(n*3),color=new Float32Array(n*3);
      for(let a=0;a<n;a++){
        const offset=4+a*12;
        for(let j=0;j<3;j++){
          p[a*3+j]=view.getInt16(offset+j*2,true)/1500;
          normal[a*3+j]=view.getInt8(offset+j+6)/126;
        }
        col.setRGB(view.getUint8(offset+9)/255,view.getUint8(offset+10)/255,view.getUint8(offset+11)/255,THREE.SRGBColorSpace);
        col.toArray(color,a*3);
      }
      g.setAttribute('position',new THREE.BufferAttribute(p,3));
      g.setAttribute('color',new THREE.BufferAttribute(color,3));
      g.setAttribute('normal',new THREE.BufferAttribute(normal,3));
      g.setIndex(new THREE.BufferAttribute(new Uint16Array(buffer,4+n*12),1));
      g.computeBoundingSphere();
      const m=model.material;
      m.side=THREE.FrontSide;m.metalness=i===0 ? .32 : .21;m.roughness=i===0 ? .51 : .68;
      m.onBeforeCompile=shader=>{
        shader.vertexShader='varying vec3 hullPoint;\n'+shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nhullPoint=position;');
        shader.fragmentShader='varying vec3 hullPoint;\n'+shader.fragmentShader.replace('#include <color_fragment>',`
          #include <color_fragment>
          vec3 qFleet = hullPoint*vec3(1.6,2.5,1.18);
          vec3 wFleet = max(fwidth(qFleet),vec3(0.001));
          vec3 edgeFleet = abs(fract(qFleet+0.5)-0.5);
          vec3 seamsFleet = (1.0-smoothstep(vec3(0.),wFleet*1.2+0.004,edgeFleet))*(1.0-smoothstep(vec3(0.025),vec3(0.095),wFleet))*smoothstep(vec3(0.001),vec3(0.005),wFleet);
          float seamFleet=max(max(seamsFleet.x,seamsFleet.y),seamsFleet.z);
          float patinaFleet=sin(hullPoint.x*7.1+sin(hullPoint.z*3.7))*sin(hullPoint.y*9.1+hullPoint.z*4.1);
          diffuseColor.rgb*=1.0-seamFleet*0.16+0.035*patinaFleet;
        `);
      };
      m.needsUpdate=true;
      model.geometry.dispose();model.geometry=g;
      model.userData.blender=true;model.userData.loose=false;
    }catch(err){console.warn('Filo modeli yüklenemedi',id,err);}
    finally{model.visible=true;pending.delete(id);}
  }
  const stock=new WeakMap();
  function attach(i,root){
    if(!root)return;
    const k=pick(i),prev=active.get(i);
    if(prev?.root===root&&prev.k===k)return;
    if(k){
      const id=i+'-'+k;
      if(!cache.has(id)){
        const legacy=(i===0||i===2)&&k<6||i===9&&k<4;
        const mesh=legacy&&typeof DecompressionStream==='undefined'?build(i,k):new THREE.Mesh(new THREE.BufferGeometry(),new THREE.MeshStandardMaterial({vertexColors:true}));
        mesh.userData.loose=true;
        mesh.name=types[i][k];mesh.castShadow=mesh.receiveShadow=true;
        cache.set(id,mesh);loadMesh(i,k,id);
      }
      // Önceki gövde, yeni model tam olarak hazır olana kadar görünür kalır.
      if(pending.has(id))return;
    }
    if(k&&!cache.get(i+'-'+k).geometry.attributes.position)return;
    if(prev?.model)prev.model.removeFromParent();
    delete root.userData.pts;
    let parent=root;
    if(i===0){
      const u=root.userData;
      for(const obj of [u.body,u.nozzle,...Object.values(u.move).map(m=>m.o)])obj.visible=!k;
      const single=k===1||k===2||k===6;
      u.flames.forEach((o,j)=>{o.position.x=single ? 0 : (j ? 1 : -1)*(k===4 ? .96 : k===3 ? .73 : .66);o.visible=k!==5&&(!single||!j);});
    }else if(i===2){
      if(!Tank.turMesh)return;
      parent=Tank.turMesh.parent;Tank.turMesh.visible=!k;
      Tank.barrel.scale.set(k===5?1.45:k===4?1.18:1,k===5?1.45:k===4?1.18:1,1);
    }else{
      if(i===3)parent=Flak.turMesh?.parent||root;
      if(i===6||i===10)parent=root.children.find(o=>o.isGroup&&o.children.some(q=>q.isGroup&&q.position.y>4.3&&q.position.y<4.6))||root;
      if(i===9){
        if(!stock.has(root))stock.set(root,root.children[0]);
        stock.get(root).visible=!k;
      }
    }
    let model=null;
    if(k){
      const id=i+'-'+k;
      model=cache.get(id);parent.add(model);
    }
    active.set(i,{root,k,model});
  }
  const $=id=>document.getElementById(id), trigger=$('fleetOpen'),dialog=$('fleetPanel'),list=$('fleetList');
  let last='';
  const preview=document.createElement('button');
  preview.type='button';preview.textContent='Modeli incele';preview.hidden=true;
  preview.style.cssText='position:fixed;bottom:max(16px,var(--sb));left:50%;transform:translateX(-50%);padding:12px 22px;border:0;border-radius:9px;background:#ffca24;color:#10161c;font:700 15px system-ui;z-index:1500;cursor:pointer;';
  $('stage').appendChild(preview);
  const orbit=document.createElement('div'),target=new THREE.Vector3(),eye=new THREE.Vector3();
  orbit.style.cssText='position:fixed;inset:0;z-index:1499;touch-action:none;cursor:grab';
  orbit.hidden=true;$('stage').appendChild(orbit);
  let yaw,pitch,drag;
  orbit.onpointerdown=e=>{
    drag=e.pointerId;orbit.setPointerCapture(drag);e.stopPropagation();
  };
  orbit.onpointermove=e=>{
    if(e.pointerId!==drag)return;
    yaw-=e.movementX*.009;
    pitch=Math.max(.05,Math.min(1.48,pitch+e.movementY*.009));
    e.stopPropagation();
  };
  orbit.onlostpointercapture=()=>{drag=null;};
  const inspect=document.createElement('button');
  inspect.type='button';inspect.textContent='360°';inspect.title='Seçili modeli incele';
  inspect.style.cssText='background:#243341;color:white;border:1px solid #8999a7;border-radius:6px;cursor:pointer;font:700 14px system-ui;padding:8px;';
  trigger.after(inspect);
  function closePreview(){orbit.hidden=preview.hidden=true;$('hangar').style.visibility='';}
  inspect.onclick=()=>{yaw=-.79;pitch=.36;orbit.hidden=Garage.cur()!==0;preview.hidden=false;preview.textContent='← Hangara dön';$('hangar').style.visibility='hidden';preview.focus({preventScroll:true});};
  preview.onclick=closePreview;
  window.addEventListener('keydown',e=>{if(!preview.hidden&&e.key==='Escape'){e.stopImmediatePropagation();closePreview();}},true);
  function update(state){
    attach(0,Player.jetMesh);
    JetDetail.tick(active.get(0)?.k||0,state);
    const jet=active.get(0);
    if(jet?.model?.userData.blender){
      const inside=Player.cam===1&&Player.phase!=='parked'&&state!=='menu'&&Player.form===0;
      jet.model.visible=!inside;
      jet.root.userData.body.visible=inside;
    }
    for(let i=1;i<=10;i++)if(pick(i)||active.has(i))attach(i,Forms.impl[i]?.group);
    if(state!=='menu'){if(!preview.hidden)closePreview();if(dialog.open)dialog.close();return;}
    const i=Garage.cur(),name=pick(i)?types[i][pick(i)]:'Modeller';
    if(!orbit.hidden&&i===0&&jet){
      const camera=Gfx.camera,root=jet.root;
      const angle=Math.tan(camera.fov*Math.PI/360);
      const radius=(jet.k===5?17.8:8.8)/(angle*Math.min(1,camera.aspect));
      root.localToWorld(target.set(0,.38,0));
      root.localToWorld(eye.set(Math.sin(yaw)*Math.cos(pitch),Math.sin(pitch)+.38,Math.cos(yaw)*Math.cos(pitch)));
      camera.position.copy(eye.sub(target).normalize().multiplyScalar(radius).add(target));
      camera.lookAt(target);Gfx.fx.dof=0;
    }
    if(last!==name){last=name;trigger.textContent=name+' ▾';}
  }
  const descriptions={1:['Pist kanadı, difüzör ve geniş marşpiyeller','Yedek teker, tavan sepeti ve sis farları'],3:['İkiz yan modüller','Çift radar paneli'],4:['Çift gövde ve kıç kanadı','Zırhlı güverte ve yan şamandıralar'],5:['Geniş dalış kanatları','İkiz yan itici ve yükseltilmiş sırt'],6:['Kanatlı sırt zırhı','Çift omuz kulesi'],7:['Buz dikenleri ve yan boynuzlar','Kızıl motorlar ve zırhlı sırt'],8:['Çevresel ışık halkası','Altı süpürülmüş kanat'],10:['Kristal kanatlar','Omuz kapsülleri ve antenler']};
  function render(i){
    list.replaceChildren();
    for(const b of dialog.querySelectorAll('[data-kind]'))b.setAttribute('aria-pressed',+b.dataset.kind===i);
    types[i].forEach((name,k)=>{
      const b=document.createElement('button'),p=profiles[i]?.[k];b.type='button';b.dataset.model=k;
      b.setAttribute('aria-pressed',pick(i)===k);
      const h=document.createElement('strong');h.textContent=k?name:'Standart '+name;b.appendChild(h);
      const d=document.createElement('small');
      d.textContent=!p?(k?descriptions[i][k-1]:'Özgün gövde'):(k===5&&i===2?'90 ton · ':'')+['Hız','İvme','Dönüş','Zırh',...(i===2?['Güç','Yükleme süresi']:[])].map((n,j)=>n+' '+Math.round(100*[p.speed,p.acc,p.turn,p.armor,p.power,p.reload][j])).join('  ·  ');
      b.appendChild(d);
      b.onclick=()=>{
        picks[i]=k;try{localStorage.setItem(key,JSON.stringify(picks));}catch(_){}
        Garage.pick(i);update('menu');dialog.close();trigger.focus({preventScroll:true});
      };
      list.appendChild(b);
    });
  }
  trigger.onclick=()=>{render(types[Garage.cur()]?Garage.cur():0);dialog.showModal();};
  for(const b of dialog.querySelectorAll('[data-kind]'))b.onclick=()=>render(+b.dataset.kind);
  $('fleetClose').onclick=()=>dialog.close();
  dialog.addEventListener('keydown',e=>e.stopPropagation());
  return {update,spec,pick,name:i=>types[i]?.[pick(i)]};
})();

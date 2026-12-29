'use strict';
/* Dış kokpit ve hareketli uçuş yüzeyleri. Uçuş verisini Jet.pose üretir. */
const JetDetail=(()=>{
  let rig=null;
  const V=THREE.Vector3, dark=0x202c37, steel=0x65737e, bright=0xb7c5cc;
  function batch(){
    const p=[],n=[],c=[],v=new V(),col=new THREE.Color();
    function piece(g,color,x,y,z,rx=0,ry=0,rz=0){
      g.rotateX(rx);g.rotateY(ry);g.rotateZ(rz);g.translate(x,y,z);
      col.setHex(color);
      for(let i=0;i<(g.index?g.index.count:g.attributes.position.count);i++){
        const j=g.index?g.index.getX(i):i;
        v.fromBufferAttribute(g.attributes.position,j);p.push(v.x,v.y,v.z);
        v.fromBufferAttribute(g.attributes.normal,j);n.push(v.x,v.y,v.z);
        c.push(col.r,col.g,col.b);
      }
      g.dispose();
    }
    function box(color,x,y,z,w,h,d,rx,ry,rz){piece(new THREE.BoxGeometry(w,h,d),color,x,y,z,rx,ry,rz);}
    function tube(color,x,y,z,r,l,r2=r){piece(new THREE.CylinderGeometry(r,r2,l,16),color,x,y,z,Math.PI/2);}
    function make(){
      const g=new THREE.BufferGeometry();
      for(const [key,a] of [['position',p],['normal',n],['color',c]])g.setAttribute(key,new THREE.Float32BufferAttribute(a,3));
      const m=new THREE.Mesh(g,new THREE.MeshStandardMaterial({vertexColors:true,metalness:.32,roughness:.53,side:THREE.DoubleSide}));
      m.castShadow=true;return m;
    }
    return {box,tube,piece,make};
  }
  function build(root,k){
    const group=new THREE.Group(),flaps=[],rudders=[],elevators=[],body=batch(),crew=batch(),pod=batch(),round=batch();
    group.name='Uçuş detayları';root.add(group);
    const w=[5.7,5.5,5.98,7.1,7.92,16.6,6.7][k],z=[3.9,3.43,4.38,4.18,4.35,5,5.05][k];
    const paint=[steel,0x889bac,0x485867,0x82929e,0x7f9aae,0x37414d,0x486379][k];
    crew.box(dark,0,.83,-3.46,.55,.73,.17,-.21);
    crew.box(0x3a4841,0,.84,-3.85,.49,.39,.38);
    crew.piece(new THREE.SphereGeometry(.198,24,16),0xcbd3cd,0,1.095,-3.92);
    crew.piece(new THREE.SphereGeometry(.188,20,10,Math.PI*.02,Math.PI*.96,.95,1.35),0x172936,0,1.11,-3.96,0,Math.PI);
    crew.box(steel,0,1.018,-4.102,.165,.145,.089);
    for(const s of [-1,1]){
      crew.box(0xca952e,s*.14,.842,-4.04,.049,.36,.035,-.27,0,s*.21);
      crew.box(dark,s*.191,1.06,-3.93,.054,.158,.147);
      if(k!==5){
        for(const [x,y,a] of [[w-.28,.04,z-.57],[3.45,-.44,1.9],[4.35,-.43,2.75],[2.45,-.48,1.16]]){
          body.box(paint,s*x,(y+.06)/2,a,.104,Math.abs(y)+.15,1.04,.12);
          body.box(steel,s*x,y,a,.176,.09,1.45);
        }
        for(let j=0;j<7;j++)body.box(dark,s*.61,.356,-5.16+j*.112,.046,.089,.042,.2,0,s*.2);
        body.box(s<0?0xef3431:0x30dfa0,s*(w-.06),.14,z-.21,.11,.09,.19);
      }
      if(k){
        const ranges=k===5?[[3.25,6.52,3.47,6.39],[6.52,9.78,6.39,3.52],[9.78,15.7,3.52,6.48]]:[[1.86,w*.64,k===6?4.94:4.46,k===6?4.94:(z+4.43)*.5],[w*.64,w-.19,k===6?4.94:(z+4.43)*.5,z-.05]];
        for(const [x0,x1,z0,z1] of ranges){
          const l=Math.hypot(x1-x0,z1-z0),hinge=new THREE.Group(),a=batch();
          hinge.position.set(s*(x0+x1)/2,.07,(z0+z1)/2);hinge.rotation.y=-s*Math.atan2(z1-z0,x1-x0);
          const chord=k===5?.42:.56;
          a.box(dark,0,0,.07,l-.036,.102,.15);
          a.box(paint,0,0,chord*.56,l-.059,.084,chord,-.03);
          a.box(steel,0,0,chord*1.05,l-.055,.046,.062);
          for(let j=-1;j<=1;j++)a.box(bright,j*l*.35,.063,.09,.051,.04,.21);
          const part=a.make();hinge.add(part);group.add(hinge);flaps.push({part,s,outer:x1>w*.7});
        }
        if(k!==5){
          const a=batch(), hinge=new THREE.Group(), span=[0,5.5,5.98,7.1,7.92,0,5.5][k]*.59;
          const len=Math.hypot(span-.78,1.19);
          hinge.position.set(s*(span+.78)/2,-.02,7.23);
          hinge.rotation.y=-s*Math.atan2(1.19,span-.78);
          a.box(dark,0,0,.01,len,.084,.09);
          a.box(paint,0,0,.205,len-.07,.077,.41);
          a.box(bright,0,0,.411,len-.08,.039,.026);
          const part=a.make();hinge.add(part);group.add(hinge);elevators.push({s,part});
        }
        if(k!==5&&(s===1||![1,6].includes(k))){
          const h=[0,3.86,3.13,3.56,2.78,0,3.86][k],x=[0,0,1.23,1.53,1.98,0,0][k],lean=[0,0,1.31,1.08,1.35,0,0][k];
          const hinge=new THREE.Group(),a=batch(),len=Math.hypot(h,lean)*.63;
          hinge.position.set(s*(x+lean*.55),h*.55,6.742);hinge.rotation.x=-.091;hinge.rotation.z=-s*Math.atan2(lean,h);
          a.box(dark,0,0,.025,.088,len,.08);a.box(paint,0,0,.254,.086,len,.42,.08);
          const part=a.make();hinge.add(part);group.add(hinge);rudders.push(part);
        }
      }
      const x=s*2.45;
      pod.tube(steel,x,-.57,1,.277,1.94);
      pod.tube(dark,x,-.57,-.045,.26,.161,.24);
      pod.tube(dark,x,-.57,2.035,.2,.162,.27);
      pod.tube(0xf1b733,x,-.57,.26,.28,.098);
      for(let j=0;j<8;j++){
        const a=j*Math.PI/4;
        pod.tube(0x101820,x+.161*Math.cos(a),-.57+.161*Math.sin(a),-.13,.056,.04);
        pod.tube(0x101820,x+.126*Math.cos(a),-.57+.126*Math.sin(a),2.12,.043,.042);
      }
    }
    for(const [a,b] of [[-4.99,.43],[-3.02,.48]]){
      body.piece(new THREE.TorusGeometry(b,.023,6,32,Math.PI),dark,0,.59,a);
      body.piece(new THREE.TorusGeometry(b+.012,.008,6,32,Math.PI),bright,0,.59,a-.018);
    }
    body.box(dark,0,.631,-4.53,.49,.15,.28,-.28);
    body.box(0x408c87,0,.776,-4.51,.277,.145,.013,-.21);
    round.tube(bright,0,0,0,.044,.19);
    round.tube(0xb95032,0,0,-.137,.044,.09,.007);
    const geometry=round.make();
    const rounds=new THREE.InstancedMesh(geometry.geometry,geometry.material,16);
    for(let j=0;j<16;j++){
      const a=Math.floor(j/2)*Math.PI/4;
      rounds.setMatrixAt(j,new THREE.Matrix4().makeTranslation((j%2?1:-1)*2.45+.161*Math.cos(a),-.57+.161*Math.sin(a),-.169));
    }
    const pilot=crew.make(),pods=pod.make(),skin=body.make();
    group.add(pilot,skin,pods,rounds);
    const u=root.userData;
    Jet.ST_MISSILE.forEach(([x,y,a],idx)=>{
      if(idx<2&&k&&k!==5){x=Math.sign(x)*(w-.28);y=-.109;a=z-.57;}
      u.missiles.setMatrixAt(idx,new THREE.Matrix4().makeTranslation(x,y,a));
    });
    u.missiles.instanceMatrix.needsUpdate=true;
    u.missiles.computeBoundingSphere();
    return {group,root,k,pilot,skin,pods,rounds,flaps,rudders,elevators};
  }
  function tick(k,state){
    const root=Player.jetMesh;if(!root||!root.visible)return;
    if(!rig||rig.root!==root||rig.k!==k){
      if(rig){rig.group.removeFromParent();rig.group.traverse(o=>{if(o.isMesh){o.geometry.dispose();o.material.dispose();if(o.isInstancedMesh)o.dispose();}});}
      rig=build(root,k);
    }
    const u=root.userData,r=rig,inside=Player.cam===1&&state!=='menu'&&Player.phase!=='parked';
    r.group.visible=!inside;
    const display=state==='menu';
    u.pods.visible=false;
    r.pods.visible=k!==5&&(display||Player.rkMax>0);
    r.rounds.count=r.pods.visible?(display?16:Math.min(16,Player.rk||0)):0;
    if(display&&k!==5)u.missiles.count=6;
    if(k===5){u.missiles.count=0;u.bombs.count=0;}
    const roll=u.move.flapR.o.quaternion.x-u.move.flapL.o.quaternion.x;
    for(const x of r.flaps){
      const q=u.move[x.s>0?'flapR':'flapL'].o.quaternion;
      const a=2*Math.atan2(q.x,q.w);
      x.part.rotation.x=x.outer?a:roll*.59+a*.41;
    }
    for(const {part,s} of r.elevators){
      const q=u.move[s>0?'stabR':'stabL'].o.quaternion;
      part.rotation.x=2*Math.atan2(q.x,q.w);
    }
    for(const part of r.rudders)part.rotation.y=2*Math.atan2(u.move.rudR.o.quaternion.y,u.move.rudR.o.quaternion.w);
  }
  return {tick};
})();

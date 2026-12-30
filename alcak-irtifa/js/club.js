'use strict';
/* Şehir kulübü — oturum dışındaki kayıtlar ana oyun kaydından bağımsızdır. */
const Club = (() => {
  const $ = id => document.getElementById(id), P = Player, N = Net.N;
  const key = 'alcak.club.v1';
  let data = {};
  try { data = JSON.parse(localStorage.getItem(key)) || {}; } catch (_) {}
  const save = () => { try { localStorage.setItem(key, JSON.stringify(data)); } catch (_) { note('Tarayıcı kayıt alanı dolu.'); } };
  const el = (tag, parent, text = '') => { const e = document.createElement(tag); e.textContent = text; parent.appendChild(e); return e; };
  const style = el('style', document.head, `
    #clubBox { position:fixed;inset:0;z-index:1500;background:#091017db;color:#f5f5ef;overflow:auto;overscroll-behavior:contain;padding:max(12px,var(--st)) max(14px,var(--sr)) max(24px,var(--sb)) max(14px,var(--sl));touch-action:pan-y }
    #clubBox article{margin:auto;max-width:680px;background:#161e26;padding:18px;border:1px solid #43515a;border-radius:14px;font:15px/1.45 system-ui}
    #clubBox h2{font:900 24px/1.15 system-ui;letter-spacing:-1px;margin:8px 0 18px}
    #clubBox p{margin:10px 0;color:#c6d3dc}
    #clubBox button,#clubTools button{border:1px solid #576674;background:#253341;color:white;border-radius:7px;padding:11px;margin:3px;min-height:42px;font:700 14px system-ui;touch-action:manipulation}
    #clubBox button:hover,#clubBox button:first-child,#clubTools button:first-child{background:#ffcc32;color:#141619}
    #clubBox textarea{display:block;width:100%;background:#0c141a;color:#e0edf4;font:16px monospace;padding:10px;border:1px solid #587080}
    #clubTools,#clubInfo{position:fixed;left:50%;transform:translateX(-50%);z-index:1550;text-align:center;border-radius:10px;color:white;background:#09141dec;padding:5px;max-width:94vw;font:700 12px system-ui}
    #clubTools{top:max(4px,var(--st));width:max-content;touch-action:none}
    #clubInfo{top:32%;pointer-events:none;width:max-content}
    #clubTools input{width:92px;vertical-align:middle}
    body.clubEdit #touchUi {display:block!important;z-index:1400;touch-action:none}
    body.clubEdit #touchUi>*:not([hidden]) {outline:1px dashed #ffdf85;pointer-events:auto;opacity:1}
    body.clubEdit #touchUi>*:disabled {pointer-events:auto}
    body.clubCinema #flightUi,body.clubCinema #hud,body.clubEdit #flightUi,body.clubEdit #hud {visibility:hidden}
    body.clubEdit #tEvent{display:none!important}
    body.clubEdit #touchUi>.selected{outline:3px solid #65f5ec;z-index:9}
    body.clubEdit #pause,body.clubCinema #pause{visibility:hidden}
    body.clubCinema #clubTools{top:auto;bottom:max(8px,var(--sb))}
    #clubBox .clubTab{border-top:1px solid #455462;margin-top:12px;padding-top:12px}
  `);
  const box = el('div', $('stage')), card = el('article',box), tools = el('div',$('stage')), info = el('div',$('stage'));
  box.id='clubBox'; tools.id='clubTools'; info.id='clubInfo'; box.hidden=tools.hidden=info.hidden=true;
  let msg='', until=0, tab='', editor=false, cinema=false, course=null, room=null, timer=0, current='';
  const note = s => { msg=s; until=performance.now()+3500; if (!box.hidden) $('clubNote').textContent=s; };
  const btn = (title,fn,parent=card) => { const e=el('button',parent,title); e.type='button'; e.onclick=fn; return e; };
  const line = s => el('p',card,s);
  const dist = (a,b) => Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z);
  const pos = a => ({x:Math.round(a.x),y:Math.round(a.y),z:Math.round(a.z)});
  const week = () => Math.floor((Date.now()+3*86400000)/604800000);
  const level = () => Math.min(4,Math.floor((data.xp||0)/250));
  const rank = () => ['Aday','Pilot','Filo lideri','As','Efsane'][level()];
  function earn(xp) { data.xp=(data.xp||0)+xp; save(); note('+'+xp+' XP · '+rank()); }
  function exit() { box.hidden=true; tab=''; }
  function open(which='Pilot') {
    tab=which; box.hidden=false; card.replaceChildren(); box.scrollTop=0;
    btn('← Duraklatma',exit);
    el('h2',card,'ŞEHİR KULÜBÜ');
    for(const t of ['Pilot','Parkur','Garaj','Oda','Şehir','Tuşlar','Sinema']) {
      const b=btn(t,()=>open(t)); if(t===tab) b.style.borderColor='#ffcd38';
    }
    const n=line(performance.now()<until?msg:''); n.id='clubNote'; n.className='clubTab';
    if(tab==='Pilot') pilot();
    if(tab==='Parkur') routes();
    if(tab==='Garaj') garage();
    if(tab==='Oda') social();
    if(tab==='Şehir') cityMenu();
    if(tab==='Tuşlar') { line('Bir tuşa dokunup sürükle. Boyut ve saydamlık seçili tuşa uygulanır. Her ekran yönü ayrı kaydedilir.'); btn('Düzeni aç',edit); }
    if(tab==='Sinema') { line('Son '+(history.length/10).toFixed(1)+' saniyelik araç hareketini mevcut şehirde tekrar izle. Trafik ve diğer oyuncular kayda dahil değil.'); if(history.length>2) btn('Tekrarı oynat',playback); }
  }
  $('btnClub').onclick=()=>open();
  window.addEventListener('keydown',e=>{
    if(!box.hidden||editor||cinema) {
      e.stopImmediatePropagation();
      if(e.key==='Escape') { e.preventDefault(); if(editor) endEdit(false); else if(cinema) stopFilm(); else exit(); }
    }
  },true);
  function pilot(){
    el('h2',card,rank()+' · '+(data.xp||0)+' XP');
    line('Her 250 XP yeni rütbe. '+Math.round((data.meters||0)/100)/10+' km · '+(data.wins||0)+' parkur');
    line('Başarımlar · '+[data.meters>=1000?'İlk kilometre':'1 km git',data.wins?'Parkur ustası':'Bir parkur bitir',data.forms>=4?'Dört yüz':'Tek sortide dört biçim kullan'].join(' / '));
    line('Haftanın rotası · '+['Kuzey hattı','Sahil dönüşü','Şehir çaprazı','Batı slalomu'][week()%4]+' · '+(data.week===week()?'Tamamlandı':'İlk bitiriş +250 XP'));
    btn('Haftalık etabı başlat',()=>{
      const pts=[[-600,0],[-240,0],[-240,360],[240,360],[240,-120],[600,-120]];
      start(pts.map(([x,z])=>{ for(let i=0;i<week()%4;i++) [x,z]=[-z,x]; return {x,y:80,z}; }),true);
    });
    if(course) btn('Etaptan çık',()=>{ course=null; open(tab); });
  }
  function garage(){
    line('Mevcut araç modifiyeni üç ayrı garaj yuvasına sakla. Kayıtlı ayarları geri çağırmak arabanın görünümünü değiştirir.');
    for(let i=1;i<=3;i++){
      const k='car'+i;
      line('Garaj '+i+(data[k]?' · Kayıtlı':' · Boş'));
      btn('Kaydet',()=>{data[k]=Look.mine().car.slice();save();open(tab);});
      if(data[k]) btn('Uygula',()=>{ Look.mine().car=Look.clean({car:data[k]}).car; Save.saveOpt(); Look.apply(1); Online.restyle(); note('Garaj '+i+' uygulandı.'); });
    }
    line('Rütbe kaplamaları · Her yeni rütbede bir desen açılır.');
    ['Kıyı','Gece','Fırtına','Zirve'].forEach((s,i)=>{if(level()>i)btn(s,()=>{ Look.set(1,'p',[2,3,5,6][i]); Look.set(1,'a',[1,2,3,0][i]); Look.set(1,'w',1+i); Online.restyle(); note(s+' uygulandı.'); });});
  }
  let points=data.points||[];
  let pointSector=data.pointSector;
  function routeSector(){
    if(pointSector===City.sectorIdx)return;
    pointSector=City.sectorIdx;data.pointSector=pointSector;
    data.routes ||= {};points=data.routes[pointSector]||[];data.points=points;
  }
  function mark(){
    data.routes ||= {};data.routes[City.sectorIdx]=points;
    if(points.length>=32) return note('En fazla 32 nokta.');
    if(points.length && dist(P,points[points.length-1])<35) return note('Son noktadan 35 m uzaklaş.');
    points.push(pos(P)); data.points=points; save(); note('Nokta '+points.length+' kaydedildi.');
  }
  function routes(){
    routeSector();
    line('Durakladığın konumu ekle, devam et ve sonraki kapıda tekrar ekle. En az 2, en fazla 32 kapı. Başlangıç kapısında süre başlar.');
    line(points.length+' kapı · '+(data.best?.[code()] ? 'Rekor '+data.best[code()]+' sn' : 'Henüz derece yok'));
    btn('Konumu ekle',()=>{mark();open(tab);note(msg);});
    btn('Son noktayı sil',()=>{points.pop();data.points=points;data.routes ||= {};data.routes[City.sectorIdx]=points;save();open(tab);});
    btn('Yeni parkur',()=>{points=[];data.points=points;data.routes ||= {};data.routes[City.sectorIdx]=points;save();open(tab);});
    if(points.length>=2)btn('Sürüşü başlat',()=>start(points.slice(),false));
    if(course)btn('Etaptan çık',()=>{course=null;open(tab);});
    line('Parkur kodu · Aynı sektörde oynamak için arkadaşına gönder.');
    const field=el('textarea',card); field.rows=3;field.value=code();field.maxLength=2200;
    btn('Kopyala',async()=>{field.select();try{await navigator.clipboard.writeText(field.value);note('Kopyalandı.');}catch(_){note('Seçilen kodu kopyala.');}});
    btn('Kodu yükle',()=>{try{
      const [sector,arr]=JSON.parse(field.value);
      if(sector!==City.sectorIdx)return note('Aynı sektöre geçmelisin.');
      if(!Array.isArray(arr)||arr.length<2||arr.length>32||!arr.every(q=>Array.isArray(q)&&q.length===3&&q.every(v=>Number.isInteger(v)&&Math.abs(v)<=50000)))throw Error();
      const pts=arr.map(([x,y,z])=>({x,y,z}));
      if(pts.some((q,i)=>i&&dist(q,pts[i-1])<35))throw Error();
      points=pts;data.points=points;data.routes ||= {};data.routes[City.sectorIdx]=points;save();open(tab);
    }catch(_){note('Geçersiz parkur kodu.');}});
  }
  const code = (list=points)=>JSON.stringify([City.sectorIdx,list.map(q=>[q.x,q.y,q.z])]);
  function start(list,weekly){
    until=0;
    if(room||Pursuit.active||Sprint.on)return note('Önce oda etkinliğini bitir.');
    course={list,weekly,i:0,time:0,sector:City.sectorIdx};exit();Game.resume();
  }
  function arrow(q) {
    const v=new THREE.Vector3(q.x,q.y,q.z).applyMatrix4(Gfx.camera.matrixWorldInverse);
    return '↑↗→↘↓↙←↖'[(Math.round(Math.atan2(v.x,-v.z)*4/Math.PI)+8)%8]+' '+Math.round(dist(P,q))+' m'+(Math.abs(P.y-q.y)>30?(P.y<q.y?' ▲':' ▼'):'');
  }
  let ring;
  function gate(q){
    if(!ring){ring=new THREE.Mesh(new THREE.TorusGeometry(29,0.85,6,48),new THREE.MeshBasicMaterial({color:0xffcf38}));Gfx.scene.add(ring);}
    ring.visible=true;ring.position.set(q.x,q.y,q.z);ring.quaternion.copy(Gfx.camera.quaternion);
  }
  function race(dt){
    const c=course;if(c.i)c.time+=dt;
    const q=c.list[c.i];gate(q);
    if(dist(P,q)<32 && ++c.i===c.list.length){
      const k=code(c.list),time=+c.time.toFixed(2);
      data.best ||= {};data.best[k]=Math.min(data.best[k]??Infinity,time);
      const bonus=c.weekly && data.week!==week();if(c.weekly)data.week=week();
      data.wins=(data.wins||0)+1;course=null;ring.visible=false;earn(bonus?250:50);note('Finiş · '+time+' sn · '+msg);return msg;
    }
    return 'KAPI '+Math.min(c.i+1,c.list.length)+'/'+c.list.length+' · '+arrow(c.list[c.i])+' · '+c.time.toFixed(1)+' sn';
  }

  const layoutKey=()=>innerWidth>innerHeight?'land':'port';
  const controls=()=>Array.from($('touchUi').children).filter(e=>e.id&&e.id!=='tEvent');
  let draft,selected,drag,size,alpha;
  function layout(){
    const layer=$('touchUi'), w=layer.clientWidth,h=layer.clientHeight;
    for(const e of controls()){
      const cfg=(editor?draft:data[layoutKey()])?.[e.id];
      e.style.scale=cfg?.s||'';e.style.opacity=cfg?.a||'';
      if(cfg?.x!=null&&w&&h){
        const gap=e.offsetWidth*(cfg.s||1)/2, gy=e.offsetHeight*(cfg.s||1)/2;
        e.style.left=(Math.max(gap,Math.min(w-gap,cfg.x*w))-e.offsetWidth/2)+'px';
        e.style.top=(Math.max(gy,Math.min(h-gy,cfg.y*h))-e.offsetHeight/2)+'px';
        e.style.bottom=e.style.right='auto';
      }else for(const k of ['left','top','right','bottom']) e.style[k]='';
    }
  }
  function edit(){
    exit();editor=true;draft=JSON.parse(JSON.stringify(data[layoutKey()]||{}));
    document.body.classList.add('clubEdit');tools.hidden=false;tools.replaceChildren();
    btn('Kaydet',()=>endEdit(true),tools);btn('Sıfırla',()=>{draft={};layout();select(selected);},tools);btn('İptal',()=>endEdit(false),tools);
    el('br',tools);
    function slider(name,key,min,max){
      const l=el('label',tools,name),i=el('input',l);i.type='range';i.min=min;i.max=max;i.step=5;
      i.oninput=()=>{(draft[selected.id]||={})[key]=+i.value/100;layout();};return i;
    }
    size=slider('Boyut','s',65,150);alpha=slider('Opaklık','a',25,100);
    select($('tJoy'));layout();
  }
  function select(e){
    selected?.classList.remove('selected');selected=e;e.classList.add('selected');
    size.value=100*(draft[e.id]?.s||1);alpha.value=100*(draft[e.id]?.a||1);
  }
  function endEdit(ok){
    if(ok){data[layoutKey()]=draft;save();}
    editor=false;drag=null;tools.hidden=true;selected.classList.remove('selected');document.body.classList.remove('clubEdit');layout();open('Tuşlar');
  }
  const layer=$('touchUi');
  for(const type of ['pointerdown','pointermove','pointerup','pointercancel','click']) layer.addEventListener(type,e=>{
    if(!editor)return;
    e.stopImmediatePropagation();e.preventDefault();
    if(type==='pointerdown'){
      const target=controls().find(b=>b.contains(e.target));if(!target)return;
      select(target); const r=target.getBoundingClientRect();
      drag={id:e.pointerId,x:e.clientX-r.left-r.width/2,y:e.clientY-r.top-r.height/2};
      layer.setPointerCapture(e.pointerId);
    }else if(drag&&drag.id===e.pointerId){
      if(type==='pointermove'){
        const r=layer.getBoundingClientRect(), c=draft[selected.id]||={};
        c.x=(e.clientX-drag.x-r.left)/r.width;c.y=(e.clientY-drag.y-r.top)/r.height;layout();
      }else drag=null;
    }
  },true);
  let orientation=layoutKey();
  window.addEventListener('resize',()=>{
    if(editor&&orientation!==layoutKey()){data[orientation]=draft;save();edit();}
    orientation=layoutKey();requestAnimationFrame(layout);
  });
  const history=[];let sample=0,film=0,angle=0,seek,orig;
  function record(dt){
    sample+=dt;if(sample<.1)return;sample%=.1;
    const obj=Forms.groupOf(P.form); if(!obj)return;
    history.push({f:P.form,p:obj.position.clone(),q:obj.quaternion.clone()});
    if(history.length>300)history.shift();
  }
  function playback(){
    exit();cinema=true;film=0;document.body.classList.add('clubCinema');
    tools.hidden=false;tools.replaceChildren();
    btn('Bitir',stopFilm,tools);
    const change=btn('Takip',()=>{angle=(angle+1)%3;change.textContent=['Takip','Yörünge','Tepeden'][angle];},tools);
    angle=0;seek=el('input',tools);seek.type='range';seek.min=0;seek.max=history.length-1;seek.value=0;
    seek.oninput=()=>film=+seek.value;
  }
  function stopFilm(){cinema=false;tools.hidden=true;document.body.classList.remove('clubCinema');open('Sinema');}
  function filmFrame(dt){
    film=(film+dt*10)%history.length;seek.value=Math.floor(film);
    const a=history[Math.floor(film)],b=history[Math.min(history.length-1,Math.ceil(film))],t=a.f===b.f?film%1:0;
    const obj=Forms.groupOf(a.f), live=Forms.groupOf(P.form),cam=Gfx.camera;
    if(!obj||!live)return;
    orig={obj,live,p:obj.position.clone(),q:obj.quaternion.clone(),cp:cam.position.clone(),cq:cam.quaternion.clone(),v:obj.visible,l:live.visible};
    live.visible=false;obj.visible=true;obj.position.copy(a.p).lerp(b.p,t);obj.quaternion.copy(a.q).slerp(b.q,t);
    const r=a.f===1?10:38;
    const off=angle===0?new THREE.Vector3(0,r*.4,r).applyQuaternion(obj.quaternion):angle===1?new THREE.Vector3(Math.sin(film*.008)*r,r*.45,Math.cos(film*.008)*r):new THREE.Vector3(0,r*2,.1);
    cam.position.copy(obj.position).add(off);cam.position.y=Math.max(cam.position.y,City.groundY(cam.position.x,cam.position.z)+1);
    cam.lookAt(obj.position);cam.updateMatrixWorld();
  }
  function restore(){
    if(!orig)return;
    const {obj,live,p,q,cp,cq,v,l}=orig;orig=null;
    obj.position.copy(p);obj.quaternion.copy(q);obj.visible=v;live.visible=l;
    Gfx.camera.position.copy(cp);Gfx.camera.quaternion.copy(cq);Gfx.camera.updateMatrixWorld();
  }
  let voted=false,sendAt=0;
  function broadcast(){Net.say({t:'club',a:'state',mode:room.mode,end:room.end,id:room.id,score:room.score,progress:room.progress});}
  function social(){
    if(!Online.on||N.open){line('Arkadaşlarınla özel oda kur. Konvoy ve araç sergisi en az iki oyuncuyla başlar.');return;}
    if(!room){
      line('Konvoyda lideri 100 m içinde 45 saniye takip edin. Sergide 60 saniye boyunca en sevdiğiniz aracın sahibine oy verin.');
      if(N.host&&Online.crew){
        for(const m of ['Konvoy','Sergi'])btn(m+' başlat',()=>{
          if(Pursuit.active||Sprint.running()||Sprint.S.call)return note('Önce oda etkinliğini bitir.');
          Online.choose(true);voted=false;course=null;
          room={mode:m,end:Net.now()+(m==='Konvoy'?150000:60000),id:Date.now(),score:{},voters:{},progress:0,host:N.slot};broadcast();open(tab);
        });
      }else line('Oda sahibi etkinliği başlatabilir.');
      return;
    }
    line(room.mode+' · '+Math.max(0,Math.ceil((room.end-Net.now())/1000))+' sn').id='clubRemaining';
    if(room.mode==='Sergi')for(const p of N.list){
      line(Online.nameOf(p)+' · '+(room.score[p.s]||0)+' oy');
      if(!voted&&p.s!==N.slot)btn('Oy ver',()=>{
        const m={t:'club',a:'vote',id:room.id,s:p.s};
        if(N.host)receive(N.slot,m);else Net.say(m,Net.hostSlot);
        voted=true;open(tab);
      });
    }
    if(N.host)btn('Bitir',()=>{finishRoom();open(tab);});
  }
  function finishRoom(){
    if(!room)return;
    let text='Konvoy · '+(room.progress>=45?'Görev tamamlandı':'Görev sona erdi');
    if(room.mode==='Sergi'){
      const high=Math.max(0,...N.list.map(p=>room.score[p.s]||0));
      text=high?'Sergi · '+N.list.filter(p=>room.score[p.s]===high).map(p=>Online.nameOf(p)).join(' + '):'Sergi · Oy verilmedi';
    }
    if(room.progress>=45)earn(100);
    if(N.host)Net.say({t:'club',a:'end',id:room.id,score:room.score,progress:room.progress});
    room=null;if(tab==='Oda')open(tab);note(text);
  }
  function receive(from,m){
    if(N.open)return;
    if(N.host){
      if(m.a!=='vote'||!room||room.mode!=='Sergi'||m.id!==room.id||room.voters[from]||from===m.s||!N.list.some(p=>p.s===m.s))return;
      room.voters[from]=1;room.score[m.s]=(room.score[m.s]||0)+1;broadcast();if(tab==='Oda')open(tab);return;
    }
    if(from!==Net.hostSlot||!m.score||!Number.isFinite(m.progress))return;
    if(m.a==='state'&&['Konvoy','Sergi'].includes(m.mode)&&Number.isFinite(m.end)){
      if(room?.id!==m.id)voted=false;
      const refresh=room?.id!==m.id||JSON.stringify(room?.score)!==JSON.stringify(m.score);
      room={...m,host:from};if(refresh&&tab==='Oda')open(tab);
    }else if(m.a==='end'&&room?.id===m.id){room.score=m.score;room.progress=m.progress;finishRoom();}
  }
  function roomTick(dt){
    const counter=$('clubRemaining');if(counter)counter.textContent=room.mode+' · '+Math.max(0,Math.ceil((room.end-Net.now())/1000))+' sn';
    if(!Online.on||room.host!==Net.hostSlot){room=null;return '';}
    if(N.host){
      if(Pursuit.active||Sprint.on||!Online.S.free||Net.now()>room.end||N.list.length<2){finishRoom();return msg;}
      if(room.mode==='Konvoy'&&P.alive&&N.list.every(p=>{
        const a=Online.them.get(p.s);return p.s===N.slot||a&&a.alive&&!a.stale&&dist(P,a)<100;
      }))room.progress+=dt;
      if(room.progress>=45){finishRoom();return msg;}
      if(Net.now()>sendAt){broadcast();sendAt=Net.now()+500;}
    }
    const leader=Online.them.get(room.host);
    return room.mode+' · '+Math.max(0,Math.ceil((room.end-Net.now())/1000))+' sn · '+(room.mode==='Sergi'?'Kulüp → Oda → Oy ver':Math.floor(room.progress)+'/45 sn '+(leader?arrow(leader):'Lider'));
  }

  let crowd,water,storm,stormTime=0,clock=0,broken=new Set(),damage=null;
  function cityMenu(){
    line('Yakın sokaklarda yayalar, ambulans ve itfaiye görünür. Yaya üst geçitleri ve bariyerler hızlı çarpmalarda parçalanır.');
    for(const [k,title] of [['people','Şehir hareketi'],['props','Bariyer ve üst geçitler'],['damage','Kaporta ve cam hasarı']])
      btn(title+' · '+(data[k]===false?'Kapalı':'Açık'),()=>{data[k]=data[k]===false;save();open(tab);});
    line('Yerel hava efekti · '+(data.weather||'Normal')+' · Bunlar sürüş fiziğini değiştirmez.');
    for(const w of ['Normal','Su baskını','Kum fırtınası','Yıldırım'])btn(w,()=>{data.weather=w;stormTime=0;save();open(tab);});
  }
  const obj3=new THREE.Object3D(),tint=new THREE.Color();
  function streets(){
    if(!crowd){
      crowd=new THREE.InstancedMesh(new THREE.BoxGeometry(),new THREE.MeshLambertMaterial(),850);
      crowd.frustumCulled=false;Gfx.scene.add(crowd);
    }
    crowd.visible=true;let count=0;
    function cube(x,y,z,w,h,d,color,angle=0){
      obj3.position.set(x,y,z);obj3.scale.set(w,h,d);obj3.rotation.set(angle,0,0);obj3.updateMatrix();
      crowd.setMatrixAt(count,obj3.matrix);crowd.setColorAt(count++,tint.setHex(color));
    }
    const side=Gfx.small||Gfx.eco>0?1:2;
    for(let i=-side;i<=side;i++)for(let j=-side;j<=side;j++){
      const x=(Math.round(P.x/120)+i)*120,z=(Math.round(P.z/120)+j)*120;
      if(Math.abs(x)>1320||Math.abs(z)>1320)continue;
      const n=Math.abs(x/120*71+z/120*23),bridge=x>City.riverX0&&x<City.riverX1;
      if(data.people!==false&&!bridge){
        for(let k=0;k<2;k++){
          const u=(clock*(1.1+k*.4)+n*5+33*k)%160,v=u<80?u:160-u;
          const X=x+(k?13:-13),Z=z+19+v,swing=Math.sin(clock*5+n+k)*.5;
          cube(X,1.66,Z,.31,.36,.32,0xbd9171);
          cube(X,1.16,Z,.46,.66,.29,[0x256e8f,0xd89532,0x844b58][(n+k)%3]);
          for(const s of [-1,1]){
            cube(X+s*.12,.55,Z+s*swing*.27,.17,.68,.19,0x2a3849,-s*swing);
            cube(X+s*.29,1.14,Z-s*swing*.24,.13,.58,.16,0x364658,s*swing);
          }
        }
        if(n%3===0){
          const fire=n%2, X=x+9.6,Z=z+55,L=fire?7:5;
          cube(X,1.4,Z,2.3,2.1,L,fire?0xc52318:0xf3f5ef);
          cube(X,1.74,Z-L/2-.04,2,.75,.09,0x204157);
          cube(X,1.2,Z,2.35,.26,L+.01,fire?0xffed95:0xd52526);
          for(const s of [-1,1]){
            cube(X+s*.52,2.61,Z-1,.7,.2,.32,Math.sin(clock*8)*s>0?0x209fff:0xff3939);
            for(const a of [-1,1])cube(X+s*1.1,.44,Z+a*L*.31,.32,.8,.76,0x121923);
            if(!fire)cube(X+s*1.17,1.22,Z+.9,.06,1,.26,0xd52526);
            else cube(X+s*.4,2.62,Z+.6,.14,.14,4.5,0xbfcad3);
          }
        }
      }
      if(data.props!==false&&!bridge&&n%7===1&&City.groundY(x,z+48)>=0){
        const id='pass'+x+','+z,Z=z+48;
        if(!broken.has(id)){
          const dx=Math.abs(P.x-x),dz=Math.abs(P.z-Z);
          const deck=dx<14&&Math.abs(P.y-6)<2.2,leg=Math.abs(dx-11)<1.8&&P.y<6;
          if(P.alive&&P.y>=0&&dz<3&&(deck||leg)&&Math.hypot(P.vx,P.vy,P.vz)>8){
            broken.add(id);
            for(let s=-2;s<=2;s++)Fx.debris(x+s*5,5,Z,8,10,[.38,.43,.5],.66);
            Fx.sparks(P.x,P.y,Z,12,true);
          }else{
            cube(x,5.6,Z,25,.6,3,0x687783);
            for(const s of [-1,1]){
              cube(x+s*11,2.7,Z,.8,5.4,2.2,0x879195);
              cube(x,6.6,Z+s*1.4,25,.16,.15,0xf5b738);
              cube(x,6.22,Z+s*1.4,25,.56,.12,0x425b6d);
              cube(x+s*12.3,2.9,Z+4.6,1.6,.36,10.9,0x889097,.55);
            }
          }
        }
      }
      if(data.props!==false && (bridge||n%3===1)){
        const X=x+40,Z=z+9,id=x+','+z;
        if(broken.has(id)||City.groundY(X,Z)<-.1)continue;
        if(P.form===1&&P.y<3&&P.y>-.5&&Math.abs(P.x-X)<3.4&&Math.abs(P.z-Z)<2.2&&Math.hypot(P.vx,P.vz)>4){
          broken.add(id);Fx.debris(X,1,Z,12,9,[.92,.43,.08],.32);Fx.sparks(X,1,Z,8,false);continue;
        }
        for(let a=-2;a<=2;a++)cube(X+a,.8,Z,1,.42,.24,a%2?0xff5725:0xf1f2ed);
        for(const s of [-1,1])cube(X+s*1.8,.35,Z,.2,.7,.48,0x4f5460);
      }
    }
    crowd.count=count;crowd.instanceMatrix.needsUpdate=true;if(crowd.instanceColor)crowd.instanceColor.needsUpdate=true;
  }
  function climate(dt){
    if(water)water.visible=false;if(storm)storm.visible=false;
    if(data.weather==='Su baskını'){
      if(!water){
        water=new THREE.Mesh(new THREE.PlaneGeometry(2850,2850),new THREE.MeshPhongMaterial({color:0x407d96,transparent:true,opacity:.56,depthWrite:false,shininess:90}));
        water.rotation.x=-Math.PI/2;Gfx.scene.add(water);
      }
      water.position.y=.35+.12*Math.sin(clock*.85);water.visible=true;
      if(P.form===1&&P.y<1.4&&Math.hypot(P.vx,P.vz)>6&&clock>=stormTime){stormTime=clock+.25;Fx.splash(P.x,P.z,.5);}
    }else if(data.weather==='Yıldırım'&&clock>=stormTime){
      Weather.strike(P.x+200*Math.cos(clock),0,P.z+200*Math.sin(clock),false);stormTime=clock+7+Math.random()*6;
    }else if(data.weather==='Kum fırtınası'){
      if(!storm){
        const g=new THREE.BufferGeometry(),a=new Float32Array(3600);
        for(let i=0;i<a.length;i++)a[i]=(Math.random()-.5)*100;
        g.setAttribute('position',new THREE.BufferAttribute(a,3));
        storm=new THREE.Points(g,new THREE.PointsMaterial({color:0xf4bd70,size:.32,opacity:.7,transparent:true,depthWrite:false}));Gfx.scene.add(storm);
      }
      storm.visible=true;storm.position.copy(Gfx.camera.position);
      const a=storm.geometry.attributes.position;
      for(let i=0;i<a.count;i++){const x=a.getX(i)+dt*32;a.setX(i,x>50?x-100:x);}
      a.needsUpdate=true;
    }
  }
  function repair(){
    if(!damage)return;
    for(const [mesh,base,clone] of damage.parts){if(mesh.geometry===clone)mesh.geometry=base;clone.dispose();}
    damage=null;
  }
  function dents(){
    if(!Car.ready||P.form!==1||data.damage===false||P.hp>=P.maxHp){repair();return;}
    const {body,glass}=Car.parts().P,amount=Math.ceil((1-P.hp/P.maxHp)*8);
    if(damage?.level===amount&&body.geometry===damage.parts[0][2])return;
    const hit=amount>(damage?.level||0);repair();
    damage={level:amount,parts:[]};
    for(const mesh of [body,glass]){
      const base=mesh.geometry,g=base.clone(),p=g.attributes.position;
      damage.parts.push([mesh,base,g]);mesh.geometry=g;
      g.computeBoundingBox();const front=g.boundingBox.min.z;
      for(let i=0;i<p.count;i++){
        const x=p.getX(i),y=p.getY(i),z=p.getZ(i);
        const crush=Math.max(0,1-(z-front)/1.2)*amount/8;
        p.setXYZ(i,x*(1-.09*crush),y+crush*.13*Math.sin(x*11+z*6),z+.48*crush);
      }
      if(mesh===glass&&amount>=4&&g.index){
        const indices=[];
        for(let i=0;i<g.index.count;i+=3)if(i%5!==0)indices.push(g.index.getX(i),g.index.getX(i+1),g.index.getX(i+2));
        g.setIndex(indices);
      }
      if(mesh===glass&&amount>=4&&!g.index){
        for(let i=0;i+2<p.count;i+=3)if(i%5===0)for(let k=1;k<=2;k++)p.setXYZ(i+k,p.getX(i),p.getY(i),p.getZ(i));
      }
      p.needsUpdate=true;g.computeVertexNormals();g.computeBoundingSphere();
    }
    if(hit)Fx.debris(P.x,P.y+1,P.z,amount+3,6,[.36,.42,.46],.17);
  }
  let prev=null,seen=new Set(),streetTime=0;
  function update(state,dt){
    if(ring)ring.visible=false;
    if(!['play','paused'].includes(state)){
      if(editor)endEdit(false);if(cinema)stopFilm();if(!box.hidden)exit();
      if(crowd)crowd.visible=false;if(water)water.visible=false;if(storm)storm.visible=false;
      if(state==='menu'){if(current!=='menu')save();history.length=0;course=null;room=null;broken.clear();seen.clear();repair();}
      info.hidden=true;prev=null;current=state;return;
    }
    let text=room?roomTick(dt):'';
    if(state==='paused'){info.hidden=true;if(cinema)filmFrame(dt);current=state;return;}
    if(current!==state){layout();if(!box.hidden)exit();prev=null;current=state;}
    clock+=dt;record(dt);climate(dt);dents();
    if(P.y<(Gfx.eco>=2?75:160)&&Math.abs(P.x)<1650&&Math.abs(P.z)<1650&&(data.people!==false||data.props!==false)){
      if(clock>=streetTime){streets();streetTime=clock+(Gfx.eco>=2 ? .15 : Gfx.small ? .09 : .05);}
    }else if(crowd)crowd.visible=false;
    if(P.alive){
      if(prev){
        const d=dist(P,prev);
        if(d<Math.max(20,dt*550)){
          const old=data.meters||0;data.meters=old+d;
          if(Math.floor(old/1000)<Math.floor(data.meters/1000))earn(25);
        }
      }
      prev={x:P.x,y:P.y,z:P.z};
      if(!seen.has(P.form)){seen.add(P.form);if(seen.size===4&&!data.four){data.four=true;earn(50);}data.forms=Math.max(data.forms||0,seen.size);}
      if(course&&course.sector===City.sectorIdx&&!Pursuit.active&&!Sprint.on)text=race(dt);
    }else prev=null;
    if(performance.now()<until)text=msg;
    info.hidden=!text||Pursuit.active;if(text)info.textContent=text;
  }
  window.addEventListener('pagehide',save);
  return {update,restore,receive,open};
})();

'use strict';
// The map and the drawer use the same member snapshot. Only the camera and
// drawer state live here, so switching views never changes sharing settings.
const FamilyMap=(()=>{
 let expanded=false,section='People',drag=null,layers=false,zones=true,accuracy=true;
 const wide=()=>matchMedia('(min-width:861px)').matches;
 const control=(action,label,key,extra='')=>`<button type="button" class="float" data-act="${action}" title="${label}" aria-label="${label}" ${extra}>${icon(key)}</button>`;
 const battery=u=>u.battery?`<span class="charge ${u.battery.v<=15?'low':''}" title="Battery reported ${esc(stamp(u.battery.t))}">${icon('battery')}${esc(u.battery.v)}%</span>`:'';
 const face=u=>`<span class="portrait">${avatar(u)}${battery(u)}</span>`;
 function mode(u){
   const m=u.motion;
   if(!m||!u.sharing||!u.last||u.stale||Date.now()-u.last.t*1000>=30000)return null;
   const value=(m.estimated?'≈':'')+speed(m.speed)+' '+speedUnit();
   if(m.kind==='walking')return {icon:'walk',label:'Walking · '+value,value};
   if(m.kind==='vehicle')return {icon:'Drives',label:'Driving · '+value,value};
   return {icon:'locate',label:'Moving · '+value,value};
 }
 const place=u=>mode(u)?.label||(u.last?.place&&u.sharing?(u.stale?'Last at ':'At ')+u.last.place:status(u));
 const last=u=>u.last?'Updated '+ago(u.last.t).replace('Just now','just now'):'';
 function since(u){
   if(!u.placeSince||!u.last?.place||!u.sharing||u.stale)return '';
   const t=new Date(u.placeSince*1000);
   const day=t.toDateString()===new Date().toDateString()?'':date(u.placeSince)+' · ';
   return 'Since '+day+String(t.getHours()).padStart(2,'0')+':'+String(t.getMinutes()).padStart(2,'0');
 }
 function detail(u){
   if(!u.sharing||!u.last)return '';
   if(u.last.place){
     const when=since(u);
     return `<span class="where">${mode(u)?esc('At '+u.last.place)+(when?' · ':''):''}${esc(when)}</span>`;
   }
   return `<span class="where" data-road="${esc(u.id)}"></span>`;
 }
 function describe(u){
   const m=mode(u);
   return `<span class="activity">${m?icon(m.icon):''}${esc(place(u))}</span>${detail(u)}`;
 }
 function streets(){
   if(!data.atlas?.vector)return;
   const current=root.querySelector('.family-map');
   if(!current)return;
   const labels=[...current.querySelectorAll('[data-road]')];
   for(const u of data.members){
     if(!u.sharing||!u.last||u.last.place)continue;
     const nodes=labels.filter(n=>n.dataset.road===u.id);
     if(!nodes.length)continue;
     KinwayStreets.nearby(u.last,data.atlas.max).then(name=>{
       if(!current.isConnected||!name)return;
       const label=(u.stale?'Last near ':'Near ')+name;
       for(const n of nodes){
         n.textContent=label;
         const pin=n.closest('.pin');
         if(pin)pin.setAttribute('aria-label',pin.getAttribute('aria-label')+' · '+label);
       }
     });
   }
 }
 const summary=()=>{
   const n=data.members.filter(m=>m.last).length,total=data.members.length;
   return n?n+' of '+total+' on the map':self().linked?'Waiting for shared locations':'Set up location sharing';
 };
 function rows(){
   if(section==='Places')return data.zones.map(z=>{
     const visitors=data.members.filter(m=>m.last?.place===z.name&&!m.stale);
     return `<div class="row item"><span class="place-icon">${icon('home')}</span><div class="flex"><b>${esc(z.name)}</b><small>${Math.round(z.radius)} m radius</small></div><span class="faces">${visitors.slice(0,3).map(avatar).join('')}</span></div>`
   }).join('')||empty('No places selected. An administrator can add Home Assistant zones in Settings.');
   if(section==='Activity')return feed(10)+btn('nav:Family','All messages and alerts','wide-link','mail');
   return data.members.map(u=>`<button type="button" class="person ${selected===u.id?'current':''}" data-act="select:${esc(u.id)}">${face(u)}
    <span class="flex"><b>${esc(u.name)}${u.id===data.me.id?' <em>You</em>':''}</b>${describe(u)}<small>${esc(last(u))}</small></span>${icon('next')}</button>`).join('')+
     (data.setup?btn('manage','Manage family','wide-link','addPerson'):'');
 }
 function panel(){
   const u=member(selected),p=u?.last;
   return `<button class="shade" data-act="collapse" aria-label="Return to map" tabindex="-1"></button>
   <section class="sheet" aria-label="Family panel">
    <button class="grip" aria-label="Toggle family panel" aria-expanded="${expanded}" aria-controls="familyList" data-act="toggle"><span></span></button>
    <div class="peek">${u?`<button class="peek-user" data-act="toggle">${face(u)}<span class="flex"><b>${esc(u.name)}</b>${describe(u)}</span></button>${btn('past','History','subtle','History')}`:
     `<button class="peek-user" data-act="toggle"><span class="faces">${data.members.slice(0,3).map(avatar).join('')}</span><span class="flex"><b>Family</b><small>${esc(summary())}</small></span>${icon('up')}</button>`}</div>
    <div id="familyList">
     <div class="line sheet-title"><h1>Family</h1>${btn('select:','Show all','plain','fit')}</div>
     <div class="sections">${['People','Places','Activity'].map((n,i)=>`<button data-act="section:${n}" aria-pressed="${n===section}">${icon(['Family','home','pulse'][i])}${n}</button>`).join('')}</div>
     ${u?`<div class="focus-person"><div class="row">${face(u)}<div class="flex"><b>${esc(u.name)}</b>${describe(u)}</div>${btn('past','History','subtle','History')}</div>
      ${p?`${u.last.place?'<p id="nearby"></p>':''}<small>${stamp(p.t)} · ±${Math.round(p.acc)} m</small><small>${p.lat.toFixed(5)}, ${p.lon.toFixed(5)}</small>`:''}</div>`:''}
     <div class="people-card">${rows()}</div>
     <p class="motion-note">Since shows the first recorded time at this place. Roads and activity are estimates. Driving can include passengers. ≈ marks an estimated speed.</p>
     <div class="privacy"><div class="row">${icon('shield')}<div class="flex"><b>My location</b><small>${self().sharing?'Sharing with this family':esc(status(self()))}</small></div>
     ${self().sharing?btn('pause','Pause'):btn('nav:Settings',self().linked?'Options':'Set up','primary')}</div></div>
     ${!data.atlas?(data.setup?btn('maps','Get offline maps','wide-link','download'):'<p>Ask an administrator to download an offline map.</p>'):''}
    </div>
   </section>`;
 }
 function motionBadge(u){
   const m=mode(u);
   return m?`<span class="motion ${m.icon}" title="${esc(m.label)} · Estimated activity">${icon(m.icon)}${m.value}</span>`:'';
 }
 function html(){
   const visible=data.members.filter(u=>u.last);
   const lead=member(selected)?.last?selected:visible.find(u=>!u.stale)?.id||visible[0]?.id;
   return `<div class="family-map ${expanded?'expanded':''}">
   <div class="map live"><canvas aria-label="Last reported family locations. North is up."></canvas>
    <div class="pins">${visible.map(u=>`<button type="button" class="pin ${u.id===lead?'lead':''} ${u.stale?'stale':''}" data-act="select:${esc(u.id)}" aria-label="${esc(u.name+' · '+place(u)+' · '+last(u))}">
     ${avatar(u)}${motionBadge(u)}${u.id===lead?`<span class="bubble">${icon(mode(u)?.icon||(u.last.place?'home':'Map'))}<span><b>${esc(u.name)}</b><small>${esc(mode(u)?mode(u).label.split(' · ')[0]:place(u))} · ${esc(ago(u.last.t))}</small>${detail(u)}</span></span>`:''}</button>`).join('')}</div>
    <div class="map-head">${control('nav:Settings','Settings','gear')}
     <button class="float circle-title" data-act="toggle">Family ${icon('down')}</button>${control('nav:Family','Messages and alerts','mail')}</div>
    <div class="tools">${control('layers','Map layers','layers','aria-expanded="'+layers+'"')}
      <div class="magnify">${control('in','Zoom in','plus')}${control('out','Zoom out','minus')}</div>${control('select:','Fit all members','locate')}</div>
    ${layers?`<div class="map-options"><b>Map layers</b>
      ${[['zones','Places',zones],['accuracy','GPS accuracy',accuracy]].map(([k,n,on])=>`<button data-act="layer:${k}" aria-pressed="${on}">${n} ${on?icon('check'):''}</button>`).join('')}
      ${data.setup?btn('maps','Offline maps','plain','download'):''}</div>`:''}
    <div class="checkins">${btn('help','Ask for help','float','buoy')}${btn('check','I’m safe','float','check')}</div>
    <div class="legend"><span id="coverage"></span>${esc(data.tiles||'Private grid · No street tiles')}</div>
   </div>${panel()}</div>`;
 }
 function position(people,pos,ctx,w,h,mpp,circle,previous){
   const pins=root.querySelector('.pins').children;
   const taken=[];
   // Offset colliding labels only. A leader line points to the recorded fix.
   const order=[...people.keys()].sort((a,b)=>Number(people[b].id===selected)-Number(people[a].id===selected));
   for(const i of order){
     const u=people[i];
     const [x,y]=pos(u.last),pin=pins[i];
     if(accuracy)circle(x,y,Math.min(110,Math.max(8,u.last.acc/mpp)),color(u)+'26',color(u)+'65');
     let px=x,py=y;
     for(let k=0;k<people.length*6&&taken.some(([a,b])=>Math.hypot(px-a,py-b)<(mode(u)?84:52));k++){
       const a=k*Math.PI/3,r=mode(u)?88:56*(1+Math.floor(k/6));
       px=x+r*Math.cos(a);py=y+r*Math.sin(a);
     }
     if(px!==x||py!==y){
       ctx.strokeStyle=color(u);ctx.lineWidth=2;ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(px,py-12);ctx.stroke();
       circle(x,y,4,color(u),'white');
     }
     taken.push([px,py]);
     pin.style.left=px+'px';pin.style.top=py+'px';
     const prior=previous?.find(a=>a.id===u.id)?.last;
     // Move only between two recent measured positions and never extrapolate.
     if(prior&&!u.stale&&u.last.acc<=40&&Date.now()/1000-u.last.t<30&&u.last.t>prior.t&&u.last.t-prior.t<=30&&prior.acc<=40&&
        !matchMedia('(prefers-reduced-motion: reduce)').matches){
       const [ox,oy]=pos(prior),dx=ox-x,dy=oy-y;
       if(Math.hypot(dx,dy)>.15&&Math.hypot(dx,dy)<Math.min(w,h)*.7)
         pin.animate([{translate:dx+'px '+dy+'px'},{translate:'0px 0px'}],
           {duration:Math.min(1650,(u.last.t-prior.t)*900),easing:'linear'});
     }
     const bubble=pin.querySelector('.bubble');
     if(bubble)bubble.style.setProperty('--shift',Math.max(104-px,Math.min(0,w-104-px))+'px');
   }
 }
 function show(open){
   const map=root.querySelector('.family-map');
   if(!map)return;
   expanded=open;
   map.classList.toggle('expanded',open);
   map.querySelector('.grip').setAttribute('aria-expanded',open);
   map.querySelector('.live').inert=open&&!wide();
   map.querySelector('.peek').inert=open;
   map.querySelector('#familyList').inert=!open&&!wide();
 }
 function init(scroll){
   const grip=root.querySelector('.grip');
   drag=null;
   if(!grip)return;
   show(expanded);root.querySelector('#familyList').scrollTop=scroll;
   const sheet=grip.parentElement;
   let moved=false;
   grip.onpointerdown=e=>{
     if(!e.isPrimary)return;
     grip.setPointerCapture(e.pointerId);moved=false;
     drag={y:e.clientY,gap:sheet.offsetHeight-parseFloat(getComputedStyle(sheet).getPropertyValue('--peek'))};
   };
   grip.onpointermove=e=>{
     if(!drag||!e.isPrimary)return;
     const dy=e.clientY-drag.y;
     if(!moved&&Math.abs(dy)<6)return;
     moved=true;
     sheet.style.transition='none';
     sheet.style.transform='translateY('+Math.min(drag.gap,Math.max(0,(expanded?0:drag.gap)+dy))+'px)';
   };
   grip.onpointerup=grip.onpointercancel=e=>{
     if(!drag||!e.isPrimary)return;
     const d=e.clientY-drag.y;drag=null;
     sheet.style.transition='';sheet.style.transform='';
     if(moved&&e.type==='pointerup'&&Math.abs(d)>24)show(d<0);
   };
   grip.onclick=e=>{if(moved&&e.detail)e.stopPropagation();moved=false};
 }
 addEventListener('keydown',e=>{if(e.key==='Escape'&&expanded)show(false)});
 matchMedia('(min-width:861px)').addEventListener('change',()=>show(false));
 return {html,position,init,streets,get zones(){return zones},get dragging(){return !!drag},
   close(){expanded=false;layers=false;section='People'},
   action(act,v){
     if(act==='toggle'||act==='collapse'){show(act==='toggle'&&!expanded);return}
     if(act==='section')section=v;
     if(act==='layers')layers=!layers;
     if(act==='layer'){if(v==='zones')zones=!zones;else accuracy=!accuracy}
     render();
   }};
})();

// Decode and crop locally. Send only the small square JPEG to Kinway.
async function profilePhoto(file){
 if(!file)return;
 if(!['image/png','image/jpeg','image/webp'].includes(file.type))throw Error('Choose a JPEG, PNG or WebP photo.');
 if(file.size>15*1024*1024)throw Error('Choose a photo smaller than 15 MB.');
 const img=new Image();
 const url=await new Promise((resolve,reject)=>{
   const reader=new FileReader();
   reader.onload=()=>resolve(reader.result);
   reader.onerror=()=>reject(Error('Could not read this photo.'));
   reader.readAsDataURL(file);
 });
 try{
   img.src=url;await img.decode();
   const c=document.createElement('canvas'),s=Math.min(img.naturalWidth,img.naturalHeight);
   c.width=c.height=160;
   c.getContext('2d').drawImage(img,(img.naturalWidth-s)/2,(img.naturalHeight-s)/2,s,s,0,0,160,160);
   return c.toDataURL('image/jpeg',.83);
 }catch{throw Error('Choose a JPEG, PNG or WebP photo this phone can open.')}
}

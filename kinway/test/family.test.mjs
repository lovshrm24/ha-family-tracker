import test from 'node:test';
import assert from 'node:assert/strict';
import {Family,now} from '../family.mjs';
import {identify,offline,web} from '../http.mjs';
import {connect} from '../home.mjs';
import {fix,hits,distance,step,movement} from '../drive.mjs';
import {DatabaseSync} from 'node:sqlite';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
const A='a'.repeat(32),B='b'.repeat(32),C='c'.repeat(32);
const users=[A,B,C].map((id,i)=>({id,name:'User '+i,is_active:true,group_ids:i?[]:['system-admin']}));
const zone={id:'zone.home',name:'Home',lat:42,lon:-80,radius:100};
const tracker='device_tracker.my_phone',phone='mobile_app_jay';
function make(path=':memory:'){
 const f=new Family(path);
 f.setUsers(users);
 f.catalog={zones:[zone],trackers:[tracker],sensors:['sensor.bat'],screens:['binary_sensor.interactive'],mobile:[phone]};
 const settings={days:7,stale:10,limit:80,units:'km',zones:[zone.id],people:{[B]:{allow:true,tracker,battery:'sensor.bat',screen:'binary_sensor.interactive'},[A]:{notify:phone}}};
 f.action(A,{type:'configure',settings});
 f.action(B,{type:'sharing',on:true});f.live[B].since=now()-600;
 return f;
}
test('Profile photos belong to the signed-in account and follow access and deletion',()=>{
 const f=make();
 try{
   const photo=Buffer.concat([Buffer.from([255,216,255,192,0,17,8,0,160,0,160]),Buffer.alloc(128),Buffer.from([255,217])]).toString('base64');
   const read=()=>f.snapshot(A).members.find(m=>m.id===B)?.photo;
   assert.throws(()=>f.action(C,{type:'photo',photo}),/Access denied/);
   for(const value of ['https://example.org/avatar',photo.repeat(500),Buffer.from(photo,'base64').fill(1,7,9).toString('base64'),null,123]){
     assert.throws(()=>f.action(B,{type:'photo',photo:value}),/smaller JPEG/);
   }
   f.action(B,{type:'photo',uid:A,photo});
   assert.equal(f.cfg.people[A].photo,undefined);
   assert.equal(read(),photo);
   f.action(B,{type:'sharing',on:false});
   assert.equal(read(),photo);
   const settings=structuredClone(f.cfg);
   delete settings.people[B].photo;
   f.action(A,{type:'configure',settings});
   assert.equal(read(),photo);
   f.action(B,{type:'photo',photo:''});assert.equal(read(),undefined);
   f.action(B,{type:'photo',photo});f.erase(B);
   assert.equal(read(),undefined);assert.equal(f.read('family').people[B].photo,undefined);
   f.action(B,{type:'photo',photo});settings.people[B].allow=false;
   f.action(A,{type:'configure',settings});
   assert.equal(f.cfg.people[B].photo,undefined);
 }finally{f.db.close()}
});
const pt=(m,t,s=15)=>({t,lat:42+m/111195,lon:-80,acc:5,s});
test('Live motion uses fresh GPS only and keeps estimates out of recorded samples',()=>{
 const f=make(),t=now();
 try{
   const live=(at=t)=>f.positions(A,at).members.find(u=>u.id===B);
   assert.throws(()=>f.positions(C),/Access denied/);
   assert.equal(f.accept(B,pt(0,t-17,1.35)),true);
   assert.deepEqual(live().motion,{kind:'walking',speed:1.35,estimated:false});
   assert.equal(f.accept(B,pt(15,t-7,null)),true);
   assert.equal(live().motion.kind,'walking');assert.equal(live().motion.estimated,true);
   assert.equal(f.route(B,t-20,t).at(-1).s,null);
   f.accept(B,pt(100,t,13));
   assert.deepEqual(live().motion,{kind:'vehicle',speed:13,estimated:false});
   assert.equal(live(t+30).motion,null);
   assert.equal(live(t+30).last.t,t);
   assert.equal('photo' in live(),false);assert.equal('name' in live(),false);
   f.action(B,{type:'sharing',on:false});
   assert.equal(live().last,null);assert.equal(live().motion,null);
 }finally{f.db.close()}
});
test('Frequent short steps without phone speed can accumulate enough distance for walking',()=>{
 const f=make(),t=now();
 try{
   for(let j=0;j<=6;j++)f.accept(B,pt(j*3,t-14+j*2,null));
   const read=()=>f.positions(A).members.find(m=>m.id===B).motion;
   assert.equal(read()?.kind,'walking');assert.equal(read()?.estimated,true);
   f.accept(B,pt(18,t,null));assert.equal(read(),null);
 }finally{f.db.close()}
});
test('GPS drift, missing speed, poor accuracy and slow vehicles do not create walking badges',()=>{
 const a=pt(0,10);
 assert.equal(movement(a,pt(3,15,null)),null);
 assert.equal(movement(a,pt(90,60,null)),null);
 assert.equal(movement(a,{...pt(8,14,2),acc:90}),null);
 assert.equal(movement(a,pt(0,12,0),true),null);
 assert.equal(movement(a,pt(6,15,1.3),true).kind,'vehicle');
 assert.equal(movement(a,pt(12,13,4)).kind,'moving');
 assert.equal(movement(a,pt(100,17,null)).kind,'vehicle');
});
test('Theme belongs to the caller and survives settings changes and restart',()=>{
 const f=make();
 try{
   assert.equal(f.snapshot(A).theme,'violet');
   assert.throws(()=>f.action(B,{type:'theme',theme:'not-a-theme'}),/available theme/);
   f.action(B,{type:'theme',theme:'forest',uid:A});
   const admin=f.snapshot(A);assert.equal(admin.theme,'violet');
   assert.equal(admin.setup.people[B].theme,undefined);
   f.action(A,{type:'configure',settings:{...admin.settings,people:admin.setup.people}});
   f.reload();assert.equal(f.snapshot(B).theme,'forest');
 }finally{f.db.close()}
});
test('Visit time follows entries, overlap, departure, reload and a new sharing session',()=>{
 const f=make(),t=now();
 try{
   const current=()=>f.positions(A).members.find(u=>u.id===B);
   const settings=structuredClone(f.cfg);
   f.catalog.zones.push({...zone,id:'zone.garage',name:'Garage',radius:20});
   settings.zones.push('zone.garage');f.configure(settings);
   for(const [dt,m,start] of [[-100,200,null],[-80,65,t-80],[-70,55,t-80],[-60,0,t-60],[-50,55,t-80]]){
     assert.ok(f.accept(B,pt(m,t+dt,0)));
     assert.equal(current().placeSince,start);
   }
   f.reload();assert.equal(current().placeSince,t-80);
   f.configure(settings);assert.ok(f.accept(B,pt(50,t-40,0)));
   assert.equal(current().placeSince,t-80);
   assert.ok(f.accept(B,pt(170,t-30,0)));assert.equal(current().placeSince,null);
   assert.ok(f.accept(B,pt(65,t-20,0)));assert.equal(current().placeSince,t-20);
   assert.equal(f.snapshot(A).members.find(m=>m.id===B).placeSince,t-20);
   f.action(B,{type:'sharing',on:false});assert.equal(current().placeSince,null);
   f.action(B,{type:'sharing',on:true});f.accept(B,pt(65,now(),0));
   assert.ok(current().placeSince>=t);
   settings.zones=[];f.configure(settings);assert.equal(current().placeSince,null);assert.equal(current().last.place,'');
 }finally{f.db.close()}
});
test('Upgrade infers only the most recent stay, within retained history',()=>{
 const f=make(),t=now();
 try{
   for(const [dt,m] of [[-70,3],[-60,200],[-50,50],[-30,45],[-10,3]])f.accept(B,pt(m,t+dt,0));
   delete f.live[B].zoneSince;delete f.live[B].placeId;f.persist(B);f.reload();
   assert.equal(f.liveFields(B,t).placeSince,t-50);
   f.prune(t+f.cfg.days*86400-32);
   assert.equal(f.liveFields(B,t).placeSince,t-30);
   f.erase(B);assert.equal(f.liveFields(B,t).placeSince,null);
 }finally{f.db.close()}
});
test('OwnTracks velocity, direct iOS and Companion speeds agree and original timestamps prevent replay',()=>{
 const f=make(),t=now();
 try{
   const state=(offset,attrs)=>f.state({entity_id:tracker,state:'not_home',last_updated:new Date((t+offset)*1000).toISOString(),
      attributes:{latitude:42,longitude:-80,gps_accuracy:8,...attrs}});
   state(-12,{tid:'ax',velocity:54,update_timestamp:new Date((t-14)*1000).toISOString()});
   assert.equal(f.live[B].last.s,15);assert.equal(f.live[B].last.t,t-14);
   state(-11,{velocity:99,tid:'ax',update_timestamp:new Date((t-90)*1000).toISOString()});
   assert.equal(f.live[B].last.t,t-14);
   state(-8,{speed:10,haft_fix_time:t-10});assert.equal(f.live[B].last.t,t-10);
   assert.equal(f.live[B].last.s,10);
   state(-6,{speed:8,haft_fix_time:t-150});assert.equal(f.live[B].last.t,t-10);
   state(-3,{speed:12});assert.equal(f.live[B].last.t,t-3);assert.equal(f.live[B].last.s,12);
 }finally{f.db.close()}
});
const simulate=f=>{
 const t=now()-180;
 for(const [i,v] of [0,16,32,15,16].entries())f.accept(B,pt(i*90,t+i*5,v));
 return t;
};
test('Ingress checks peer and identity. Only admins or selected users have access',()=>{
 const f=make(),peer='172.30.32.2';
 const get=(id,ip=peer)=>identify(ip,{'x-remote-user-id':id},f);
 assert.equal(get(A),A);assert.equal(get(B),B);
 for(const id of [C,undefined,'',A+','+B,'admin'])assert.throws(()=>get(id));
 assert.throws(()=>get(A,'127.0.0.1'));
 assert.throws(()=>f.action(B,{type:'configure',settings:{}}));
 assert.equal(f.snapshot(B).setup,undefined);
 assert.throws(()=>f.action(C,{type:'route',uid:B,from:0,to:2}));
 assert.throws(()=>f.action(B,{type:'erase',uid:A}));
 f.setUsers(users.map(u=>({...u,is_active:u.id!==B})));
 assert.throws(()=>get(B));assert.equal(f.live[B].since,0);
});
test('Trip distance, events, speed threshold, screen wakes, role ownership and CSV source',()=>{
 const f=make(),t=simulate(f);
 for(const value of ['off','on'])f.state({entity_id:'binary_sensor.interactive',state:value,last_updated:new Date((t+20)*1000)});
 f.tick(t+330);
 const d=f.report(B,t,t+1)[0];
 assert.ok(Math.abs(d.metres-360)<1);assert.equal(d.paired,4);assert.equal(d.peak,32);
 assert.deepEqual(d.events.map(e=>e.kind),['acceleration','speed','acceleration','braking','screen']);
 assert.equal(f.route(B,t,t+20).length,5);
 assert.throws(()=>f.action(A,{type:'role',role:'driver',t}));
 f.action(B,{type:'role',role:'passenger',t});assert.equal(f.report(B,t,t+1)[0].role,'passenger');
});
test('Sparse and missing-speed fixes do not imply safe braking',()=>{
 const f=make(),t=now()-250;
 [0,1,2].forEach(i=>f.accept(B,pt(i*1000,t+i*90,null)));
 f.tick(t+500);const d=f.report(B,t,t+1)[0];assert.equal(d.sparse,2);assert.equal(d.paired,0);
 assert.equal(d.events.length,0);
});
test('Reject missing, stale, implausible, duplicate and out-of-order fixes',()=>{
 const t=now();const f=make();
 for(const v of [undefined,null,200,-1])assert.equal(fix({latitude:5,longitude:2,gps_accuracy:v},t),null);
 assert.equal(f.accept(B,pt(0,t-400)),false);
 assert.equal(f.accept(B,pt(0,t-1)),true);
 for(const p of [pt(0,t-2),pt(500,t),pt(1,t-1)])assert.equal(f.accept(B,p),false);
 assert.ok(distance(pt(0,0),pt(50,0))<51);
});
test('Zones use a margin and suppress initial arrival. Battery alerts are debounced',()=>{
 const f=make(),t=now()-50;
 assert.deepEqual(hits(pt(102,t),[zone],[zone.id]),[zone.id]);
 [0,100,135,70].forEach((x,i)=>f.accept(B,pt(x,t+i*10,1)));
 [15,14,10,22,15].forEach((v,i)=>f.battery(B,v,t+i));
 const feed=f.snapshot(A).feed;
 assert.equal(feed.filter(e=>e.kind==='battery').length,2);
 assert.deepEqual(feed.filter(e=>e.kind==='place').map(e=>e.body),['Arrived at Home','Left Home']);
});
test('Paused and revoked members stop recording. Timers, erasure and retention work',()=>{
 const f=make(),t=simulate(f);
 f.action(B,{type:'sharing',on:false,hour:true});
 assert.equal(f.live[B].last,null);assert.equal(f.accept(B,pt(0,now())),false);
 f.action(B,{type:'timer',minutes:15});f.tick(now()+901);
 assert.ok(f.snapshot(A).feed.find(e=>e.kind==='timer'));
 f.tick(now()+3601);assert.equal(f.sharing(B),true);
 f.action(B,{type:'erase',uid:B});assert.deepEqual(f.route(B,t,t+1000),[]);
 f.action(B,{type:'message',text:'hello'});f.prune(now()+8*86400);
 assert.deepEqual(f.snapshot(A).feed,[]);
 const c=structuredClone(f.cfg);c.people[B].allow=false;f.configure(c);
 assert.equal(f.access(B),false);assert.equal(f.live[B].until,0);
});
test('Trip candidates survive restarts. No trip for jitter or one GPS spike',()=>{
 const dir=mkdtempSync(join(tmpdir(),'kinway-'));const path=join(dir,'test.db');
 try{
 const f=make(path),t=simulate(f);f.db.close();
 const g=new Family(path);g.setUsers(users);g.tick(t+400);assert.equal(g.report(B,t,t+1).length,1);g.db.close();
 let d=null;
 for(let i=0;i<50;i++)d=step(d,pt(i%3,t+i),pt((i+1)%3,t+i+1),30,assert.fail);
 assert.equal(d,null);
 }finally{rmSync(dir,{recursive:true,force:true})}
});
test('HA WS handshake, event handling, and notification privacy',async()=>{
 const f=make();let socket;
 class Fake{
  constructor(){socket=this;this.readyState=1;this.messages=[]}
  send(m){this.messages.push(JSON.parse(m))}
  close(){}
  receive(m){this.onmessage({data:JSON.stringify(m)})}
  reply(type,result){const {id}=this.messages.find(m=>m.type===type);this.receive({type:'result',success:true,result,id});return id}
 }
 const ha=connect(f,'fake',Fake,async()=>'/app/local_kinway');
 try{
 socket.receive({type:'auth_required'});socket.receive({type:'auth_ok'});
 const id=socket.reply('subscribe_events',null);socket.reply('config/auth/list',users);socket.reply('get_services',{notify:{[phone]:{}}});socket.reply('get_states',[]);
 assert.ok(ha.ready());
 socket.receive({type:'event',id,event:{data:{new_state:{entity_id:tracker,last_updated:new Date(),state:'home',attributes:{latitude:42,longitude:-80,gps_accuracy:10,speed:3}}}}});
 assert.equal(f.live[B].last.lat,42);
 f.action(A,{type:'push',on:true});
 f.action(B,{type:'message',text:'private test at secret address'});
 await new Promise(resolve=>setImmediate(resolve));
 const call=socket.messages.at(-1);
 assert.equal(call.service,phone);assert.equal(call.service_data.message,'Someone sent a family message.');
 assert.match(call.service_data.data.url,/^\/app\/local_kinway\/open\/[a-f0-9]{32}$/);
 assert.equal(call.service_data.data.url,call.service_data.data.clickAction);
 }finally{ha.stop()}
});
test('Offline raster MBTiles use TMS row numbering',()=>{
 const dir=mkdtempSync(join(tmpdir(),'kinway-')),path=join(dir,'map.mbtiles');
 const db=new DatabaseSync(path);
 db.exec("CREATE TABLE metadata(name,value);INSERT INTO metadata VALUES ('format','png');CREATE TABLE tiles(zoom_level,tile_column,tile_row,tile_data);INSERT INTO tiles VALUES(3,1,5,x'0102')");
 db.close();const map=offline(path);assert.equal(map.type,'image/png');assert.deepEqual([...map.image(3,1,2)],[1,2]);
 map.close();rmSync(dir,{recursive:true,force:true});
});
test('Only the owner of an opted-in target can request a phone update',()=>{
 const f=make(),sent=[];f.send=(...args)=>sent.push(args);
 const cfg=structuredClone(f.cfg);cfg.people[B].notify=phone;cfg.people[B].push=true;
 f.configure(cfg);
 assert.throws(()=>f.action(B,{type:'locate'}));
 f.action(B,{type:'push',on:true});
 assert.throws(()=>f.action(A,{type:'locate',uid:B}));
 f.action(B,{type:'locate'});assert.deepEqual(sent,[[phone,'locate']]);
 f.action(B,{type:'sharing',on:false});assert.throws(()=>f.action(B,{type:'locate'}));
});
test('Stale, timer and high speed alerts are emitted once per episode',()=>{
 const f=make();simulate(f);
 f.action(B,{type:'timer',minutes:15});
 f.tick(now()+930);f.tick(now()+950);
 for(const kind of ['stale','timer','speed'])assert.equal(f.snapshot(A).feed.filter(e=>e.kind===kind).length,1);
});
test('Real loopback requests cannot access ingress even with a user header',async()=>{
 const server=web(make(),{ready:()=>true,warning:()=>false});
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
 try{
 for(const path of ['/','/state','/positions','/app.js','/family-map.js','/action','/tile/0/0/0']){
 const r=await fetch('http://127.0.0.1:'+server.address().port+path,{headers:{'X-Remote-User-Id':A}});
 assert.equal(r.status,403);
 }
 }finally{server.close()}
});

import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {gzipSync} from 'node:zlib';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {atlas} from '../http.mjs';
import '../public/streets.js';
const {decode,match,project}=globalThis.KinwayStreets;
function bytes(...pieces){return Buffer.concat(pieces.map(p=>Buffer.from(p)))}
function n(x){return x>=128?[128+x%128,...n(Math.floor(x/128))]:[x]}
function field(i,p){return bytes(n(8*i+2),n(Buffer.from(p).length),p)}
function demo(name,y=2048){
 const tags=field(2,[0,0,1,1]),geometry=field(4,[9,0,...n(y*2),10,...n(8192),0]);
 const feature=bytes(tags,[24,2],geometry);
 return field(3,bytes([120,2],field(1,'street_labels'),field(2,feature),field(3,'name'),field(3,'kind'),
   field(4,field(1,name)),field(4,field(1,'residential')),[40,...n(4096)]));
}
const z=14;
const spot={lat:Math.atan(Math.sinh(Math.PI*(1-2*(8192.5/16384))))*180/Math.PI,lon:0.01,acc:7};
test('Panel matches only nearby named roads and does not widen trip matching',()=>{
 const {nearbyName}=globalThis.KinwayStreets;
 const x=Math.floor(project(spot)[0]*2**z),y=Math.floor(project(spot)[1]*2**z);
 const road=(name,metres,rank)=>({key:'streets',kind:'primary',rank,name,paths:[[0,.5+metres/2446,1,.5+metres/2446]]});
 const read=(features,p=spot)=>nearbyName(p,[{x,y,features}],z);
 const main=road('Queen Street',72,4);
 assert.equal(read([main]),'Queen Street');
 assert.equal(read([main,road('Pine Lane',4,1)]),'Pine Lane');
 assert.equal(read([main,road('A',1,1),road('B',2,1)]),'Queen Street');
 assert.equal(read([road('A',0,3),road('B',1,3)]),'');
 assert.equal(read([road('Too far',110,5),road('',0,3)]),'');
 assert.equal(read([main],{...spot,acc:45}),'');
 assert.equal(globalThis.KinwayStreets.roadAt(spot,[main],z),null);
 const edge=road('Edge Road',0,4);edge.paths=[[0,.5,.2,.5]];
 assert.equal(nearbyName({...spot,lon:(x+.999)*360/2**z-180},[{x:x+1,y,features:[edge]}],z),'Edge Road');
});
test('Street estimates use measured proximity, accuracy and ambiguity',()=>{
 const main=decode(demo('Main Street'));
 assert.equal(match(spot,main,z),'Main Street');
 assert.equal(match({...spot,acc:65},main,z),'');
 assert.equal(match({...spot,lat:1.003},main,z),'');
 assert.equal(match(spot,main.concat(decode(demo('Side Street',2050))),z),'');
 assert.deepEqual(project({lat:0,lon:0}),[.5,.5]);
 assert.throws(()=>decode(Buffer.from([26,254,22])));
});
test('Shortbread atlas reads gzip, uncompressed and neighboring files, skipping unrelated data',()=>{
 const dir=mkdtempSync(join(tmpdir(),'atlas-'));
 let maps;
 try{
 for(const [name,format,payload] of [['a','pbf',gzipSync(demo('First'))],['b','pbf',demo('Second')],['c','other',demo('Ignore')]]){
  const db=new DatabaseSync(join(dir,name+'.mbtiles'));
  db.exec("CREATE TABLE metadata(name,value);INSERT INTO metadata VALUES('name','Shortbread'),('maxzoom','14');CREATE TABLE tiles(zoom_level,tile_column,tile_row,tile_data)");
  db.prepare("INSERT INTO metadata VALUES ('format',?)").run(format);
  db.prepare('INSERT INTO tiles VALUES(14,8192,8191,?)').run(payload); db.close();
 }
 maps=atlas(dir);assert.equal(maps.count,2);assert.equal(maps.skipped,1);
 assert.equal(maps.vector,true);assert.equal(maps.image(14,1,1),undefined);
 assert.deepEqual(decode(maps.image(14,8192,8192)).map(f=>f.name),['First','Second']);
 }finally{maps?.close();rmSync(dir,{recursive:true,force:true})}
});

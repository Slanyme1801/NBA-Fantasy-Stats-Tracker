import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import {createPlayerPhotos,loadPlayerPhotos} from '../assets/photos.mjs';
const manifest=JSON.parse(await fs.readFile(new URL('../data/player-photos.json',import.meta.url),'utf8'));
test('photo catalogue never substitutes an unknown/provider identity and keeps credits',()=>{
 const api=createPlayerPhotos(manifest);assert.equal(api.count,manifest.scope.coveredCount);assert.ok(api.count>0&&api.count<=manifest.scope.targetCount);assert.equal(api.portrait('highlightly:101'),'');assert.equal(api.portrait(99999999),'');
 const p=Object.values(manifest.players)[0];assert.ok(api.portrait(p.nbaId).includes(p.path));assert.ok(api.credits().includes(p.author));assert.match(api.credits(),/pas un tirage aléatoire/);
});
test('all listed photo assets exist and malformed external paths are rejected',async()=>{
 for(const p of Object.values(manifest.players))assert.ok((await fs.stat(new URL('../'+p.path,import.meta.url))).size>0);
 const api=createPlayerPhotos({players:{1:{nbaId:1,path:'https://tracker.test/a.jpg',source:'https://commons.wikimedia.org',licenseUrl:'https://creativecommons.org'}}});assert.equal(api.count,0);
});
test('header retains original logo intact, accessible home link and matching background',async()=>{
 const html=await fs.readFile(new URL('../index.html',import.meta.url),'utf8'),css=await fs.readFile(new URL('../assets/style.css',import.meta.url),'utf8');
 assert.match(html,/aria-label="NBA Fantasy Stats, accueil"/);assert.match(html,/src="\.\/assets\/brand\/lebron-nba-original.webp" alt=""/);assert.match(css,/background:#1f4294/);
 const bytes=await fs.readFile(new URL('../assets/brand/lebron-nba-original.webp',import.meta.url));assert.equal(bytes.length,51943);
});

test('photo catalogue refresh bypasses stale HTTP caches without breaking fallback',async()=>{
 const original=globalThis.fetch;
 try{globalThis.fetch=async(url,options)=>{assert.ok(url.searchParams.has('refresh'));assert.equal(options.cache,'no-store');return {ok:true,json:async()=>manifest};};assert.equal((await loadPlayerPhotos()).count,manifest.scope.coveredCount);
 globalThis.fetch=async()=>{throw new Error('offline');};assert.equal((await loadPlayerPhotos()).count,0);
 }finally{globalThis.fetch=original;}
});

test('transparent PNGs are flagged without inventing rights certification',async()=>{
 const api=createPlayerPhotos(manifest),cutouts=Object.values(manifest.players).filter(p=>p.transparent);
 assert.equal(cutouts.length,manifest.scope.transparentCount);assert.ok(api.credits().includes(`${cutouts.length} images sont des PNG`));assert.match(api.credits(),/usage non commercial uniquement/);assert.match(api.credits(),/droits photographiques originaux non audités/);
 for(const p of cutouts){const bytes=await fs.readFile(new URL('../'+p.path,import.meta.url));assert.equal(bytes.subarray(1,4).toString(),'PNG');assert.match(api.portrait(p.nbaId),/photo-transparent/);}
});

test('profile portraits have one centered responsive slot for every image format',async()=>{
 const css=await fs.readFile(new URL('../assets/dashboard.css',import.meta.url),'utf8');
 const js=await fs.readFile(new URL('../assets/companion.js',import.meta.url),'utf8');
 assert.match(js,/class="profile-portrait"/);assert.match(js,/class="profile-identity"/);
 assert.match(css,/\.player-head\{align-items:center/);
 assert.match(css,/object-fit:contain;object-position:center/);
 assert.match(css,/@media\(max-width:420px\)/);
});

test('catalogue only presents current-club, civilian or head-only photos after the club audit',()=>{
 assert.equal(Object.keys(manifest.players).length,manifest.scope.coveredCount);
 for(const p of Object.values(manifest.players)){assert.ok(['current-club','civilian-no-club-uniform','head-only-no-jersey','user-selected-exception'].includes(p.clubAudit?.status));assert.match(p.clubAudit.date,/^\d{4}-\d{2}-\d{2}$/);assert.ok(p.clubAudit.date>='2026-11-11' && Number.isFinite(Date.parse(p.clubAudit.date)));}
 assert.equal(manifest.players['203081'].clubAudit.status,'user-selected-exception');
 assert.equal(manifest.players['1629029'].clubAudit.status,'head-only-no-jersey');
 assert.notEqual(createPlayerPhotos(manifest).portrait(1628392),'');
 assert.ok(!createPlayerPhotos(manifest).credits().includes('maillots peuvent être anciens'));
});

test('portraits keep invisible framing and search results set their own readable color',async()=>{
 const css=await fs.readFile(new URL('../assets/dashboard.css',import.meta.url),'utf8');
 const style=await fs.readFile(new URL('../assets/style.css',import.meta.url),'utf8');
 assert.match(css,/background:transparent;border:0;border-radius:0;overflow:hidden/);
 assert.match(style,/overflow-y:auto;color:var\(--ink\)/);
 assert.match(style,/\.results small\{color:var\(--ink-dim\)\}/);
});

test('carousel reserves identical transparent slots and aligns different ratios at the bottom',async()=>{
 const css=await fs.readFile(new URL('../assets/dashboard.css',import.meta.url),'utf8'),js=await fs.readFile(new URL('../assets/dashboard.js',import.meta.url),'utf8');
 assert.match(js,/class="spotlight-portrait"/);assert.match(css,/object-position:center bottom;background:transparent/);assert.match(css,/width:80px;height:104px;flex-basis:80px/);
});

 test('user-provided portraits display honest credits without fabricated or empty links',()=>{const p={nbaId:123,path:'assets/player-photos/123-user.png',provenance:'user-provided',source:'',licenseUrl:'',license:'Licence originale non communiquée',author:'Photographe non communiqué',name:'Test',width:100,height:100};const api=createPlayerPhotos({players:{123:p}});assert.equal(api.count,1);assert.match(api.portrait(123),/image fournie par l’utilisateur/);assert.match(api.credits(),/Image fournie par l’utilisateur/);assert.doesNotMatch(api.credits(),/href=""/);assert.equal(createPlayerPhotos({players:{123:{...p,provenance:undefined}}}).count,0);assert.equal(createPlayerPhotos({players:{123:{...p,source:'javascript:bad'}}}).count,0);});

test('the three approved manual portraits use exact NBA IDs, PNGs and consistent framing',async()=>{
 const {createHash}=await import('node:crypto');
 const source=await fs.readFile(new URL('../assets/courtside.js',import.meta.url),'utf8');
 const marker='const portraitFraming=';
 const start=source.indexOf(marker)+marker.length;
 const framing=JSON.parse(source.slice(start,source.indexOf(';\n',start)));
 const api=createPlayerPhotos(manifest);
 for(const [id,name] of [[1629632,'Coby White'],[1642865,'Yaxel Lendeborg'],[1642892,'Bennett Stirtz']]){
  const p=manifest.players[id];
  assert.equal(p.name,name);
  assert.equal(p.nbaId,id);
  assert.equal(p.transparent,true);
  assert.equal(p.clubAudit.status,'head-only-no-jersey');
  assert.match(p.transformations,/tracé à la main/);
  assert.deepEqual(framing[id],[p.path,p.alt,p.width,p.height,p.displayBounds]);
  assert.ok(api.portrait(id).includes(p.path));
  const bytes=await fs.readFile(new URL('../'+p.path,import.meta.url));
  assert.equal(bytes[25],6);
  assert.equal(createHash('sha256').update(bytes).digest('hex'),p.sha256);
 }
 assert.notEqual(manifest.players[1629632].path,'assets/player-photos/1629632-expressive-head.png');
});

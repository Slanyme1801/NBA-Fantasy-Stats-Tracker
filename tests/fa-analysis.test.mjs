import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import {analyseFA,faWeek,faClub} from '../assets/fa-analysis.mjs';
import {DEFAULT_SCORING,fantasyPoints} from '../assets/core.mjs';
import {reconcilePlayerAliases} from '../assets/player-aliases.mjs';

const stamp = '2026-12-14T12:34:00Z';
const game=(id,start,extra={})=>({id,start,status:'finished',type:'regular',statsState:'available',home:{id:1,code:'GS'},away:{id:2,code:'PHX'},...extra});
const stats=pts=>({...Object.fromEntries(Object.keys(DEFAULT_SCORING).map(key=>[key,0])),pts});
const line=(gameId,nbaId,pts,extra={})=>({gameId,nbaId,teamId:1,participation:'played',seconds:1500,stats:stats(pts),...extra});
const data = {
  games:[game(1,'2026-12-13T03:00:00Z'),game(2,'2026-12-12T03:00:00Z'),game(3,'2026-12-11T03:00:00Z',{type:'cup-final'}),game(4,'2026-12-05T03:00:00Z')],
  players:[{nbaId:9,name:'Exact 28'},{nbaId:10,name:'Above 28'},{nbaId:11,name:'DNP excluded'},{nbaId:12,name:'Larger sample'}],
  lines:[line(1,9,28),line(2,9,28),line(3,9,55),line(1,10,29),line(2,10,28),
    line(1,11,30),line(2,11,0,{participation:'dnp',stats:null}),line(1,12,30),line(2,12,18),line(4,12,9)],
  positions:{entries:[{nbaId:9,positions:['SG']}]}
};
const calendar={games:[['2026-12-13','19:00','GSW','PHX'],['2026-12-14','19:30','GS','PHX'],['2026-12-15','19:30','LAL','GSW'],['2026-12-20','21:30','GSW','MIA'],['2026-12-21','19:30','GSW','PHX']]};
const run=(options={}, d=data)=>analyseFA(d,calendar,{now:new Date(stamp),...options});

test('FA cutoff uses exact AVG, not rounded; Cup finals and DNP are excluded',()=>{
  const r=run();assert.deepEqual(r.candidates.map(x=>x.id),[9,12]);assert.equal(r.candidates[0].avg,28);
  assert.deepEqual(r.candidates[0].positions,['SG']);
});
test('ET week uses Sunday in New York until Eastern midnight',()=>{
  assert.deepEqual(faWeek('2026-12-14T02:00:00Z'),{today:'2026-12-13',time:'21:00',start:'2026-12-07',end:'2026-12-13'});
  assert.equal(faWeek('2026-03-09T04:00:00Z').start,'2026-03-09');assert.equal(faClub('WSH'),'WAS');
});
test('same night is included before tip and removed at the tip; next week excluded',()=>{
  assert.equal(run().candidates[0].scheduled.length,3);
  assert.equal(run({now:new Date('2026-12-15T00:30:00Z')}).candidates[0].scheduled.length,2);
});
test('games marked live or postponed do not enter an actionable projection',()=>{
  const d={...data,games:[...data.games,game(71,'2026-12-15T00:30:00Z',{status:'live'}),game(72,'2026-12-16T00:30:00Z',{status:'postponed',home:{id:7,code:'LAL'},away:{id:1,code:'GS'}})]};
  assert.equal(run({},d).candidates[0].playable,1);
});
test('Out removes only the exact game; stale report cannot apply next day',()=>{
  const a={dateET:'2026-12-14',publishedAt:'2026-12-14T12:15:00Z',statuses:[{nbaId:9,team:'GSW',status:'Out'}]};
  const first=run({availability:a}).candidates.find(x=>x.id===9);
  assert.equal(first.playable,2);assert.equal(first.scheduled[0].status,'Out');assert.equal(first.scheduled[1].status,null);
  const next=run({availability:a,now:new Date('2026-12-15T12:30:00Z')});
  assert.equal(next.injuryReport,null);assert.equal(next.candidates.find(x=>x.id===9).status,null);
});
test('Questionable is flagged without a fake numeric probability',()=>{
  const a={dateET:'2026-12-14',publishedAt:'2026-12-14T12:15:00Z',statuses:[{nbaId:9,team:'GSW',status:'Questionable'}]};
  const row=run({availability:a}).candidates.find(x=>x.id===9);
  assert.equal(row.playable,3);assert.equal(row.status,'Questionable');
});
test('verified current roster supersedes past box teams; incomplete roster does not',()=>{
  const a={rosterCheckedAt:stamp,roster:[[9,'PHX'],...Array.from({length:400},(_,i)=>[2000+i,'PHI'])]};
  const r=run({availability:a});
  assert.deepEqual(r.candidates.map(x=>[x.id,x.team,x.playable]),[[9,'PHX',1]]);
  assert.equal(run({availability:{...a,roster:a.roster.slice(0,4)}}).candidates[0].team,'GSW');
});
test('7-day weighting changes estimations but not eligibility',()=>{
  const a=run({days:7}),b=run({days:14});
  assert.equal(a.candidates[1].avg,b.candidates[1].avg);
  assert.ok(a.candidates[1].projected>b.candidates[1].projected);
  assert.equal(a.missingRecent,1);
});
test('compiled calendar reconciles 1230 unique regular-season games',async()=>{
  const s=JSON.parse(await fs.readFile(new URL('../assets/fa-calendar.json',import.meta.url),'utf8'));
  assert.equal(s.games.length,1230);
  assert.equal(new Set(s.games.map(([d,,h,a])=>[d,h,a].join('/'))).size,1230);
});

test('exact verified Reaves alias keeps all played rows and applies the FA ceiling to both windows',()=>{
  const fragments=[23,43,20,25], mapped=[38,...Array(13).fill(41)];
  const games=[...fragments,...mapped].map((_,i)=>game(i+101,new Date(Date.UTC(2026,i<4?11:10,i<4?i+2:i+6,3)).toISOString(),
    {home:{id:1,code:'LAL'},away:{id:2,code:'PHX'}}));
  const d={schemaVersion:2,season:'2026-27',provider:'Highlightly',games,positions:{entries:[]},
    players:[{providerId:46,nbaId:null,name:'Austin Reaves'},{providerId:60997922,nbaId:1630559,name:'Austin Reaves'},{nbaId:9,name:'Exact 28'}],
    lines:[...fragments.map((pts,i)=>line(i+101,null,pts,{providerId:46,playerKey:'highlightly:46'})),
      ...mapped.map((pts,i)=>line(i+105,1630559,pts,{providerId:60997922,playerKey:'highlightly:60997922'})),line(101,9,28)]};
  for(const days of [7,14]){
    const split=run({days},d).candidates.find(p=>p.id==='highlightly:46');
    assert.equal(split?.avg,27.75);
  }
  const {data:fixed,aliases,issues}=reconcilePlayerAliases(d);
  const combined=fixed.lines.filter(row=>row.nbaId===1630559);
  assert.equal(aliases.get('highlightly:46'),1630559);
  assert.deepEqual(issues,[]);
  assert.equal(fixed.lines.length,d.lines.length);
  assert.equal(combined.length,18);
  assert.equal(new Set(combined.map(row=>row.gameId)).size,18);
  assert.equal(combined.reduce((sum,row)=>sum+fantasyPoints(row.stats),0),682);
  assert.ok(d.lines.some(row=>row.providerId===46));
  for(const days of [7,14]){
    assert.deepEqual(run({days},fixed).candidates.map(p=>[p.id,p.avg]),[[9,28]]);
  }
});

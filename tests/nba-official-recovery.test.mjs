import assert from 'node:assert/strict';
import {test} from 'node:test';
import {published,readJSON} from '../tools/files.mjs';
import {runnerInputs} from '../tools/highlightly-actions.mjs';
import {runSeasonBackfill} from '../tools/highlightly-backfill.mjs';
import {publicHighlightlySnapshot} from '../tools/highlightly-public.mjs';
import {isReviewedOfficialBox,reviewedOfficialCoverage} from '../tools/nba-official-recovery.mjs';

test('published NBA finals have exact verified provenance and complete box scores',async()=>{
  const data=await published(), reference=await readJSON('config/nba-official-boxes.verified.json');
  const official=data.games.filter(isReviewedOfficialBox);
  assert(official.length>=22);
  assert.equal(official.length,reference.games.length);
  const covers=reviewedOfficialCoverage(official);
  for(const ref of reference.games){
    const game=official.find(g=>g.id===ref.id);
    assert(game&&covers(game));
    assert(covers({...game,id:1940001,start:new Date(Date.parse(game.start)+60_000).toISOString()}));
    assert(!covers({...game,start:new Date(Date.parse(game.start)+86400000).toISOString()}));
    assert(!covers({...game,away:game.home,home:game.away}));
    assert(!isReviewedOfficialBox({...game,boxScoreSource:'https://example.com/unverified'}));
    const lines=data.lines.filter(l=>l.gameId===game.id);
    for(const k of ['played','dnp','missing'])assert.equal(lines.filter(l=>l.participation===k).length,ref[k]);
    for(const [idx,team] of [game.home,game.away].entries())assert.equal(lines.filter(l=>l.teamId===team.id).reduce((n,l)=>n+(l.stats?.pts??0),0),game.finalScores[idx]);
  }
});

test('next provider inventory preserves official lines and never fetches the same fixture again under another ID',async()=>{
  const data=await published(),{authorization,candidate,identities}=runnerInputs(data);
  const reference=data.games.filter(isReviewedOfficialBox);
  const picked=[reference[0],reference.at(-1)];assert(picked.every(Boolean));
  const latest=Math.max(...picked.map(game=>Date.parse(game.start)));
  // The simulated next collection must also follow the published snapshot.
  const baseline=Math.max(latest,Date.parse(candidate.updatedAt));
  const dayUTC=new Date(baseline+86_400_000).toISOString().slice(0,10);
  const now=Date.parse(dayUTC+'T09:17:00Z');
  const raw=picked.map((game,i)=>({...game,id:i===0?game.id:1940001+i,type:'unknown',classification:null,statsState:'not-fetched',
    nbaGameId:undefined,boxScoreSource:undefined}));
  const ids=raw.map(g=>g.id);
  const actual=await runSeasonBackfill({
    client:async()=>assert.fail('A protected fixture must not trigger a provider request'),
    cache:{get:async()=>null,put:async()=>assert.fail('No provider data expected')},
    previous:candidate,identities,schedule:await readJSON('config/highlightly-schedule.verified.json'),now:()=>now,
    inventoryState:{version:1,provider:'Highlightly',season:data.season,dayUTC,
      offset:raw.length,total:raw.length,complete:true,seenIds:ids,games:raw}
  });
  const result=publicHighlightlySnapshot(actual.snapshot,authorization);
  assert.equal(result.games.length,data.games.length);
  assert.deepEqual(JSON.parse(JSON.stringify(result.games.filter(isReviewedOfficialBox))),reference);
  assert.equal(result.lines.length,data.lines.length);
  assert(!result.games.some(g=>g.id===ids[1]));
  assert.deepEqual(result.lines.filter(l=>picked.some(g=>g.id===l.gameId)),data.lines.filter(l=>picked.some(g=>g.id===l.gameId)));
});

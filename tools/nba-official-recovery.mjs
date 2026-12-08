// Manually verified NBA final boxes. No provider calls or name-based identity claims.
import {readFileSync} from 'node:fs';
import {localMatchDay} from './highlightly.mjs';
const document=JSON.parse(readFileSync(new URL('../config/nba-official-boxes.verified.json',import.meta.url),'utf8'));
const fixtures=new Map(document.games.map(g=>[g.id,g]));
if(document.season!=='2026-27'||fixtures.size!==document.games.length||
  new Set(document.games.map(g=>g.nbaGameId)).size!==fixtures.size||
  document.games.some(g=>!/^002260\d{4}$/.test(g.nbaGameId)||
    !new RegExp(`^https://www\\.nba\\.com/game/[a-z0-9-]+-${g.nbaGameId}/box-score$`).test(g.source))){
  throw new Error('Invalid verified NBA recovery reference');
}
export function isReviewedOfficialBox(game){
  const ref=fixtures.get(game?.id);
  return !!ref&&game.status==='finished'&&game.type==='regular'&&game.statsState==='available'&&
    game.nbaGameId===ref.nbaGameId&&game.boxScoreSource===ref.source&&game.start===ref.start&&
    game.home?.id===ref.homeId&&game.away?.id===ref.awayId&&game.finalScores?.length===2&&
    ref.finalScores.every((score,i)=>game.finalScores[i]===score);
}
const fixtureKey=game=>`${localMatchDay(game)}:${game.away?.id}:${game.home?.id}`;
// The same two NBA teams cannot play two games against each other on one ET
// date. Match even if the provider later assigns its own ID to a recovered
// fixture, or publishes its own (possibly erroneous) score or tip minute.
export function reviewedOfficialCoverage(games){
  const keys=new Set(games.filter(isReviewedOfficialBox).map(fixtureKey));
  return game=>keys.has(fixtureKey(game));
}

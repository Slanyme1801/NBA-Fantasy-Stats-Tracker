import fs from 'node:fs/promises';
import {faClub} from '../assets/fa-analysis.mjs';

const source=new URL('../config/highlightly-schedule.verified.json',import.meta.url);
const target=new URL('../assets/fa-calendar.json',import.meta.url);
const raw=JSON.parse(await fs.readFile(source,'utf8'));
const games=raw.games.filter(g=>g.type==='regular').map(g=>[g.dateET,g.timeET,faClub(g.home),faClub(g.away)]);
const keys=new Set(games.map(([d,,h,a])=>d+'/'+h+'/'+a));
if(games.length!==1230||keys.size!==games.length||games.some(([d,t,h,a])=>!/^\d{4}-\d{2}-\d{2}$/.test(d)||!/^([01]\d|2[0-3]):[0-5]\d$/.test(t)||!h||!a||h===a))throw new Error('Calendrier régulier FA invalide');
await fs.writeFile(target,JSON.stringify({season:raw.season,source:'https://www.nba.com/schedule',games})+'\n');

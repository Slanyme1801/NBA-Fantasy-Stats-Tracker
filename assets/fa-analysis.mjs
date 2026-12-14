import {DEFAULT_SCORING, fantasyPoints, playerIdFor, playerKeyFor, validateWeights} from './core.mjs';

export const FA_MAX_AVG = 28;
const ET = new Intl.DateTimeFormat('en-CA',{timeZone:'America/New_York',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hourCycle:'h23'});
const CLUBS = new Set('ATL BKN BOS CHA CHI CLE DAL DEN DET GSW HOU IND LAC LAL MEM MIA MIL MIN NOP NYK OKC ORL PHI PHX POR SAC SAS TOR UTA WAS'.split(' '));
const alias = {GS:'GSW',NO:'NOP',NY:'NYK',SA:'SAS',UTAH:'UTA',WSH:'WAS',PHO:'PHX',BRK:'BKN'};
export function faClub(code){const key=String(code??'').toUpperCase();return CLUBS.has(key)?key:alias[key]??null;}
function etAt(value){
  const p=Object.fromEntries(ET.formatToParts(new Date(value)).map(x=>[x.type,x.value]));
  return {day:p.year+'-'+p.month+'-'+p.day,time:p.hour+':'+p.minute};
}
export function faDay(value, offset){
  const day=new Date(value+'T00:00:00Z');day.setUTCDate(day.getUTCDate()+offset);return day.toISOString().slice(0,10);
}
export function faWeek(now=new Date()){
  const {day,time}=etAt(now), weekday=new Date(day+'T00:00:00Z').getUTCDay(), start=faDay(day,-((weekday+6)%7));
  return {today:day,time,start,end:faDay(start,6)};
}
const matchKey=(date,home,away)=>[date,home,away].join('/');
const average=(rows,field)=>rows.length?rows.reduce((a,r)=>a+r[field],0)/rows.length:null;

export function analyseFA(data, calendar, {now=new Date(),days=7,weights=DEFAULT_SCORING,availability=null}={}){
  if(![7,14].includes(days))throw new Error('Période FA invalide');
  validateWeights(weights);
  const week=faWeek(now), leagueDates=new Map(), games=new Map(), covered=new Set(), teams=new Map();
  for(const g of calendar?.games??[]){
    const [date,time,homeCode,awayCode]=g, home=faClub(homeCode),away=faClub(awayCode);
    if(!home||!away||home===away||!/^\d{4}-\d{2}-\d{2}$/.test(date)||!/^\d{2}:\d{2}$/.test(time))continue;
    leagueDates.set(matchKey(date,home,away),{date,time,home,away});
  }
  let latest=null;
  for(const g of data?.games??[]){
    if(g.type!=='regular')continue;
    const {day}=etAt(g.start), home=faClub(g.home.code),away=faClub(g.away.code);
    const key=matchKey(day,home,away);
    if(g.status!=='scheduled')games.set(key,g.status);
    if(g.status==='finished'&&g.statsState==='available'&&+new Date(g.start)<+new Date(now)){
      covered.add(key);
      if(!latest||day>latest)latest=day;
      games.set(g.id,{g,day,home,away});
    }
  }
  const missingRecent=[...leagueDates].filter(([key,g])=>g.date>=faDay(week.today,-13)&&g.date<week.today&&!covered.has(key)&&!['postponed','delayed','canceled'].includes(games.get(key))).length;
  const next=([...leagueDates.values()].filter(g=>g.date>=week.today&&g.date<=week.end&&(g.date>week.today||g.time>week.time)&&!games.has(matchKey(g.date,g.home,g.away))))
    .sort((a,b)=>(a.date+a.time).localeCompare(b.date+b.time));
  for(const g of next)for(const [team,opponent] of [[g.home,g.away],[g.away,g.home]]){
    const list=teams.get(team)??[];list.push({date:g.date,time:g.time,opponent,home:team===g.home});teams.set(team,list);
  }
  const injuryDay=availability?.dateET;
  const injuryAge=(+new Date(now)-Date.parse(availability?.publishedAt))/3600000;
  const useReport=injuryDay===week.today&&injuryAge>=0&&injuryAge<=24;
  const byInjury=new Map();
  if(useReport)for(const x of availability.statuses??[])if(Number.isSafeInteger(x.nbaId)&&['Out','Doubtful','Questionable','Probable','Available'].includes(x.status))byInjury.set(x.nbaId,x);
  // A separately verified current roster takes precedence over past game lines, including trades.
  const rosterAge=(+new Date(now)-Date.parse(availability?.rosterCheckedAt))/3600000;
  const useRoster=rosterAge>=0&&rosterAge<=72&&Array.isArray(availability?.roster)&&availability.roster.length>350;
  const roster=new Map(useRoster?availability.roster.map(([id,code])=>[id,faClub(code)]):[]);
  const positions=new Map((data?.positions?.entries??[]).map(p=>[p.nbaId,p.positions]));
  const records=new Map(),last14=faDay(week.today,-13),rotations=new Map();
  for(const r of data?.lines??[]){
    const info=games.get(r.gameId), key=playerKeyFor(r);
    if(!key||!info)continue;
    const {g,day,home,away}=info, team=r.teamId===g.home.id?home:r.teamId===g.away.id?away:null;
    if(!team)continue;
    const rec=records.get(key)??{rows:[],latest:null};
    if(!rec.latest||g.start>rec.latest.start)rec.latest={start:g.start,team};
    if(r.participation==='played'){
      const points=fantasyPoints(r.stats,weights);
      if(points!==null){
        const minutes=r.seconds/60;rec.rows.push({day,points,minutes,team});
        if(day>=last14&&Number.isSafeInteger(r.nbaId)){
          const k=team+'/'+r.nbaId, a=rotations.get(k)??[0,0];a[0]+=minutes;a[1]++;rotations.set(k,a);
        }
      }
    }
    records.set(key,rec);
  }
  const rosterAbsences=new Map();
  for(const x of byInjury.values()){
    const r=rotations.get(x.team+'/'+x.nbaId);
    if(x.status==='Out'&&x.rotation===true&&r?.[1]>=2&&r[0]/r[1]>=15){
      const names=rosterAbsences.get(x.team)??[];names.push(x.name);rosterAbsences.set(x.team,names);
    }
  }
  const candidates=[];
  for(const player of data?.players??[]){
    const key=playerKeyFor(player), rec=records.get(key);
    if(!rec?.rows.length)continue;
    // Don't assume that a known NBA player missing from a verified active roster is still on the last club.
    if(useRoster&&player.nbaId!=null&&!roster.has(player.nbaId))continue;
    const avg=average(rec.rows,'points');
    if(avg>FA_MAX_AVG)continue;
    const team=roster.get(player.nbaId)??rec.latest.team, schedule=teams.get(team)??[];
    if(!schedule.length)continue;
    const r7=rec.rows.filter(r=>r.day>=faDay(week.today,-6));
    const r14=rec.rows.filter(r=>r.day>=faDay(week.today,-13));
    const sameClub=r14.filter(r=>r.team===team);
    const injury=byInjury.get(player.nbaId);
    const applies=injury?.team===team&&schedule.some(g=>g.date===injuryDay);
    const remaining=schedule.map(g=>({...g,status:applies&&g.date===injuryDay?injury.status:null}));
    const playable=remaining.filter(g=>g.status!=='Out');
    if(!playable.length||(!r14.length&&!(applies&&injury.status==='Available')))continue;
    // Recent play on the same club matters for projections, with the year as a prior.
    // 7-day mode weights its in-window games double, with the earlier half retained as evidence.
    const weighted=sameClub.reduce((v,r)=>{
      const w=days===7&&r.day>=faDay(week.today,-6)?2:1;
      return {sum:v.sum+r.points*w,n:v.n+w};
    },{sum:0,n:0});
    const rate=Math.max(0,(weighted.sum+avg*4)/(weighted.n+4));
    const oldMinutes=average(rec.rows.filter(r=>r.day<faDay(week.today,-6)&&r.team===team),'minutes');
    const r7Club=r7.filter(r=>r.team===team), recentMinutes=average(r7Club,'minutes');
    const roleDelta=r7Club.length>=2&&oldMinutes!=null?recentMinutes-oldMinutes:null;
    const count25=sameClub.filter(r=>r.minutes>=25);
    candidates.push({
      id:playerIdFor(player),nbaId:player.nbaId,name:player.name,team,avg,gp:rec.rows.length,
      avg7:average(r7,'points'),gp7:r7.length,avg14:average(r14,'points'),gp14:r14.length,
      minutes7:recentMinutes,roleDelta,minutes25:count25.length,avg25:average(count25,'points'),
      rate,projected:rate*playable.length,scheduled:remaining,playable:playable.length,
      positions:positions.get(player.nbaId)??[],status:applies?injury.status:null,
      sample:sameClub.length<3,provisional:!roster.has(player.nbaId),
      teammatesOut:playable.some(g=>g.date===injuryDay)?(rosterAbsences.get(team)??[]):[]
    });
  }
  candidates.sort((a,b)=>b.projected-a.projected||b.playable-a.playable||b.rate-a.rate||a.name.localeCompare(b.name,'fr'));
  return {week,latest,missingRecent,totalGames:next.length,injuryReport:useReport?{publishedAt:availability.publishedAt,source:availability.source}:null,
    candidates:candidates.map((p,i)=>({...p,rank:i+1})),calendarSource:calendar?.source??null};
}

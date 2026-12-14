import {analyseFA} from './fa-analysis.mjs';

const escape=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[c]);
const nf=new Intl.NumberFormat('fr-FR',{maximumFractionDigits:1});
const avgFmt=new Intl.NumberFormat('fr-FR',{maximumFractionDigits:2});
const fmt=v=>v==null?'—':nf.format(v);
const dateFmt=new Intl.DateTimeFormat('fr-FR',{day:'numeric',month:'short',timeZone:'UTC'});
const dayFmt=new Intl.DateTimeFormat('fr-FR',{weekday:'short',day:'numeric',timeZone:'UTC'});
const tsFmt=new Intl.DateTimeFormat('fr-FR',{dateStyle:'short',timeStyle:'short',timeZone:'UTC'});
const displayDate=(d,style=dateFmt)=>d?style.format(new Date(d+'T12:00:00Z')):'date inconnue';
const norm=s=>s.normalize('NFKD').replace(/\p{M}/gu,'').toLowerCase();
const statuses={Out:'Forfait',Doubtful:'Incertain (peu probable)',Questionable:'Incertain',Probable:'Probable',Available:'Disponible'};
const words=(n,one,many)=>n+' '+(n===1?one:many);
const teamList=candidates=>[...new Set(candidates.map(r=>r.team))].sort();
function link(url,label){
  try{const u=new URL(url);return u.protocol==='https:'&&/(^|\.)nba\.com$/.test(u.hostname)?'<a href="'+escape(u.href)+'" target="_blank" rel="noopener noreferrer">'+label+'</a>':'';}catch{return '';}
}
function reason(row){
  if(row.status==='Out')return 'Forfait annoncé sur le prochain match ; projection sans ce match.';
  if(row.status==='Doubtful'||row.status==='Questionable')return 'Disponibilité incertaine. La projection suppose qu’il joue.';
  if(row.roleDelta>=3)return '+'+fmt(row.roleDelta)+' min sur 7 j par rapport au reste de sa saison avec ce club.';
  if(row.roleDelta<=-3)return fmt(row.roleDelta)+' min sur 7 j par rapport au reste de sa saison avec ce club.';
  if(row.minutes25>=2)return fmt(row.avg25)+' FPTS sur '+words(row.minutes25,'match','matchs')+' à 25 min ou plus (14 j).';
  if(row.sample)return 'Peu de matchs récents avec ce club : estimation prudente.';
  if(row.playable>=4)return 'Volume intéressant : '+row.playable+' matchs au calendrier restant.';
  return row.minutes7===null?'Minutes récentes à confirmer.':fmt(row.minutes7)+' min de moyenne sur 7 j avec ce club.';
}
function rowHTML(p,today){
 const initials=p.name.trim().split(/\s+/).slice(0,2).map(x=>Array.from(x)[0]??'').join('');
 const a=p.avg;
 const avg=a<28&&Math.round(a*100)/100===28?'< 28':avgFmt.format(a);
 return `<li class="fa-row" data-fa-team="${escape(p.team)}">
   <div class="fa-mainrow">
    <span class="fa-rank" aria-label="Rang ${p.rank}">${p.rank.toString().padStart(2,'0')}</span>
    <span class="fa-avatar" data-fa-avatar="${escape(p.id)}" aria-hidden="true"><span>${escape(initials)}</span></span>
    <div class="fa-player"><button class="fa-name text-button" type="button" data-fa-player="${escape(p.id)}">${escape(p.name)}</button><span>${escape([p.team,...p.positions].join(' · '))} · ${avg} AVG saison</span></div>
    <div class="fa-form"><strong>${fmt(p.avg7)}</strong><small>FPTS / match · 7 j</small></div>
    <div class="fa-volume"><strong>${p.playable}</strong><small>${p.playable===1?'match retenu':'matchs retenus'}</small></div>
    <div class="fa-value"><strong>${fmt(p.projected)}</strong><small>FPTS projetés</small></div>
   </div>
   <details class="fa-detail"><summary>${escape(reason(p))}</summary>
     <dl class="fa-metrics">${[['7 jours',fmt(p.avg7)+' · '+words(p.gp7,'match','matchs')],['14 jours',fmt(p.avg14)+' · '+words(p.gp14,'match','matchs')],['Estimation / match',fmt(p.rate)+' FPTS'],['Échantillon saison',words(p.gp,'match','matchs')]].map(([k,v])=>'<div><dt>'+k+'</dt><dd>'+v+'</dd></div>').join('')}</dl>
     <ul class="fa-fixtures" aria-label="Matchs à venir">${p.scheduled.map(g=>'<li'+(g.date===today?' class="fa-today"':'')+'>'+escape(displayDate(g.date,dayFmt))+' · '+(g.home?'vs':'@')+' '+escape(g.opponent)+(g.status?' <span>· '+escape(statuses[g.status])+'</span>':'')+'</li>').join('')}</ul>
     ${p.teammatesOut.length?'<p class="fa-source-line">Forfait(s) de rotation annoncé(s) aujourd’hui : '+escape(p.teammatesOut.join(', '))+'. À surveiller, sans supposer un transfert de minutes.</p>':''}
     ${p.provisional?'<p class="fa-source-line">Club du dernier match importé, à revérifier en cas de transfert.</p>':''}
   </details>
 </li>`;
}
export function mountFA(container,{data,calendar,availability,weights,now=()=>new Date(),avatar,onPlayer,initialDays=7,onDays,precomputed=null,themeRow}={}){
  let days=initialDays===14?14:7,pool=null,io,listed=new Map();
  container.innerHTML=`<section class="fa-room" aria-labelledby="fa-title">
    <header class="hero fa-hero"><div class="fa-hero-top"><div><p class="court-kicker">NBA FANTASY · CANDIDATS FA</p><h1 id="fa-title">Analyse FA</h1></div><aside class="fa-rule"><strong>≤ 28</strong><span>AVG SAISON</span></aside></div><p>Les meilleurs picks pour les matchs qu’il te reste cette semaine.</p></header>
    <div class="fa-context"><span id="fa-range"></span><span id="fa-coverage"></span></div>
    <div class="fa-notice" id="fa-notice"></div>
    <div class="fa-controls">
      <div class="fa-switch dashboard-periods" role="group" aria-label="Priorité de forme"><button type="button" class="btn ghost" data-fa-days="7" aria-pressed="true">Forme 7 j</button><button type="button" class="btn ghost" data-fa-days="14" aria-pressed="false">Forme 14 j</button></div>
      <label class="fa-check"><input type="checkbox" id="fa-today"> Joue ce soir</label>
      <label class="fa-search">Joueur ou équipe <input type="search" id="fa-search" placeholder="Rechercher…" autocomplete="off"></label>
      <label class="fa-select">Équipe <select id="fa-team"><option value="">Toutes</option></select></label>
    </div>
    <div class="fa-list-head"><h2>Les picks de la semaine</h2><span id="fa-count" aria-live="polite"></span></div>
    <ol class="fa-list" aria-label="Classement des candidats FA"></ol>
    <details class="fa-method"><summary>Comment le classement est calculé</summary><p>AVG calculé avec le barème du site, sur ses matchs joués en saison régulière. Il faut être à 28 ou moins avant arrondi. La projection combine la production récente avec la moyenne de saison, puis multiplie par les matchs restants de lundi à dimanche, heure de New York. En mode 7 jours, les matchs de cette période pèsent double par rapport aux 7 jours précédents. Le manque de recul ramène l’estimation vers l’AVG saison.</p><p>Les matchs déjà commencés et les forfaits confirmés pour un match sont exclus du total projeté. Un statut incertain ne vaut pas confirmation. Les projections supposent que le joueur joue les autres matchs. L’onglet ne sait pas qui est déjà pris dans ta ligue ESPN, ni si tu as un créneau libre.</p><div id="fa-sources"></div></details>
  </section>`;
  const $=s=>container.querySelector(s);
  const list=$('.fa-list'),search=$('#fa-search'), team=$('#fa-team'),today=$('#fa-today');
  function portrait(el){
    const p=listed.get(el.dataset.faAvatar);
    if(p&&avatar){const content=avatar(p);if(content)el.innerHTML=content;}
  }
  function renderList(){
    io?.disconnect();
    const selected=pool.candidates.filter(p=>(!search.value||norm(p.name+' '+p.team).includes(norm(search.value.trim())))&&(!team.value||p.team===team.value)&&(!today.checked||p.scheduled.some(g=>g.date===pool.week.today&&g.status!=='Out'))).slice(0,50);
    listed=new Map(selected.map(p=>[String(p.id),p]));
    $('#fa-count').textContent=words(selected.length,'candidat','candidats');
    list.innerHTML=selected.length?selected.map(p=>rowHTML(p,pool.week.today)).join(''):'<li class="fa-empty">'+(pool.totalGames?'Aucun joueur dans cette sélection.':'Aucun match restant dans le calendrier chargé.')+'</li>';
    if(themeRow)list.querySelectorAll('[data-fa-team]').forEach(row=>themeRow(row,row.dataset.faTeam));
    if(avatar&&'IntersectionObserver' in window){
      io=new IntersectionObserver(entries=>{for(const e of entries)if(e.isIntersecting){portrait(e.target);io.unobserve(e.target);}},{rootMargin:'220px'});
      list.querySelectorAll('[data-fa-avatar]').forEach(el=>io.observe(el));
    }else list.querySelectorAll('[data-fa-avatar]').forEach(portrait);
  }
  function renderPool(){
    pool=precomputed?.[days]??analyseFA(data,calendar,{days,weights,availability,now:now()});
    const prev=team.value;
    team.innerHTML='<option value="">Toutes</option>'+teamList(pool.candidates).map(code=>'<option>'+escape(code)+'</option>').join('');
    team.value=teamList(pool.candidates).includes(prev)?prev:'';
    $('#fa-range').textContent='Du '+displayDate(pool.week.start)+' au '+displayDate(pool.week.end)+' · heure NBA (ET)';
    $('#fa-coverage').textContent='Derniers matchs importés : '+displayDate(pool.latest);
    const missing=pool.missingRecent;
    const msg=missing?words(missing,'fiche récente manque','fiches récentes manquent')+'. Le classement peut bouger après import.':'Classement indicatif : la disponibilité dépend de ta ligue et des dernières annonces.';
    $('#fa-notice').innerHTML='<p>'+escape(msg)+'</p><p class="fa-source-line">'+(pool.injuryReport?'Blessures : bulletin NBA du '+escape(tsFmt.format(new Date(pool.injuryReport.publishedAt)))+' UTC · statuts partiels.':'Blessures : aucun bulletin frais chargé ; forfaits non déduits automatiquement.')+'</p>';
    $('#fa-sources').innerHTML=[link(pool.calendarSource,'Calendrier NBA'),link(pool.injuryReport?.source,'Bulletin officiel des blessures')].filter(Boolean).join(' · ');
    container.querySelectorAll('[data-fa-days]').forEach(b=>b.setAttribute('aria-pressed',String(Number(b.dataset.faDays)===days)));
    renderList();
  }
  container.querySelectorAll('[data-fa-days]').forEach(b=>b.addEventListener('click',()=>{days=Number(b.dataset.faDays);onDays?.(days);renderPool();}));
  for(const el of [search,team,today])el.addEventListener(el===search?'input':'change',renderList);
  list.addEventListener('click',event=>{const btn=event.target.closest('[data-fa-player]');if(btn)onPlayer?.(listed.get(btn.dataset.faPlayer),btn);});
  renderPool();
  return {refresh:renderPool,destroy:()=>io?.disconnect()};
}

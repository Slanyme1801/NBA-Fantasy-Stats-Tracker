/* Adds forme actuelle and trades to the original profiles and season charts. */
const C=window.FantasyCore, currentData=window.CurrentLoad.data;
const esc=value=>String(value??'').replace(/[&<>"']/g,x=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[x]));
const sign=value=>value===null?'—':`${value>0?'+':''}${fmt(value,2)}`;
const displayDate=value=>value&&Number.isFinite(Date.parse(value))?new Date(value).toISOString().replace('T',' ').replace('.000Z',' UTC'):'Non renseigné';
const partialCoverage=d=>d.scope?.completeSeason===false||/highlightly/i.test(d.provider||'');
function refreshScheduleLabel(d){
  const schedule=d.refreshSchedule;
  return schedule?.configured===true&&schedule?.verified===true&&typeof schedule.description==='string'&&schedule.description.trim()?`Actualisation automatique des données : ${uiFr(schedule.description)}`:'Aucune actualisation automatique configurée.';
}
function coverageDetails(d){
  const partial=partialCoverage(d), intervals=Array.isArray(d.coverage)?d.coverage:[];
  const dates=[...new Set((intervals.length?intervals:[d.scope]).filter(Boolean).map(c=>c.startDate&&c.endDate?`${c.startDate} au ${c.endDate}`:null).filter(Boolean))];
  const fetched=intervals.flatMap(c=>Array.isArray(c.requests)?c.requests:[]).map(r=>r.fetchedAt).filter(t=>typeof t==='string'&&Number.isFinite(Date.parse(t))).sort((a,b)=>Date.parse(a)-Date.parse(b));
  const sourceDates=fetched.length?`${displayDate(fetched[0])}${Date.parse(fetched[0])!==Date.parse(fetched.at(-1))?` au ${displayDate(fetched.at(-1))}`:''}`:'Non renseigné';
  const playerCount=new Set(d.lines.map(r=>C.playerKeyFor(r))).size;
  const finished=d.games.filter(g=>g.status==='finished'),boxed=finished.filter(g=>g.statsState==='available').length;
  const unmapped=d.games.filter(g=>g.refreshIssue?.code==='unmapped-players'),preserved=unmapped.filter(g=>g.refreshIssue.preservedPreviousBoxScore).length;
  const gaps=unmapped.length?`<br>${unmapped.length} feuilles de match différées attendent leur import par identifiant fournisseur ; ${preserved} conservent une ancienne feuille vérifiée. La liaison NBA n’est pas nécessaire pour importer les statistiques.`:'';
  const pendingLinks=d.lines.filter(r=>C.playerKeyFor(r)?.startsWith('highlightly:')&&!Number.isSafeInteger(r.nbaId)).length;
  const links=pendingLinks?`<br>${pendingLinks} lignes de joueur attendent une liaison à l’historique NBA ; les statistiques disponibles sont incluses. Cela ne modifie pas la couverture des matchs.`:'';
  return `${partial?'Échantillon partiel : ni la saison ni toute la ligue ne sont couvertes. ':''}<strong>${boxed} sur ${finished.length} matchs terminés importés disposent d’une feuille de statistiques.</strong> ${d.games.length} matchs importés · ${playerCount} joueurs avec des statistiques importées · ${d.lines.length} lignes de statistiques individuelles. Dates des requêtes couvertes : ${esc(dates.join('; ')||'Non renseigné')} (${esc(d.scope?.timeZone||'fuseau horaire non renseigné')}).<br>Source récupérée : ${esc(sourceDates)}. Données normalisées : ${esc(displayDate(d.updatedAt))}.<br>${esc(refreshScheduleLabel(d))}${gaps}${links}${d.minutesPrecision==='rounded-whole-minute'?'<br>Les minutes sont approximatives (arrondi du fournisseur à la minute).':''}`;
}
const periodOptions=(historical=true)=>`<option value="season">2026–27 · ${partialCoverage(currentData)?'échantillon importé':'saison'}</option><option value="7">7 derniers jours calendaires</option><option value="14">14 derniers jours calendaires</option><option value="30">30 derniers jours calendaires</option>${historical?window.__DATASET.seasons.slice().reverse().map(s=>`<option value="${s}">${s} · historique</option>`).join(''):''}`;
const periodConfig=value=>({days:['7','14','30'].includes(value)?Number(value):null,weights:META.scoring});
const periodLabel=value=>{
  if(window.__DATASET.seasons.includes(value))return `${value} · historique`;
  const p=C.bounds(periodConfig(value).days);
  return `${p.start?`${p.start} au ${p.end}`:`2026–27 au ${p.end}`} · UTC`;
};
const scoreLabel=()=>uiFr(C.scoringName(META.scoring));
function collectionNotice(d){
  const h=C.collectionFreshness(d),day=h.inventoryDay||'non renseigné';
  const text=h.state==='stale'?'Collecte ancienne ou non vérifiable. Les chiffres téléchargés peuvent être dépassés, même avec une connexion Internet.':h.state==='incomplete'?'Collecte récente, mais couverture incomplète ou anomalies à contrôler.':'Inventaire récent et aucune anomalie de couverture signalée dans le périmètre contrôlé.';
  return `<p class="small ${h.state==='current'?'':'stale'}" role="status">${esc(text)} Dernier inventaire : ${esc(day)} (UTC). Une collecte reste attendue chaque jour ; seuil de contrôle à 16 h UTC. Cela ne garantit pas les matchs absents du fournisseur.</p>`;
}
function statusPanel(compact=false){
  const load=window.CurrentLoad, d=load.data, unknown=d.games.filter(g=>g.type==='unknown').length;
  const title=d.connection==='not-connected'?'Saison 2026–27 non connectée':partialCoverage(d)?'Échantillon partiel 2026–27':`${d.lines.length} lignes de statistiques individuelles`;
  return `<section class="connection ${load.state==='cached'?'stale':''}" aria-label="État des données"><div><span class="eyebrow">DONNÉES 2026–27</span><h3>${title}</h3><p>${load.state==='cached'?'Dernières données vérifiées utilisées. Échec de l’actualisation ; les chiffres peuvent être anciens.':load.state==='unavailable'?'Impossible de charger les données actuelles. Les statistiques historiques restent disponibles.':d.connection==='not-connected'?'Données de la saison actuelle en attente. Les statistiques apparaîtront après un import vérifié de saison régulière.':'Calculé à partir des statistiques brutes importées.'}</p><p class="small">${coverageDetails(d)}<br>${unknown} matchs importés non classifiés exclus<br>Postes ESPN : ${d.positions.entries.length} joueurs vérifiés · import du ${displayDate(d.positions.importedAt)}</p></div>${compact?'':`<button class="btn ghost" onclick="go('data')">Données et barème</button>`}</section>`;
}
let activePage='home',routeGeneration=0;
let faMount,faOpening,faDays=7,faContext;
const faFetch=async path=>{
  const response=await fetch(new URL(path,document.baseURI),{signal:AbortSignal.timeout(7000)});
  if(!response.ok)throw new Error('Données FA indisponibles');
  return response.json();
};
function closeFA(){faMount?.destroy();faMount=null;}
function showFA(generation){
  const view=el('view');view.innerHTML='<p role="status">Chargement du calendrier FA…</p>';
  if(!el('fa-styles')){const css=document.createElement('link');css.id='fa-styles';css.rel='stylesheet';css.href='./assets/fa.css';document.head.append(css);}
  // No network or compute cost on other pages; reset failures for a local retry.
  faContext??=Promise.all([import('./fa-view.mjs'),faFetch('./assets/fa-calendar.json'),faFetch('./data/fa-availability.json').catch(()=>null)]).catch(error=>{faContext=null;throw error;});
  return faContext.then(([fa,calendar,availability])=>{
    if(activePage!=='fa'||routeGeneration!==generation)return;
    faMount=fa.mountFA(view,{data:currentData,calendar,availability,weights:META.scoring,initialDays:faDays,onDays:d=>faDays=d,
      themeRow:(row,team)=>window.Courtside.color(row,team),
      avatar:p=>{const head=window.Courtside.tradeAvatar({player_id:p.id,full_name:p.name});return head.includes('<svg')?head:window.PlayerPhotos?.portrait(p.nbaId)||head;},
      onPlayer:p=>{if(p)openPlayer(p.id);}});
  }).catch(()=>{
    if(activePage!=='fa'||routeGeneration!==generation)return;
    view.innerHTML='<section class="panel"><h2>Calendrier FA indisponible</h2><p>Le reste du Tracker est accessible.</p><button class="btn" type="button">Réessayer</button></section>';
    view.querySelector('button').onclick=()=>go('fa');
  });
}
window.openTrackerFA=()=>go('fa');
const previousGo=go;
go=function(page){setProfileTheme(null);closeFA();activePage=page;routeGeneration++;if(page==='trades')renderTrades();else if(page==='fa')faOpening=showFA(routeGeneration);else previousGo(page);['home','board','fa','compare','trades','data'].forEach(p=>el('tab-'+p)?.classList.toggle('active',p===page));};
const previousHome=renderHome;
renderHome=function(){previousHome();el('mainSearch').setAttribute('aria-label','Rechercher des joueurs NBA');const hero=el('view').querySelector('.hero');hero.insertAdjacentHTML('beforeend',`<div class="hero-actions"><button class="btn" onclick="go('trades')">Évaluer un trade</button><button class="btn ghost" onclick="go('board')">Explorer les classements</button></div>`);};
const previousFooter=metaFooter;
metaFooter=function(){return `<div class="scoring-badge">${scoreLabel()} · <button class="text-button" onclick="go('data')">Données et barème</button></div>`;};
const previousPlayer=renderPlayer;
openPlayer=async function(id){
  id=canonicalPlayerId(id);if(id===null)return;setProfileTheme(null);closeFA();
  const generation=++routeGeneration;activePage='player';['home','board','fa','compare','trades','data'].forEach(p=>el('tab-'+p)?.classList.remove('active'));el('view').innerHTML='<p role="status">Chargement du joueur…</p>';
  const player=await api(playerPath(id));if(generation!==routeGeneration)return;CURRENT=player;sortState={key:'season',dir:'asc'};renderPlayer();window.scrollTo(0,0);
};
// Club palettes verified on the NBA player pages on 2026-11-12.
function profileThemeFor(id){
  const key=String(id);
  if(key==='2544')return {edition:'goat',club:''};
  const clubs={'203110':'gsw','203081':'por','1626164':'phx','1628369':'bos','201939':'gsw','203999':'den','203954':'phi','1628983':'okc'};
  if(['201939','203999','203954','1628983'].includes(key))return {edition:'dual',club:clubs[key]};
  if(['203110','203081','1626164','1628369'].includes(key))return {edition:'legend',club:clubs[key]};
  if(['201142','201935','203507','201566','201565'].includes(key))return {edition:'mvp',club:''};
  return {edition:'',club:''};
}
function setProfileTheme(id){
  const theme=profileThemeFor(id);
  // Empty attributes clear every prior theme on navigation and while profiles load.
  document.body?.setAttribute?.('data-profile-edition',theme.edition);
  document.body?.setAttribute?.('data-profile-club',theme.club);
  document.body?.setAttribute?.('data-profile-motion','playing');
  document.body?.setAttribute?.('data-profile-minimal',String(String(id)==='1630166'));
}
function profileNicknameFor(id){
  const key=String(id);
  if(key==='2544'){
    const variants=[
      ['LeSunshine','Mon soleil, même en mode sombre. ☀️'],
      ['LePookieBear','Mon pookie, ma franchise, ma raison d’ouvrir les stats. 🥹'],
      ['LeGOAT','Le débat ? Quel débat, mon roi ? 🐐'],
      ['LeBonBon','Le sucre de mes nuits NBA. 🍬'],
      ['El Bron','El Bron, mi amor. Le reste peut attendre. ❤️'],
      ['King James','Mon roi, prends aussi les clés du site. 👑'],
      ['The Chosen One','L’élu. Et moi, son fan le moins objectif.'],
      ['Bron-Bron','Un seul Bron ne suffisait pas à mon cœur.'],
      ['LBJ','Trois lettres, toute ma personnalité.'],
      ['Captain LeMerica','Sauve le monde après, mon roster d’abord. 🫡']
    ];
    if(!profileNicknameFor.current){
      let last=profileNicknameFor.last;
      let storage;
      for(const kind of ['localStorage','sessionStorage']){
        try{const candidate=kind==='localStorage'?localStorage:sessionStorage;const saved=candidate.getItem('nba-lebron-nickname-v1');candidate.setItem('nba-lebron-nickname-v1',saved??'');storage=candidate;if(saved!==null&&/^\d+$/.test(saved)){const index=Number(saved);if(index>=0&&index<variants.length)last=index;}break;}catch{}
      }
      const next=Number.isInteger(last)?(last+1)%variants.length:0;
      profileNicknameFor.last=next;profileNicknameFor.current=variants[next];
      try{storage?.setItem('nba-lebron-nickname-v1',String(next));}catch{}
    }
    return profileNicknameFor.current;
  }
  return {
    '201939':['Chef Curry','Le Chef cuisine, ta défense fait la vaisselle.'],
    '203999':['Joker','J’ai revu la passe trois fois. Toujours rien compris.'],
    '203954':['The Process','Trust the Process. Même mon Excel y croit.'],
    '1628983':['SGA','Le calme est suspect. Le défenseur aussi l’a remarqué.'],
    '203110':['Dray','Le débat continue, même après le buzzer.'],
    '203081':['Dame Time','Ma montre affiche uniquement Dame Time.'],
    '1626164':['Book','J’ouvre le Book, je saute le chapitre défense.'],
    '1628369':['JT','JT dans le roster, Boston dans les commentaires.'],
    '201142':['Slim Reaper','Le contest était beau. Le panier aussi.'],
    '201935':['The Beard','Encore un step-back et il sort de mon écran.'],
    '203507':['Greek Freak','Le GPS avait dit de contourner la défense.'],
    '201566':['The Brodie','Le mode économie d’énergie n’a jamais été installé.'],
    '201565':['D-Rose','D-Rose dans les highlights, moi dans mes sentiments. 🌹']
  }[key]||null;
}
function setProfileDisplayName(identity,nickname){
  const heading=identity.querySelector('h2');
  if(!heading||!nickname)return;
  const officialName=heading.textContent;
  heading.textContent=nickname[0];
  heading.insertAdjacentHTML('afterend',`<p class="profile-official-name">${esc(officialName)}</p>`);
}
function playGoatUserClip(head){
  if(typeof window==='undefined'||typeof window.matchMedia!=='function')return;
  if(window.matchMedia?.('(prefers-reduced-motion: reduce)').matches||navigator.connection?.saveData)return;
  const portrait=head.querySelector('.profile-portrait');
  if(!portrait)return;
  const image=document.createElement('img');
  image.className='goat-user-clip';image.alt='';image.setAttribute('aria-hidden','true');
  image.width=320;image.height=376;
  image.onload=()=>{
    if(!portrait.isConnected)return;
    portrait.classList.add('goat-user-clip-playing');
    setTimeout(()=>{portrait.classList.remove('goat-user-clip-playing');image.remove();},9300);
  };
  image.onerror=()=>{portrait.classList.remove('goat-user-clip-playing');image.remove();};
  image.setAttribute('src','./assets/lebron-entrance.webp');
  portrait.append(image);
}
function decorateGoatProfile(head,id){
  if(String(id)!=='2544')return;
  head.classList.toggle('goat-profile',true);
  const identity=head.querySelector('.profile-identity');
  identity.insertAdjacentHTML('afterbegin','<div class="goat-kicker"><span aria-hidden="true">♛</span> LE KING · ÉDITION GOAT</div>');
  const nickname=profileNicknameFor(id);
  setProfileDisplayName(identity,nickname);
  identity.insertAdjacentHTML('beforeend',`<p class="goat-tagline">${nickname[1]}</p><div class="goat-seal"><span aria-hidden="true">✦</span> Aura : légendaire <span aria-hidden="true">✦</span></div><p class="goat-disclaimer">Le traitement royal est offert. Aucun bonus dans le barème.</p>`);
  head.querySelector('.profile-portrait').insertAdjacentHTML('beforeend','<span class="goat-crown" aria-hidden="true">♛</span>');
  const introRoute=typeof routeGeneration==='number'?routeGeneration:0;
  if(decorateGoatProfile.introRoute!==introRoute){
    playGoatUserClip(head);
  head.insertAdjacentHTML('afterbegin','<div class="goat-love-intro" aria-hidden="true"><span class="goat-intro-orbit"></span><span class="goat-intro-heart">♡</span><span class="goat-intro-word">OH, LE BRON.</span><span class="goat-intro-sub">notre petit rayon de soleil</span><i></i><i></i><i></i></div>');
    decorateGoatProfile.introRoute=introRoute;
  }
}
// Editorial selections requested by the owner, not a live award or retirement feed.
function decorateEditionProfile(head,id){
  const key=String(id);
  const dual=['201939','203999','203954','1628983'];
  const legends=['203110','203081','1626164','1628369'];
  const mvps=['201142','201935','203507','201566','201565'];
  const edition=dual.includes(key)?'dual':legends.includes(key)?'legend':mvps.includes(key)?'mvp':null;
  if(!edition)return;
  const copy={
    mvp:{label:'ÉDITION MVP',symbol:'✦',line:'Le talent fait le spectacle. Les chiffres font le reste.',seal:'Le niveau au-dessus'},
    legend:{label:'ÉDITION LÉGENDE',symbol:'★',line:'Le style reste. Les stats racontent.',seal:'Une signature à part'},
    dual:{label:'MVP × LÉGENDE',symbol:'✧',line:'Deux statuts. Une seule fiche. Double dose d’aura.',seal:'DOUBLE ÉDITION'}
  }[edition];
  head.classList.toggle('edition-profile',true);
  head.classList.toggle('edition-'+edition,true);
  const identity=head.querySelector('.profile-identity');
  identity.insertAdjacentHTML('afterbegin',`<div class="edition-kicker"><span aria-hidden="true">${copy.symbol}</span> ${copy.label}</div>`);
  const nickname=profileNicknameFor(id);
  setProfileDisplayName(identity,nickname);
  identity.insertAdjacentHTML('beforeend',`<p class="edition-tagline">${nickname[1]}</p><span class="edition-seal">${copy.seal}</span><p class="edition-note">Sélection éditoriale du site · barème fantasy inchangé.</p>`);
  head.querySelector('.profile-portrait').insertAdjacentHTML('beforeend',`<span class="edition-emblem" aria-hidden="true">${copy.symbol}</span>`);
}
function toggleProfileMotion(button){
  const paused=button.getAttribute('aria-pressed')!=='true';
  button.setAttribute('aria-pressed',String(paused));
  button.textContent=paused?'Relancer les effets':'Mode calme';
  document.body.setAttribute('data-profile-motion',paused?'paused':'playing');
}
function clubWatermarkMarkup(edition,club){
  const logos={gsw:'gsw',por:'por',phx:'phx',bos:'bos',den:'den',phi:'phi',okc:'okc'};
  if(!['legend','dual'].includes(edition)||!Object.hasOwn(logos,club))return '';
  return `<img class="club-watermark" src="assets/club-logos/${logos[club]}.svg" alt="" aria-hidden="true" draggable="false" decoding="async">`;
}
function decorateProfileExperience(head,id){
  const {edition,club}=profileThemeFor(id);if(!edition)return;
  const names={gsw:'GOLDEN STATE',por:'PORTLAND',phx:'PHOENIX',bos:'BOSTON',den:'DENVER',phi:'PHILADELPHIE',okc:'OKLAHOMA CITY'};
  const words={goat:['LE TRÔNE','Une seule couronne.','LeBron n’entre pas dans le cadre. Le cadre s’adapte.'],mvp:['LE TROPHÉE','Le niveau au-dessus.','Une vitrine pour le talent. Un dossier pour les chiffres.'],legend:['LA SIGNATURE',names[club]||'LE CLUB','Une identité. Des couleurs. Une empreinte.'],dual:['LA CONVERGENCE','Deux dimensions.','L’aura du club rencontre l’éclat du trophée.']}[edition];
  const emblem=edition==='goat'?'<path d="M15 62 8 25l24 17L50 9l18 33 24-17-7 37Z"/><path d="M18 73h64v12H18z"/>':'<path d="M30 12h40v24c0 18-9 27-20 27s-20-9-20-27Z"/><path d="M30 20H12v12c0 16 15 20 23 20M70 20h18v12c0 16-15 20-23 20" fill="none" stroke="currentColor" stroke-width="6"/><path d="M45 60h10v15h17v12H28V75h17Z"/>';
  head.insertAdjacentHTML('afterbegin',`<div class="experience-scenery" aria-hidden="true">${clubWatermarkMarkup(edition,club)}<div class="experience-arch"></div><div class="experience-beam beam-left"></div><div class="experience-beam beam-right"></div><div class="experience-orbit orbit-one"></div><div class="experience-orbit orbit-two"></div><div class="experience-floor"></div><div class="experience-curtain curtain-left"></div><div class="experience-curtain curtain-right"></div><span class="experience-giant">${edition==='goat'?'KING':edition==='legend'?(club||'LEG').toUpperCase():edition==='dual'?'×':'MVP'}</span>${Array.from({length:9},(_,i)=>`<i class="experience-dust" style="--particle:${i}"></i>`).join('')}<svg class="experience-trophy" viewBox="0 0 100 100" fill="currentColor">${emblem}</svg></div>`);
  head.querySelector('.profile-identity').insertAdjacentHTML('afterbegin',`<p class="experience-overline">${words[0]}</p><p class="experience-title">${words[1]}</p>`);
  head.insertAdjacentHTML('beforeend',`<div class="experience-caption"><span>${words[2]}</span><span class="experience-serial">${edition==='goat'?'01 / 01 · LE GOAT':edition==='dual'?'MVP × LÉGENDE':edition==='mvp'?'COLLECTION MVP':'COLLECTION LÉGENDES'}</span></div>`);
  head.insertAdjacentHTML('afterend',`<nav class="experience-chapters" aria-label="Chapitres de la fiche"><a href="#currentProfile"><small>01</small> Le présent</a><a href="#profileArchives"><small>02</small> Les archives</a><span class="experience-editorial">Présentation éditoriale · statistiques inchangées</span>${edition!=='legend'?'<button type="button" class="experience-motion" aria-pressed="false" onclick="toggleProfileMotion(this)">Mode calme</button>':''}</nav>`);
  const archive=el('view').querySelector(':scope > .cards:not(.compact-cards)');if(archive)archive.id='profileArchives';
}
// Small ordinary-profile accents; prefer the last verified game, then an official active-roster snapshot.
function ordinaryClubBadge(player){
  const roster=typeof window!=='undefined'?window.CurrentRoster?.clubFor(player):null;
  const hasGame=player.team_basis==='latest-verified-import';
  // The snapshot only has day precision: a same-day/newer game stays preferred.
  // A strictly newer official roster supersedes a pre-transfer game for this logo only.
  const gameTime=Date.parse(player.team_as_of),rosterTime=Date.parse(roster?.verifiedAt);
  const rosterIsNewer=Number.isFinite(gameTime)&&Number.isFinite(rosterTime)&&rosterTime>gameTime;
  const fromGame=hasGame&&!(roster&&rosterIsNewer);
  if(!fromGame&&!roster)return '';
  const aliases={GS:'GSW',GSW:'GSW',NY:'NYK',NYK:'NYK',NO:'NOP',NOR:'NOP',NOP:'NOP',SA:'SAS',SAS:'SAS',PHO:'PHX',PHX:'PHX',UTAH:'UTA',UTA:'UTA',WSH:'WAS',WAS:'WAS',BRK:'BKN',BKN:'BKN'};
  const raw=String(fromGame?player.last_team:roster.club).toUpperCase(),club=aliases[raw]||raw;
  const ids={ATL:1610612737,BOS:1610612738,CLE:1610612739,NOP:1610612740,CHI:1610612741,DAL:1610612742,DEN:1610612743,GSW:1610612744,HOU:1610612745,LAC:1610612746,LAL:1610612747,MIA:1610612748,MIL:1610612749,MIN:1610612750,BKN:1610612751,NYK:1610612752,ORL:1610612753,IND:1610612754,PHI:1610612755,PHX:1610612756,POR:1610612757,SAC:1610612758,SAS:1610612759,OKC:1610612760,TOR:1610612761,UTA:1610612762,MEM:1610612763,WAS:1610612764,DET:1610612765,CHA:1610612766};
  if(!Object.hasOwn(ids,club))return '';
  const local=['GSW','POR','PHX','BOS','DEN','PHI','OKC'].includes(club);
  const source=local?`assets/club-logos/${club.toLowerCase()}.svg`:`https://cdn.nba.com/logos/nba/${ids[club]}/primary/L/logo.svg`;
  const description=fromGame?'équipe du dernier match disponible':`effectif NBA vérifié le ${roster.verifiedAt}`;
  const tooltip=fromGame?`${club} · équipe du dernier match disponible, pas une confirmation de l’effectif actuel`:`${club} · effectif NBA ${C.SEASON}, vérifié le ${roster.verifiedAt} · ${roster.source}`;
  return `<img class="ordinary-club-badge" src="${source}" alt="${esc(club)} — ${esc(description)}" title="${esc(tooltip)}" width="32" height="32" decoding="async" referrerpolicy="no-referrer" onerror="this.hidden=true">`;
}
function decorateOrdinaryProfile(head,player){
  if(profileThemeFor(player.player_id).edition||String(player.player_id)==='1630166')return;
  head.classList.add('ordinary-profile');
  head.querySelector('.sub')?.insertAdjacentHTML('beforeend',ordinaryClubBadge(player));
}
renderPlayer=function(){
  setProfileTheme(CURRENT.player_id);
  if(renderMinimalAvdija(CURRENT.player_id))return;
  previousPlayer();const head=el('view').querySelector('.player-head');head.innerHTML=`<div class="profile-identity">${head.innerHTML}</div>`;head.insertAdjacentHTML('afterbegin',`<div class="profile-portrait">${window.PlayerPhotos?.portrait(window.Courtside?.artId(CURRENT)??CURRENT.player_id,{className:'profile-photo'})||''}<span class="avatar" aria-hidden="true">${esc(CURRENT.full_name.split(' ').map(s=>s[0]).slice(0,2).join(''))}</span></div>`);
  decorateOrdinaryProfile(head,CURRENT);
  decorateGoatProfile(head,CURRENT.player_id);
  decorateEditionProfile(head,CURRENT.player_id);
  head.insertAdjacentHTML('afterend','<div id="currentProfile"></div>');renderCurrentProfile();
  decorateProfileExperience(head,CURRENT.player_id);
  window.Courtside?.profile(head);
};
function renderMinimalAvdija(id){
  if(String(id)!=='1630166')return false;
  const a=C.aggregate(currentData,id,{weights:META.scoring});
  const available=a.gp>0&&typeof a.fptsPerGame==='number'&&Number.isFinite(a.fptsPerGame);
  el('view').innerHTML=`<section class="minimal-player"><button type="button" class="minimal-back" onclick="go('home')" aria-label="Retour à l’accueil">← Accueil</button><h1>Voldemort</h1><p class="minimal-average-label">AVG actuel</p><p class="minimal-average">${available?fmt(a.fptsPerGame):'Indisponible'}</p></section>`;
  return true;
}
function aggregateTable(a){
  const keys=['pts','fgm','fga','fg3m','fg3a','ftm','fta','reb','ast','stl','blk','tov'];
  return `<div class="scroll" tabindex="0" aria-label="Moyennes de l’échantillon importé et totaux bruts"><table><thead><tr><th>2026–27${partialCoverage(currentData)?' échantillon':''}</th>${keys.map(k=>`<th>${k.toUpperCase()}</th>`).join('')}<th>FPTS</th></tr></thead><tbody><tr><td>Moyenne / match</td>${keys.map(k=>`<td>${fmt(a.averages[k])}</td>`).join('')}<td class="fpts">${fmt(a.fptsPerGame)}</td></tr><tr><td>Totaux bruts · ${a.gp} GP</td>${keys.map(k=>`<td>${a.totals?fmt(a.totals[k],0):'—'}</td>`).join('')}<td>${fmt(a.totalFpts)}</td></tr></tbody></table></div><p class="small muted">FG ${fmt(a.percentages.fg)}% · 3PT ${fmt(a.percentages.three)}% · FT ${fmt(a.percentages.ft)}% · pourcentages calculés sur les tirs cumulés réussis/tentés ; — signifie indisponible ou aucune tentative.</p>`;
}
function recentGameChart(id){
  const all=window.FantasyDashboard.playerGameSeries(currentData,id,{weights:META.scoring});
  const points=all.slice(-20);
  if(!points.length)return '<section class="panel"><h3>Match après match</h3><p class="muted">Aucun match complet disponible pour tracer une courbe. Les données absentes ne valent pas zéro.</p></section>';
  const W=680,H=160,L=48,R=16,T=20,B=32;
  const graph=(key,label,color)=>{
    const values=points.map(p=>p[key]),min=Math.min(0,...values),max=Math.max(1,...values),span=max-min||1;
    const x=i=>L+(points.length===1?.5:i/(points.length-1))*(W-L-R),y=v=>T+(max-v)/span*(H-T-B);
    const ticks=[min,(min+max)/2,max].map(v=>`<line x1="${L}" x2="${W-R}" y1="${y(v)}" y2="${y(v)}" stroke="var(--line)"/><text x="${L-8}" y="${y(v)+4}" text-anchor="end" fill="var(--ink-dim)" font-size="11">${fmt(v,0)}</text>`).join('');
    const path=points.map((p,i)=>`${x(i)},${y(p[key])}`).join(' ');
    return `<div class="recent-game-plot"><h4>${label}</h4><svg viewBox="0 0 ${W} ${H}" role="img" aria-label="${label} pour les ${points.length} derniers matchs importés ; valeurs dans le tableau ci-dessous"><title>${label} par match importé</title>${ticks}${points.length>1?`<polyline fill="none" stroke="${color}" stroke-width="2.5" points="${path}"/>`:''}${points.map((p,i)=>`<circle cx="${x(i)}" cy="${y(p[key])}" r="4" fill="${color}"><title>${esc(p.date.slice(0,10))} contre ${esc(p.opponent)} : ${fmt(p[key])} ${label}</title></circle>`).join('')}<text x="${L}" y="${H-7}" fill="var(--ink-dim)" font-size="11">${points[0].date.slice(0,10)}</text><text x="${W-R}" y="${H-7}" text-anchor="end" fill="var(--ink-dim)" font-size="11">${points.at(-1).date.slice(0,10)}</text></svg></div>`;
  };
  return `<section class="panel recent-games"><h3>Match après match</h3><p class="small muted">${points.length} derniers matchs complets importés${all.length>20?' (sur '+all.length+')':''}. Points fantasy et minutes jouées.</p><div class="recent-game-plots">${graph('fpts','Points fantasy','#17408b')}${graph('minutes','Minutes jouées','#c8102e')}</div><details><summary>Valeurs de la courbe</summary><div class="scroll" tabindex="0" aria-label="Valeurs des derniers matchs"><table><thead><tr><th>Date UTC</th><th>Adversaire</th><th>Points fantasy</th><th>Minutes ≈</th></tr></thead><tbody>${points.map(p=>`<tr><td>${p.date.slice(0,10)}</td><td>${esc(p.opponent)}</td><td>${fmt(p.fpts)}</td><td>${fmt(p.minutes)}</td></tr>`).join('')}</tbody></table></div></details></section>`;
}
function renderCurrentProfile(){
  const id=CURRENT.player_id,season=C.aggregate(currentData,id,{weights:META.scoring}),samples=[7,14,30].map(days=>C.aggregate(currentData,id,{days,weights:META.scoring}));
  const games=new Map(currentData.games.map(g=>[g.id,g])),lines=currentData.lines.filter(r=>window.PlayerIdentity.matches(r,id)).sort((a,b)=>games.get(b.gameId).start.localeCompare(games.get(a.gameId).start));
  el('currentProfile').innerHTML=`<section class="panel"><div class="section-title"><h3>2026–27 · forme actuelle</h3><span class="badge">${scoreLabel()}</span></div><p class="small muted">Saison 2026–27 · matchs disponibles</p>
    <div class="cards compact-cards">${[season,...samples].map((a,i)=>`<div class="card ${i===0?'hero-stat':''}"><div class="label">${i===0?(partialCoverage(currentData)?'Moyenne de l’échantillon':'Moyenne de saison'):`${a.period.days} jours calendaires`}</div><div class="value">${fmt(a.fptsPerGame)}</div><div class="small muted">${a.gp} matchs joués</div>${i?`<div class="small muted">${a.period.start} – ${a.period.end} UTC</div>`:''}</div>`).join('')}</div>
    ${!season.gp?`<p class="empty">${currentData.connection==='not-connected'?'Aucune donnée de match connectée.':'Aucune ligne de match complète et admissible pour ce joueur.'}</p>`:''}${aggregateTable(season)}
    <details><summary>Comparer la moyenne actuelle aux saisons historiques</summary><div class="scroll"><table class="compact-table"><thead><tr><th>Saison</th><th>Matchs historiques</th><th>FPTS/M historiques</th><th>Actuel moins historique</th></tr></thead><tbody>${CURRENT.seasons.filter(s=>s.season!==C.SEASON).map(s=>`<tr><td>${s.season}</td><td>${s.played?s.gp:'—'}</td><td>${s.played?fmt(s.fpts_per_game):'—'}</td><td>${s.played&&season.gp?sign(season.fptsPerGame-s.fpts_per_game):'—'}</td></tr>`).join('')}</tbody></table></div></details>
    <details><summary>Historique des matchs · ${lines.length} enregistrements</summary>${lines.length?`<div class="scroll"><table><thead><tr><th>Date UTC</th><th>Équipe / adversaire</th><th>Type / statut</th><th>Participation</th><th>MIN${currentData.minutesPrecision==='rounded-whole-minute'?' ≈':''}</th><th>PTS</th><th>REB</th><th>AST</th><th>3PM</th><th>3PA</th><th>FGM</th><th>FGA</th><th>FTM</th><th>FTA</th><th>STL</th><th>BLK</th><th>TO</th><th>FPTS</th></tr></thead><tbody>${lines.map(r=>{const g=games.get(r.gameId),home=r.teamId===g.home.id;return `<tr><td>${g.start.slice(0,10)}</td><td>${esc(home?g.home.code:g.away.code)} ${home?'vs':'@'} ${esc(home?g.away.code:g.home.code)}</td><td>${esc(({regular:'Saison régulière',preseason:'Présaison',playoffs:'Séries éliminatoires',unknown:'Non classifié'})[g.type]||g.type)} / ${esc(({finished:'Terminé',scheduled:'Programmé',live:'En cours',postponed:'Reporté',cancelled:'Annulé'})[g.status]||g.status)}</td><td title="${esc(r.comment)}">${r.participation==='dnp'?'DNP':r.participation==='missing'?'Données manquantes':'A joué'}</td><td>${r.seconds===null?'—':`${currentData.minutesPrecision==='rounded-whole-minute'?'≈ ':''}${fmt(r.seconds/60)}`}</td><td>${fmt(r.stats?.pts,0)}</td><td>${fmt(r.stats?.reb,0)}</td><td>${fmt(r.stats?.ast,0)}</td>${["fg3m","fg3a","fgm","fga","ftm","fta","stl","blk","tov"].map(k=>`<td>${fmt(r.stats?.[k],0)}</td>`).join("")}<td class="fpts">${fmt(C.fantasyPoints(r.stats,META.scoring))}</td></tr>`;}).join('')}</tbody></table></div>`:'<p class="muted">Aucun match importé. Cela ne permet pas de savoir si un match était prévu pour ce joueur.</p>'}</details></section>
    ${recentGameChart(id)}<section class="panel"><h3>Trouver des joueurs similaires</h3><div class="filters"><label>Période<select id="similarPeriod">${periodOptions(false)}</select></label><label>Comparer selon<select id="similarMode"><option value="both">Poste ESPN et moyenne proche</option><option value="positions">Poste ESPN compatible</option><option value="fpts">Moyenne fantasy proche</option></select></label><label>Écart maximal de moyenne<input id="similarTolerance" type="number" min="0" value="5" step="0.5"></label><label>Matchs complets minimum<input id="similarMin" type="number" min="1" value="3"></label></div><div id="similarResults"></div></section>`;
  ['similarPeriod','similarMode','similarTolerance','similarMin'].forEach(id=>el(id).onchange=renderSimilar);renderSimilar();
}
function renderSimilar(){
  try{const period=el('similarPeriod').value,result=C.similarPlayers(currentData,CURRENT.player_id,{...periodConfig(period),mode:el('similarMode').value,tolerance:Number(el('similarTolerance').value),minGames:Number(el('similarMin').value)});
    el('similarResults').innerHTML=`<p class="small muted">${periodLabel(period)} · ${scoreLabel()} · référence : ${result.base.gp} GP, ${fmt(result.base.fptsPerGame)} Moy.</p>${result.results.length?`<div class="similar-grid">${result.results.map(p=>`<button class="similar-player" onclick="openPlayer(${playerArg(C.playerIdFor(p))})"><b>${esc(p.name)}</b><span>${p.eligibility?esc(p.eligibility.positions.join('/')):'ESPN non importé'}</span><strong>${fmt(p.stats.fptsPerGame)} Moy. <small>· ${p.stats.gp} GP</small></strong><span>Écart ${fmt(p.gap)} · ${p.stats.dnp} DNP · ${p.stats.missing} manquants</span></button>`).join('')}</div>`:`<p class="empty">${esc(uiFr(result.reason))}</p>`}`;
  }catch(error){el('similarResults').textContent=uiFr(error.message);}
}
const tradeState={left:[],right:[],period:'2025-26',replacement:28.5};let tradeRequest=0;
function renderTrades(){
  el('view').innerHTML=`<div class="page-heading"><span class="eyebrow">SIMULATEUR DE TRADES</span><h1>Comparez le trade dans son ensemble.</h1><p class="muted">Composez les deux côtés, puis tenez compte de chaque place dans l’effectif.</p></div><div class="panel"><div class="filters"><label>Période commune<select id="tradePeriod">${periodOptions()}</select></label><label>Moyenne hypothétique d’un joueur libre<input id="replacementAvg" type="number" min="0" step="0.5" value="${tradeState.replacement}"></label><span class="badge">${scoreLabel()}</span></div><p class="small muted" id="tradePeriodNote"></p></div>
    <div class="trade-grid">${['left','right'].map((side,i)=>`<section class="panel trade-side"><div class="section-title"><h2>Côté ${i?'B':'A'}</h2><span class="small muted">Jusqu’à 5 joueurs</span></div><div class="searchbox"><input id="tradeSearch-${side}" aria-label="Ajouter un joueur au côté ${i?'B':'A'}" placeholder="Rechercher un joueur…" autocomplete="off"><div class="results" id="tradeResults-${side}" hidden></div></div><div id="tradePlayers-${side}" class="trade-players"></div></section>`).join('')}</div><div id="tradeSummary" aria-live="polite"></div>`;
  window.Courtside?.tradeUI();
  el('tradePeriod').value=tradeState.period;['left','right'].forEach(side=>wireSearch(el('tradeSearch-'+side),el('tradeResults-'+side),p=>addTrade(side,p.player_id)));
  el('tradePeriod').onchange=()=>{tradeState.period=el('tradePeriod').value;updateTrades();};el('replacementAvg').oninput=()=>{tradeState.replacement=el('replacementAvg').value===''?NaN:Number(el('replacementAvg').value);updateTrades();};updateTrades();
}
function addTrade(side,id){id=canonicalPlayerId(id);if(id===null||!['left','right'].includes(side))return;if(tradeState[side].length>=5||[...tradeState.left,...tradeState.right].includes(id))return;tradeState[side].push(id);updateTrades();}
function removeTrade(side,id){id=canonicalPlayerId(id);if(!['left','right'].includes(side))return;tradeState[side]=tradeState[side].filter(x=>x!==id);updateTrades();}
function metric(player,period){
  if(window.__DATASET.seasons.includes(period)){
    const row=player.seasons.find(s=>s.season===period);
    return {avg:row?.played?row.fpts_per_game:null,gp:row?.gp||0,extra:'moyenne historique',stats:row?.played?row:null};
  }
  const a=C.aggregate(currentData,player.player_id,periodConfig(period));
  return {avg:a.fptsPerGame,gp:a.gp,extra:`${a.dnp} DNP · ${a.missing} manquants`,stats:a.gp?{...a.averages,min:a.minutes}:null};
}
const tradeStatKeys=[['pts','Points'],['reb','Rebonds'],['ast','Passes'],['fg3m','Tirs à 3 pts réussis'],['stl','Interceptions'],['blk','Contres'],['tov','Ballons perdus'],['min','Minutes']];
function tradeStatTotal(metrics,key){
  const values=metrics.map(m=>m.stats?.[key]);
  return values.length&&values.every(Number.isFinite)?values.reduce((a,b)=>a+b,0):null;
}
function tradeStatRow(label,left,right,{digits=1}={}){
  const available=[left,right].every(Number.isFinite);
  const low=available?Math.min(0,left,right):0,high=available?Math.max(0,left,right):0;
  const scale=high-low, pos=v=>scale?100*(v-low)/scale:0;
  const numbers=[left,right].map((v,i)=>`<span class="trade-meter-number ${i?'side-b':'side-a'}">${Number.isFinite(v)?fmt(v,digits):'—'}</span>`).join('');
  const lanes=available&&scale?[left,right].map((v,i)=>`<span class="trade-meter-lane ${i?'side-b':'side-a'}"><i style="--zero:${pos(0).toFixed(3)}%;--bar-left:${Math.min(pos(0),pos(v)).toFixed(3)}%;--bar-width:${Math.abs(pos(v)-pos(0)).toFixed(3)}%"></i></span>`).join(''):'';
  return `<div class="trade-stat-row"><p>${esc(label)}</p><div class="trade-meter-values">${numbers}</div>${lanes?`<div class="trade-meter-lanes" aria-hidden="true">${lanes}</div>`:''}</div>`;
}
function tradeResultMarkup(result,metrics){
  const total=(name,side)=>`<div class="trade-side-total ${name==='B'?'side-b':'side-a'}"><h3>Côté ${name}</h3><div class="result-number">${fmt(side.sum,2)}</div><p>${side.players} joueur${side.players===1?'':'s'}${side.added?` + ${side.added} remplaçant${side.added===1?'':'s'}`:''}</p><b>${fmt(side.average,2)} FPTS par place</b></div>`;
  const difference=Number(result.sumDifference.toFixed(2));
  const resultLabel=difference===0?'Égalité à cette précision':`Avantage côté ${difference>0?'B':'A'}`;
  const rows=tradeStatKeys.map(([key,label])=>tradeStatRow(key==='min'&&currentData.minutesPrecision==='rounded-whole-minute'&&!window.__DATASET.seasons.includes(tradeState.period)?'Minutes ≈':label,tradeStatTotal(metrics.left,key),tradeStatTotal(metrics.right,key)));
  return `<section class="panel trade-result"><span class="eyebrow">RÉSULTAT FANTASY · ${scoreLabel()}</span><div class="trade-result-main">${total('A',result.left)}${total('B',result.right)}</div><p class="trade-result-units">${result.slots} place${result.slots===1?'':'s'} par côté · somme des moyennes fantasy</p><div class="trade-difference"><strong class="trade-verdict">${resultLabel}</strong><div>B − A : <b>${sign(result.sumDifference)}</b> FPTS <span>· ${sign(result.averageDifference)} par place</span></div></div></section>
<section class="panel trade-stat-card" aria-label="Statistiques comparées"><h3>Stats face à face</h3><p class="small muted">Sommes des moyennes par match des joueurs sélectionnés, sans remplaçant fictif.</p><div class="trade-meter-legend"><b class="side-a">Côté A</b><b class="side-b">Côté B</b></div>${rows.slice(0,3).join('')}<details><summary>Plus de statistiques</summary>${rows.slice(3).join('')}</details></section>`;
}
async function updateTrades(){
  const request=++tradeRequest,profiles=await Promise.all([...tradeState.left,...tradeState.right].map(id=>api(playerPath(id))));if(request!==tradeRequest||activePage!=='trades')return;
  const players=new Map(profiles.map(p=>[p.player_id,p])),values={left:[],right:[]},metrics={left:[],right:[]},slots=Math.max(tradeState.left.length,tradeState.right.length);el('tradePeriodNote').textContent=periodLabel(tradeState.period);
  for(const side of ['left','right'])el('tradePlayers-'+side).innerHTML=tradeState[side].map(id=>{const p=players.get(id),m=metric(p,tradeState.period);values[side].push(m.avg);metrics[side].push(m);return `<article class="trade-player">${window.Courtside?.tradeAvatar?.(p)||''}<div><button class="text-button" onclick="openPlayer(${playerArg(id)})">${esc(p.full_name)}</button><span class="small muted">${m.gp} GP · ${m.extra}</span></div><strong>${m.avg===null?'—':fmt(m.avg)} <small>Moy.</small></strong><button class="remove" aria-label="Retirer ${esc(p.full_name)} du côté ${side==='left'?'A':'B'}" onclick="removeTrade('${side}',${playerArg(id)})">×</button></article>`;}).join('')+(tradeState[side].length?'':'<p class="muted">Ajoutez des joueurs de ce côté.</p>')+(tradeState.left.length&&tradeState.right.length?Array.from({length:slots-tradeState[side].length},()=>`<article class="trade-player replacement"><div><b>Joueur libre hypothétique</b><span class="small muted">Une place dans l’effectif · hypothèse</span></div><strong>${fmt(tradeState.replacement)} <small>Moy.</small></strong></article>`).join(''):'');
  const statsOpen=el('tradeSummary').querySelector?.('.trade-stat-card details')?.open;
  try{const result=C.tradeValue(values.left,values.right,tradeState.replacement);el('tradeSummary').innerHTML=result?tradeResultMarkup(result,metrics):`<div class="empty">${!values.left.length||!values.right.length?'Ajoutez au moins un joueur de chaque côté pour comparer.':'Un joueur sélectionné n’a aucun échantillon complet sur cette période. Le trade ne peut pas être calculé ; indisponible ne signifie pas zéro.'}</div>`;}catch(error){el('tradeSummary').innerHTML=`<p class="empty warn">${esc(uiFr(error.message))}</p>`;}
  if(statsOpen&&el('tradeSummary').querySelector?.('.trade-stat-card details'))el('tradeSummary').querySelector('.trade-stat-card details').open=true;
  window.Courtside?.tradeVerdict(profiles);
}
const previousData=renderData;
renderData=function(){previousData();el('view').querySelector('h2').insertAdjacentHTML('afterend',statusPanel(true)+collectionNotice(currentData));el('view').insertAdjacentHTML('beforeend',`<section class="panel"><h3>État de l’import 2026–27</h3><p>Le navigateur n’envoie aucune requête à Highlightly, API-NBA, ESPN ou NBA.com. Les clés API sont réservées au collecteur local séparé.</p><p class="muted">Des données vérifiées et un import distinct des éligibilités ESPN sont nécessaires. ${esc(refreshScheduleLabel(currentData))} Les types de matchs doivent être vérifiés ; les matchs non classifiés sont exclus. Les ${currentData.lines.length} lignes actuelles de joueurs ont passé la validation du schéma.</p><p class="small muted">Les avertissements de validation ci-dessus sont conservés depuis les archives originales et concernent les moyennes arrondies.</p></section>`);};
const previousSave=saveScoring,previousReset=resetScoring;
saveScoring=async function(){try{await previousSave();}catch(error){let message=el('scoringError');if(!message){message=document.createElement('p');message.id='scoringError';message.className='warn';el('view').append(message);}message.textContent=uiFr(error.message);}};
resetScoring=async function(){await previousReset();comparePlayers={};for(const id of compareIds)comparePlayers[id]=await api(playerPath(id));};
const beforeIdentityNotice=renderData;
renderData=function(){
  beforeIdentityNotice();
  const issues=window.CurrentLoad.identityIssues??[];
  if(issues.length)el('view').insertAdjacentHTML('beforeend',`<section class="panel"><h3>Rapprochements de fiches à vérifier</h3><ul>${issues.map(i=>`<li>${esc(i.name)} : ${i.reason==='overlap'?`deux lignes différentes pour le match ${esc(i.gameId)}, une seule retenue pour le calcul`:'identifiants reçus incompatibles, rapprochement non appliqué'}.</li>`).join('')}</ul></section>`);
};
const renderDataWithStatus=renderData;
renderData=function(){renderDataWithStatus();
 if(window.PlayerPhotos)el('view').insertAdjacentHTML('beforeend',window.PlayerPhotos.credits());
 el('view').insertAdjacentHTML('beforeend','<section class="panel"><h3>Animation de LeBron</h3><p>Clip fourni par l’utilisateur, crédit visible @viralgreenscreenhub. Fond vert retiré par incrustation chromatique, sans génération ni retouche du visage. Version animée silencieuse, environ 9 secondes ; droits de la vidéo originale non vérifiés.</p></section>');
 const periods=['night','available','7','14','30'].map(period=>{const r=window.FantasyDashboard.dashboardRanking(currentData,{period,weights:META.scoring});const label={night:'Dernière soirée importée',available:'Dernière soirée disponible','7':'7 jours','14':'14 jours','30':'30 jours'}[period];return `<tr><td>${label}</td><td>${r.range.start||'—'} au ${r.range.end||'—'}</td><td>${r.boxedGames} / ${r.importedGames}</td></tr>`;}).join('');
 el('view').insertAdjacentHTML('beforeend',`<section class="panel"><h3>Lecture des chiffres</h3><p>Les classements et moyennes reposent sur l’échantillon disponible, pas nécessairement toute la ligue ou la saison. Seuls les matchs terminés de saison régulière sont retenus. Les lignes absentes restent inconnues, jamais assimilées à zéro ni à une non-participation (DNP). Les DNP et les lignes manquantes sont exclus des moyennes.</p><p>Les totaux historiques marqués ≈ sont reconstitués à partir de moyennes arrondies. Les minutes actuelles sont approximatives lorsque le fournisseur les arrondit à la minute. Tirs et lancers sont présentés sous la forme réussis / tentés ; les pourcentages utilisent les tirs cumulés.</p><p>Les périodes de 7/14/30 jours incluent aujourd’hui en UTC. Les soirées du dashboard suivent les dates de New York. La statline affichée est celle du dernier match disponible de la période, distincte de la moyenne sur cette période. Les courbes montrent les 20 derniers matchs joués disponibles, avec deux échelles séparées ; elles ne sont pas des projections.</p><p>Les éligibilités ESPN proviennent uniquement d’entrées vérifiées. Les postes historiques NBA G/F/C ne les remplacent pas. Un lien NBA manquant n’empêche pas d’utiliser les statistiques du fournisseur.</p><p>Les remplaçants du simulateur de trades sont hypothétiques, pas une liste de joueurs libres en temps réel. Les résultats comparent les sommes de moyennes à nombre égal de places ; ils ne prédisent pas la variation exacte d’une moyenne d’équipe pondérée par les matchs joués.</p><div class="scroll"><table><thead><tr><th>Période</th><th>Dates</th><th>Feuilles disponibles / matchs importés</th></tr></thead><tbody>${periods}</tbody></table></div>${previousFooter()}</section><section class="panel"><h3>Sources des postes ESPN</h3>${currentData.positions.entries.length?`<div class="scroll"><table><thead><tr><th>Identifiant NBA</th><th>Postes</th><th>Source</th><th>Observation</th></tr></thead><tbody>${currentData.positions.entries.map(p=>`<tr><td>${p.nbaId}</td><td>${esc(p.positions.join('/'))}</td><td>${esc(p.source)}</td><td>${displayDate(p.observedAt)}</td></tr>`).join('')}</tbody></table></div>`:'<p>Aucun poste ESPN vérifié importé.</p>'}</section>`);
};
const previousCompare=renderCompare;
renderCompare=function(){previousCompare();el('compareSearch').setAttribute('aria-label','Ajouter un joueur à la comparaison');el('view').querySelector('h2').insertAdjacentHTML('afterend',`<p class="badge">${scoreLabel()}</p>`);};
const labeledData=renderData;
renderData=function(){labeledData();el('view').querySelector('h2').insertAdjacentHTML('afterend',`<p class="badge">${scoreLabel()}</p><p class="small muted" id="pwaStatus">${esc(window.PWA_STATUS||'Cache hors ligne non pris en charge')}</p>`);};
window.addEventListener('pwa-status',()=>{if(el('pwaStatus'))el('pwaStatus').textContent=window.PWA_STATUS;});
// Shared sortable ranking table for full seasons and dashboard periods.
let boardSorting=null;
const boardColumns=[['rank','#','number'],['name','Joueur','text'],['team','Équipe','text'],['position','Poste','text'],['average','FP / match','number'],['gp','MJ','number'],['total','Total fantasy','number']];
function validBoardSorting(value){return value&&boardColumns.some(([key])=>key===value.key)&&['asc','desc'].includes(value.dir)?{key:value.key,dir:value.dir}:null;}
function nextBoardSorting(current,key){const column=boardColumns.find(c=>c[0]===key);if(!column)return null;return {key,dir:current?.key===key?(current.dir==='desc'?'asc':'desc'):(column[2]==='text'?'asc':'desc')};}
function sortBoardRows(rows,state){const column=boardColumns.find(c=>c[0]===state?.key);if(!column)return rows.slice();return rows.slice().sort((a,b)=>{const av=a[state.key],bv=b[state.key],missingA=av===null||av===undefined||av==='—',missingB=bv===null||bv===undefined||bv==='—';if(missingA!==missingB)return missingA?1:-1;const difference=column[2]==='text'?String(av??'').localeCompare(String(bv??''),'fr',{sensitivity:'base'}):Number(av??0)-Number(bv??0);return (state.dir==='asc'?difference:-difference)||a.rank-b.rank;});}
function defaultBoardSorting(){const value=el('fSort').value;return {key:value==='name'?'name':value==='gp'?'gp':value==='total_fpts'?'total':'average',dir:value==='name'?'asc':'desc'};}
function renderBoardRows(rows,empty){const state=boardSorting||defaultBoardSorting();el('boardTable').innerHTML=rows.length?`<table><thead><tr>${boardColumns.map(([key,label])=>`<th scope="col" aria-sort="${state.key===key?(state.dir==='asc'?'ascending':'descending'):'none'}"><button class="text-button" data-board-sort="${key}" aria-label="Trier par ${label}">${label}${state.key===key?(state.dir==='asc'?' ↑':' ↓'):''}</button></th>`).join('')}</tr></thead><tbody>${sortBoardRows(rows,state).slice(0,150).map(r=>`<tr><td>${r.rank}</td><td><button class="text-button" data-player="${esc(r.id)}">${esc(r.name)}</button>${r.identityPending?'<small class="muted"> · Lien avec l’historique NBA en attente</small>':''}</td><td>${esc(r.team)}</td><td>${esc(r.position||'—')}</td><td class="fpts">${fmt(r.average)}</td><td>${r.gp}</td><td>${fmt(r.total)}</td></tr>`).join('')}</tbody></table>`:`<p class="empty">${empty}</p>`;
  el('boardTable').querySelectorAll('[data-player]').forEach(b=>b.onclick=()=>openPlayer(b.dataset.player));
  el('boardTable').querySelectorAll('[data-board-sort]').forEach(b=>b.onclick=()=>{const key=b.dataset.boardSort;boardSorting=nextBoardSorting(boardSorting,key);renderBoardRows(rows,empty);el('boardTable').querySelector(`[data-board-sort="${key}"]`)?.focus();window.dispatchEvent(new Event('nba:view'));});
}
renderBoard=function(){
  el('view').innerHTML=`<h2>Classements fantasy</h2><p class="small muted">Filtrez les joueurs par saison, équipe et poste.</p><div class="panel"><div class="filters"><label>Saison<select id="fSeason"><option value="">5 saisons historiques</option>${SEASONS.map(s=>`<option>${s}</option>`).join('')}</select></label><label>Trier par<select id="fSort"><option value="weighted_avg">FPTS/M pondérés</option><option value="simple_avg">Moyenne simple de saison</option><option value="season_fpts">FPTS/M de la saison sélectionnée</option><option value="total_fpts">Total des points fantasy</option><option value="gp">Matchs joués</option><option value="name">Nom du joueur</option></select></label><label>Équipe<select id="fTeam"><option value="">Toutes les équipes</option>${META.teams.map(t=>`<option>${t}</option>`).join('')}</select></label><label>Poste<select id="fPos"></select></label><label>Matchs min.<input id="fGp" type="number" min="0" value="0"></label><button class="btn" onclick="loadBoard()">Appliquer les filtres</button></div><p class="small muted" id="boardNote"></p><div class="scroll" id="boardTable"></div></div>`;
  boardSorting=null;el('fSeason').value=C.SEASON;el('fSort').value='season_fpts';
  el('fSeason').onchange=()=>{setBoardPositions();loadBoard();};['fTeam','fPos','fGp'].forEach(id=>el(id).onchange=loadBoard);el('fSort').onchange=()=>{boardSorting=null;loadBoard();};setBoardPositions();loadBoard();
  el('view').querySelector('h2').insertAdjacentHTML('afterend',`<p class="badge">${scoreLabel()}</p>`);
};
function setBoardPositions(){const current=el('fSeason').value===C.SEASON;el('fPos').innerHTML='<option value="">Tous les postes</option>'+(current?C.POSITIONS:META.positions).map(p=>`<option>${esc(p)}</option>`).join('');el('boardNote').textContent=current?'Postes ESPN disponibles':'Postes historiques NBA';}
let boardRequest=0;
loadBoard=async function(){
  const request=++boardRequest,season=el('fSeason').value,q=new URLSearchParams({season,sort:el('fSort').value,team:el('fTeam').value,position:el('fPos').value,min_gp:el('fGp').value,limit:2000});
  let {results}=await api('/api/leaderboard?'+q);if(request!==boardRequest||activePage!=='board')return;
  if(season&&season!==C.SEASON){const sort=q.get('sort'),field=sort==='gp'?'season_gp':sort==='total_fpts'?'total_fpts':'season_fpts';results.sort((a,b)=>sort==='name'?a.full_name.localeCompare(b.full_name):b[field]-a[field]);}
  const rows=results.map((r,i)=>({rank:i+1,id:r.player_id,name:r.full_name,team:r.team,position:r.position,average:season?r.season_fpts:q.get('sort')==='simple_avg'?r.simple_avg:r.weighted_avg,gp:season?r.season_gp:r.total_gp,total:r.total_fpts}));
  renderBoardRows(rows,season===C.SEASON&&currentData.connection==='not-connected'?'Saison 2026–27 non connectée. Aucun classement de la saison actuelle disponible.':'Aucun échantillon complet ne correspond à ces filtres.');
};
function networkNotice(){let node=el('networkNotice');if(!node){node=document.createElement('div');node.id='networkNotice';node.setAttribute('role','status');document.body.prepend(node);}node.hidden=navigator.onLine&&window.CurrentLoad.state==='fresh';node.textContent=!navigator.onLine?'Hors ligne · affichage des données déjà enregistrées sur cet appareil. Vérifiez leur date de collecte.':window.CurrentLoad.state==='cached'?'Dernières données vérifiées · échec de l’actualisation. Vérifiez la date de collecte avant d’utiliser la forme actuelle.':'Impossible de charger la saison actuelle. Les statistiques historiques restent disponibles.';}
window.addEventListener('online',networkNotice);window.addEventListener('offline',networkNotice);networkNotice();
// A one-use, tab-local snapshot protects the current view during an app update.
// Saved scoring continues to use its original localStorage key.
window.FantasySession={
  capture(){return {page:activePage,playerId:CURRENT?.player_id,boardSorting,faDays,
    trade:{...tradeState,left:[...tradeState.left],right:[...tradeState.right]},compare:[...compareIds],
    controls:[...document.querySelectorAll('#view input[id],#view select[id],#view textarea[id],#navSearch')].filter(e=>!['password','file'].includes(e.type)).map(e=>({id:e.id,value:e.value,checked:e.checked})),
    details:[...document.querySelectorAll('#view details')].map(e=>e.open),focus:document.activeElement?.id,scroll:window.scrollY};},
  async restore(saved){
    if(!saved||typeof saved!=='object')throw new Error('État de vue sauvegardé invalide');
    const valid=new Set([...window.__DATASET.players.map(p=>p[0]),...currentData.players.map(p=>C.playerIdFor(p))]);
    const ids=(list,max)=>[...new Set((Array.isArray(list)?list:[]).map(canonicalPlayerId))].filter(id=>valid.has(id)).slice(0,max);
    compareIds=ids(saved.compare,4);comparePlayers={};
    for(const id of compareIds)comparePlayers[id]=await api(playerPath(id));
    if(saved.trade){tradeState.left=ids(saved.trade.left,5);tradeState.right=ids(saved.trade.right,5).filter(id=>!tradeState.left.includes(id));
      if(['season','7','14','30',...window.__DATASET.seasons].includes(saved.trade.period))tradeState.period=saved.trade.period;
      tradeState.replacement=Number.isFinite(saved.trade.replacement)?saved.trade.replacement:NaN;}
    if([7,14].includes(saved.faDays))faDays=saved.faDays;
    if(saved.page==='player'&&valid.has(canonicalPlayerId(saved.playerId)))await openPlayer(saved.playerId);
    else go(['home','board','fa','compare','trades','data'].includes(saved.page)?saved.page:'home');
    if(activePage==='fa')await faOpening;
    const restoreControls=()=>{for(const field of saved.controls||[]){const node=typeof field.id==='string'?el(field.id):null;if(!node||!node.matches('input,select,textarea')||['password','file'].includes(node.type))continue;node.value=String(field.value??'');if(typeof field.checked==='boolean')node.checked=field.checked;}};
    restoreControls();if(activePage==='board'){boardSorting=validBoardSorting(saved.boardSorting);setBoardPositions();restoreControls();await loadBoard();}
    if(activePage==='fa')faMount?.refresh();
    if(activePage==='trades')await updateTrades();
    if(activePage==='compare')loadCompareBody();
    if(activePage==='player')renderSimilar();
    [...document.querySelectorAll('#view details')].forEach((node,i)=>{node.open=!!saved.details?.[i];});
    if(typeof saved.focus==='string')el(saved.focus)?.focus({preventScroll:true});
    window.scrollTo(0,Number.isFinite(saved.scroll)?saved.scroll:0);
  }
};
const beforeUpdateData=renderData;
renderData=function(){beforeUpdateData();el('view').insertAdjacentHTML('beforeend','<section class="panel"><h3>Mises à jour de l’application</h3><p id="appVersionStatus" aria-live="polite">Vérification de la version de l’application…</p><button class="btn ghost" onclick="window.AppUpdates.check()">Rechercher des mises à jour</button></section>');window.AppUpdates?.render();};
const beforeUpdateGo=go;
go=function(page){beforeUpdateGo(page);window.dispatchEvent(new Event('nba:view'));};



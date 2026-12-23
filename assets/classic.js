/* Small, deterministic presentation model for the standings and weekly column. */
(function(root,factory){const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;else root.LeagueClassic=api;})(globalThis,function(){
 'use strict';
 const round=n=>Math.round((n+Number.EPSILON)*100)/100;
 const fmt=n=>Number(n).toFixed(2);
 const record=(w,l,t=0)=>w+'–'+l+(t?'–'+t:'');
 const parseRecord=value=>String(value).split(/[–-]/).map(Number);
 function standings(season){
  const official=Array.isArray(season?.currentStandings)?season.currentStandings:[];
  const fallback=official.map((t,i)=>({...t,rank:i+1,pa:null,allPlay:null}));
  const totalMap=new Map(official.map(t=>[Number(t.id),{pf:0,pa:0,w:0,l:0,t:0,aw:0,al:0,at:0}]));
  const completed=Number(season?.completedWeek);
  if(!Number.isInteger(completed)||completed<1||!official.length||totalMap.size!==official.length)return {rows:fallback,verified:false};
  for(let week=1;week<=completed;week++){
   const games=(season.matchups||[]).filter(g=>g.week===week);
   const sides=games.flatMap(g=>[g.a,g.b]);
   const ids=sides.map(t=>Number(t?.id));
   if(sides.length!==official.length||new Set(ids).size!==official.length||sides.some(t=>!t||!totalMap.has(Number(t.id))||typeof t.score!=='number'||!Number.isFinite(t.score))||games.some(g=>g.a.score===0&&g.b.score===0))return {rows:fallback,verified:false};
   for(const g of games){
    for(const [me,other] of [[g.a,g.b],[g.b,g.a]]){
     const t=totalMap.get(Number(me.id));t.pf+=me.score;t.pa+=other.score;
     if(me.score>other.score)t.w++;else if(me.score<other.score)t.l++;else t.t++;
    }
   }
   for(const me of sides){
    for(const other of sides){
     if(me.id===other.id)continue;
     const t=totalMap.get(Number(me.id));if(me.score>other.score)t.aw++;else if(me.score<other.score)t.al++;else t.at++;
    }
   }
  }
  const valid=official.every(t=>{
   const a=totalMap.get(Number(t.id)),r=parseRecord(t.wl);
   return r.length>=2&&r[0]===a.w&&r[1]===a.l&&(r[2]||0)===a.t&&Number.isFinite(Number(t.pf))&&Math.abs(a.pf-Number(t.pf))<=.06;
  });
  if(!valid)return {rows:fallback,verified:false};
  return {verified:true,rows:official.map((t,i)=>{
   const a=totalMap.get(Number(t.id));
   return {...t,rank:i+1,pa:round(a.pa),allPlay:record(a.aw,a.al,a.at),allPlayWins:a.aw,allPlayLosses:a.al,allPlayTies:a.at};
  })};
 }
 function confirmedSchedule(season){
  const games=Array.isArray(season.upcomingMatchups)?season.upcomingMatchups:[];
  const ids=season.currentStandings.map(t=>Number(t.id));
  const actual=games.flatMap(g=>[Number(g.a?.id),Number(g.b?.id)]);
  return Number(season.upcomingWeek)===Number(season.completedWeek)+1&&actual.length===ids.length&&new Set(actual).size===ids.length&&actual.every(id=>ids.includes(id))?games:[];
 }
 function result(game,byId){
  const a=game.a,b=game.b,n=x=>byId.get(Number(x.id))?.manager||x.team;
  if(a.score===b.score)return {text:n(a)+' and '+n(b)+' tied '+fmt(a.score)+'–'+fmt(b.score),winner:null,loser:null,margin:0};
  const w=a.score>b.score?a:b,l=w===a?b:a;
  return {text:n(w)+' beat '+n(l)+' '+fmt(w.score)+'–'+fmt(l.score),winner:w,loser:l,margin:round(w.score-l.score)};
 }
 function snapshotKey(season){
  const week=Number(season.completedWeek);
  return JSON.stringify({week,standings:season.currentStandings.map(t=>[t.id,t.wl,Number(t.pf)]),finals:(season.matchups||[]).filter(g=>g.week===week).map(g=>[g.a.id,g.a.score,g.b.id,g.b.score]),next:confirmedSchedule(season).map(g=>[g.a.id,g.b.id])});
 }
 function weeklyIssue(season,editorial={issues:[]},model=standings(season)){
  const rows=model.rows,week=Number(season.completedWeek),byId=new Map(rows.map(t=>[Number(t.id),t]));
  const games=(season.matchups||[]).filter(g=>g.week===week);
  const slate=confirmedSchedule(season);
  const issue={season:Number(season.season),week,report:null,preview:null,playoffs:null,games:[]};
  if(!games.length||!model.verified){issue.report={title:'Awaiting verified results',paragraphs:['A full weekly column will be available once the completed scores reconcile with the published standings.']};return issue;}
  const sides=games.flatMap(g=>[g.a,g.b]),n=x=>byId.get(Number(x.id))?.manager||x.team;
  const top=[...sides].sort((a,b)=>b.score-a.score||a.id-b.id)[0];
  const results=games.map(g=>result(g,byId));
  const closest=[...results].sort((a,b)=>a.margin-b.margin)[0],largest=[...results].sort((a,b)=>b.margin-a.margin)[0];
  const first=rows[0],second=rows[1];
  const starters=sides.flatMap(s=>(s.starters||[]).filter(p=>typeof p[2]==='number'&&Number.isFinite(p[2])).map(p=>({p,owner:s})));
  const mvp=[...starters].sort((a,b)=>b.p[2]-a.p[2])[0];
  const leaders=sides.filter(s=>s.score===top.score).map(n);
  const highNames=leaders.join(' and ');
  const opener=leaders.length===1?`${highNames} set the scoring pace in Week ${week}, finishing with ${fmt(top.score)} points.`:`${highNames} shared the scoring lead in Week ${week} with ${fmt(top.score)} points apiece.`;
  const narrative=[`${opener} ${closest.text}, ${closest.margin===0?'a tied finish':`a margin of just ${fmt(closest.margin)} points`}. ${largest!==closest?`${largest.text}, the widest margin of the week.`:''}`.trim(),
   `${first.manager} leads the published standings with a ${first.wl} record${second?`, followed by ${second.manager} at ${second.wl}`:''}. ${mvp?`${mvp.p[1]} delivered the week's highest individual starter score, ${fmt(mvp.p[2])} points for ${n(mvp.owner)}.`:''}`.trim()];
  issue.report={title:`Week ${week}: ${highNames} ${leaders.length===1?'sets':'set'} the pace`,paragraphs:narrative};
  issue.games=games;
  if(slate.length){
   const ordered=[...slate].sort((a,b)=>(byId.get(Number(a.a.id)).rank+byId.get(Number(a.b.id)).rank)-(byId.get(Number(b.a.id)).rank+byId.get(Number(b.b.id)).rank));
   const feature=ordered[0],a=byId.get(Number(feature.a.id)),b=byId.get(Number(feature.b.id));
   const other=ordered.slice(1).map(g=>`${byId.get(Number(g.a.id)).manager} vs. ${byId.get(Number(g.b.id)).manager}`);
   issue.preview={week:week+1,title:`${a.manager} and ${b.manager} headline Week ${week+1}`,paragraphs:[`The highest-ranked pairing in the published Week ${week+1} schedule is ${a.manager} (${a.wl}, No. ${a.rank}) against ${b.manager} (${b.wl}, No. ${b.rank}). Their meeting puts two of the league's best records on the same scoreboard.`,`Elsewhere on the slate: ${other.join('; ')}.`],matchups:ordered.map(g=>({a:byId.get(Number(g.a.id)),b:byId.get(Number(g.b.id))}))};
  }else if(week<14){issue.preview={week:week+1,title:`Week ${week+1} preview`,paragraphs:['A complete next-week schedule has not been published yet. No unverified matchups are listed.'],matchups:[]};}
  if(week>=11){
   if(week<14){
    const grouped=rows.reduce((m,t)=>(m[t.wl]=(m[t.wl]||[]).concat(t.manager),m),{});
    const groups=Object.entries(grouped).filter(([,ids])=>ids.length>1).map(([r,ids])=>ids.join(', ')+' are '+r);
    issue.playoffs={title:'The playoff race',paragraphs:[`With results published through Week ${week}, ${first.manager} leads the standings with a ${first.wl} record${second?` and ${second.manager} is second at ${second.wl}`:''}. ${groups.length?groups.join('; ')+'.':''}`, 'Final seeding and clinching scenarios require confirmed playoff rules and tiebreakers. The standings here show the published order, not projected playoff berths.']};
   }else{issue.playoffs={title:'The playoff picture',paragraphs:[`The published regular-season standings finish with ${first.manager} at No. 1 (${first.wl}). The current championship bracket and playoff results have not been imported yet; this is not a verified list of playoff qualifiers or semifinal matchups.` ]};}
  }
  // Written editorial is deliberately scoped to the exact season and completed week.
  // A newer data refresh never reuses an old title or stale clinching claim.
  const curated=(editorial?.issues||[]).find(i=>Number(i.season)===issue.season&&Number(i.throughWeek)===week&&i.snapshotKey===snapshotKey(season));
  if(curated){
   if(curated.recap?.title&&Array.isArray(curated.recap.paragraphs))issue.report={...issue.report,...curated.recap};
   if(issue.preview?.matchups?.length&&Number(curated.preview?.week)===issue.preview.week&&curated.preview?.title&&Array.isArray(curated.preview.paragraphs))issue.preview={...issue.preview,...curated.preview};
   if(issue.playoffs&&curated.playoffs?.title&&Array.isArray(curated.playoffs.paragraphs))issue.playoffs={...issue.playoffs,...curated.playoffs};
  }
  const postseason=(editorial?.postseasonIssues||[]).filter(i=>week>=14&&Number(i.season)===issue.season&&Number.isInteger(i.throughWeek)&&i.throughWeek>=15&&i.throughWeek<=18&&typeof i.source==='string'&&i.source.trim()&&/^\d{4}-\d{2}-\d{2}$/.test(i.publishedAt||'')&&i.recap?.title&&Array.isArray(i.recap.paragraphs)&&i.recap.paragraphs.length).sort((a,b)=>b.throughWeek-a.throughWeek)[0];
  if(postseason){
   return {...issue,week:postseason.throughWeek,postseason:true,source:postseason.source,publishedAt:postseason.publishedAt,report:postseason.recap,preview:postseason.preview?.title&&Array.isArray(postseason.preview.paragraphs)?{...postseason.preview,week:postseason.throughWeek+1,matchups:[]}:null,playoffs:postseason.playoffs?.title&&Array.isArray(postseason.playoffs.paragraphs)?postseason.playoffs:null,games:[]};
  }
  return issue;
 }
 return {standings,confirmedSchedule,weeklyIssue,record,result,snapshotKey};
});

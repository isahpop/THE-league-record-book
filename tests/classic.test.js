const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const C=require('../assets/classic.js');
const load=n=>JSON.parse(fs.readFileSync(path.join(__dirname,'../data',n+'.json'),'utf8'));
test('standings reconcile PF, PA, official ranks, and ties in all-play',()=>{
 const s=load('season-2026'),m=C.standings(s);
 assert.equal(m.verified,true);
 assert.deepEqual(m.rows.map(r=>r.id),s.currentStandings.map(r=>r.id));
 assert.ok(Math.abs(m.rows.reduce((n,r)=>n+r.pf,0)-m.rows.reduce((n,r)=>n+r.pa,0))<0.05);
 for(const r of m.rows){
  assert.equal(r.allPlayWins+r.allPlayLosses+r.allPlayTies,s.completedWeek*(m.rows.length-1));
  const pa=s.matchups.filter(g=>g.a.id===r.id||g.b.id===r.id).reduce((n,g)=>n+(g.a.id===r.id?g.b.score:g.a.score),0);
  assert.ok(Math.abs(r.pa-pa)<0.01);
 }
 const a=m.rows.find(r=>r.manager==='Austin');
 if(s.completedWeek===13)assert.equal(a.allPlay,'49–67–1');
});
test('derived statistics never use incomplete or inconsistent scores',()=>{
 for(const bad of [s=>s.matchups.pop(),s=>s.currentStandings[0].pf+=50,s=>s.matchups[0].b.id=s.matchups[0].a.id]){
  const s=load('season-2026');bad(s);
  const m=C.standings(s);assert.equal(m.verified,false);
  assert.ok(m.rows.every(x=>x.pa===null&&x.allPlay===null));
 }
});
test('curated story must match the published week and preview requires verified pairings',()=>{
 const s=load('season-2026'),e=load('editorial'),i=C.weeklyIssue(s,e);
 const c=e.issues.find(x=>x.throughWeek===s.completedWeek);
 if(c){assert.equal(i.report.title,c.recap.title);}
 assert.ok(i.report.paragraphs.length);
 const modified=structuredClone(e);modified.issues.forEach(x=>x.throughWeek=99);
 assert.notEqual(C.weeklyIssue(s,modified).report.title,c?.recap.title);
 const no=structuredClone(s);no.upcomingMatchups=[];
 const j=C.weeklyIssue(no,e);
 assert.ok(!j.preview||!j.preview.matchups.length);
 if(s.completedWeek>=14)assert.match(j.playoffs.paragraphs.join(' '),/not been imported/);
});
test('explicit tie handling counts each tie without attributing a win',()=>{
 const s={season:2026,completedWeek:1,currentStandings:[{id:1,manager:'A',wl:'0–0–1',pf:100},{id:2,manager:'B',wl:'0–0–1',pf:100}],matchups:[{week:1,a:{id:1,score:100},b:{id:2,score:100}}]};
 assert.equal(C.standings(s).rows[0].allPlay,'0–0–1');
 const w=C.weeklyIssue(s);
 assert.match(w.report.paragraphs[0],/tied/);assert.doesNotMatch(w.report.paragraphs[0],/ beat /);
});
test('curated editorial cannot survive a corrected snapshot with the same week',()=>{
 const s=load('season-2026'),e=load('editorial');
 const issue=e.issues.find(x=>x.throughWeek===s.completedWeek);
 if(!issue)return;
 const changed=structuredClone(e);changed.issues[0].snapshotKey='old scores';
 assert.notEqual(C.weeklyIssue(s,changed).report.title,issue.recap.title);
});
test('verified playoff editorial can be displayed without manufacturing playoff games in regular standings',()=>{
 const s=load('season-2026');
 // Advance the fixture by one complete, reconciled regular-season slate, not real data.
 if(s.completedWeek===13){
  const last=s.matchups.filter(g=>g.week===13).map(g=>({...structuredClone(g),week:14}));
  for(const g of last){
   for(const [me,other] of [[g.a,g.b],[g.b,g.a]]){
    const row=s.currentStandings.find(t=>t.id===me.id);
    const [w,l,t=0]=row.wl.split('–').map(Number);row.wl=C.record(w+(me.score>other.score?1:0),l+(me.score<other.score?1:0),t+(me.score===other.score?1:0));row.pf=Number((row.pf+me.score).toFixed(2));
   }
  }
  s.matchups.push(...last);s.completedWeek=14;s.upcomingMatchups=[];
 }
 if(s.completedWeek!==14)return;
 const post={season:s.season,throughWeek:15,publishedAt:'2026-12-21',source:'Verified fixture',recap:{title:'Playoff recap fixture',paragraphs:['Verified text.']}};
 const issue=C.weeklyIssue(s,{issues:[],postseasonIssues:[post]});
 assert.equal(issue.week,15);assert.equal(issue.postseason,true);assert.equal(issue.games.length,0);assert.equal(issue.report.title,post.recap.title);
 assert.equal(C.standings(s).verified,true);
 assert.notEqual(C.weeklyIssue(s,{postseasonIssues:[{...post,source:''}]}).week,15);
});

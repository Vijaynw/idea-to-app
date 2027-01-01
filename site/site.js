const INK='#14181C',PENCIL='#D3D9D3',BUSY='#D97706',YES='#0E9F6E',PAPER='#F7F8F6',CELL=.125
const $=id=>document.getElementById(id),plate=$('plate'),g=plate.getContext('2d'),calm=matchMedia('(prefers-reduced-motion:reduce)'),wide=matchMedia('(min-width:900px)')
// Every agent of an iPhone run, clockwise, with the stage of the page it works in. Stage 3 is your answer
const TEAM=[['Market',1],['App scout',1],['Website scout',1],['Planner',2],['Build it?',3],['Foundation',4],['Artist',4],['Main screens',4],['First run',4],['Website',4],['Widget',4],['Motion',4],['Design reviewer',5],['Risk reviewer',5],['Fixer',5]]
const STEPS=8
let arms=[],stage=0,since=0,beat=0,running=false,seen=true,last=0,axon=0

const chance=seed=>{let h=2166136261;for(const c of seed)h=Math.imul(h^c.charCodeAt(0),16777619);return ()=>{h=Math.imul(h^h>>>15,2246822507);h=Math.imul(h^h>>>13,3266489909);return ((h^=h>>>16)>>>0)/4294967296}}
// One branch. Points are scattered over its share of the circle and it grows towards the nearest of them, as dendrites do
function grow(seed,angle,wide,bare,stem){
  const r=chance(seed),S=.019,nodes=[],goals=[],reach=.84+.16*r(),fork=.2+.05*r(),sway=(r()-.5)*.5
  const apart=x=>{const t=Math.max(0,Math.min(1,(x-fork)/.2));return t*t*(3-2*t)},end=bare?.84:.42+.08*r()
  for(let a=stem,d=CELL*.5,i=0;d<end;i++){nodes.push([Math.cos(a)*d,Math.sin(a)*d,i-1]);d+=S;a=stem+(angle-stem)*apart(d)+sway*Math.sin(d*9)*wide*.5*apart(d)}
  const trunk=nodes.length;if(bare)return {nodes,trunk,spines:[],carry:[]}
  for(let i=0;i<230;i++){const t=angle+(r()-.5)*wide*.98,l=Math.sqrt(.2+(reach*reach-.2)*r());goals.push([Math.cos(t)*l,Math.sin(t)*l])}
  for(let turn=0;turn<60&&goals.length&&nodes.length<460;turn++){
    const pull=new Map()
    for(const q of goals){
      let best=-1,far=.09;for(let i=Math.floor(trunk*.75);i<nodes.length;i++){const l=(nodes[i][0]-q[0])**2+(nodes[i][1]-q[1])**2;if(l<far){far=l;best=i}}
      if(best<0)continue;const p=pull.get(best)||[0,0],l=Math.sqrt(far)||1;p[0]+=(q[0]-nodes[best][0])/l;p[1]+=(q[1]-nodes[best][1])/l;pull.set(best,p)
    }
    if(!pull.size)break
    for(const [i,p] of pull){const l=Math.hypot(...p)||1,w=(r()-.5)*.7,x=p[0]/l,y=p[1]/l;nodes.push([nodes[i][0]+(x-y*w)*S,nodes[i][1]+(y+x*w)*S,i])}
    for(let k=goals.length;k--;)if(nodes.some(n=>(n[0]-goals[k][0])**2+(n[1]-goals[k][1])**2<.000676))goals.splice(k,1)
  }
  return {nodes,trunk,spines:nodes.map((n,i)=>i>trunk&&r()<.42?(r()<.5?-1:1)*(.6+.6*r()):0),carry:[],loaded:0}
}
function plant(idea){
  const part=226/(TEAM.length-1)*Math.PI/180,from=157*Math.PI/180
  arms=TEAM.map(([name,phase],i)=>{const first=i-i%3,stem=from+part*(first+1);return {name,phase,angle:from+part*i,n:0,...grow(idea+name,from+part*i,part,name==='Build it?',stem)}})
  arms.stems=[0,3,6,9,12].map(i=>from+part*(i+1));since=performance.now();axon=0
}
const stateOf=o=>!stage||o.phase<stage?'done':o.phase>stage?'pending':stage===3?'turn':'working'
// How thick each piece is: it carries everything that has grown beyond it
function load(o,n){if(o.loaded!==n){o.loaded=n;const c=o.carry=new Float32Array(o.nodes.length);for(let i=n-1;i>0;i--){c[i]+=1;const p=o.nodes[i][2];if(p>=0)c[p]+=c[i]}}return o.carry}

function draw(ms){
  const W=plate.clientWidth,H=plate.clientHeight,D=Math.min(2,devicePixelRatio||1);if(!W||!H)return false
  if(plate.width!==Math.round(W*D)||plate.height!==Math.round(H*D)){plate.width=Math.round(W*D);plate.height=Math.round(H*D)}
  const still=calm.matches,now=performance.now()-since;let busy=false;if(!still)beat+=ms/1000
  const L=wide.matches?W*.445:0,w=W-L-(wide.matches?16:0),tight=w<620,room=tight?92:122,top=wide.matches?64:6,h=H-top-(wide.matches?24:0)
  const up=h*(wide.matches?.6:tight?.63:.56),ry=Math.max(60,Math.min((up-30)/1.05,(w/2-room)*1.25)),rx=Math.max(60,Math.min(w/2-room,ry*1.3)),X=L+w/2,Y=Math.min(top+up,top+h/2+ry*.42),U=Math.min(rx,ry)/260
  const px=n=>X+n[0]*rx,py=n=>Y+n[1]*ry
  g.setTransform(D,0,0,D,0,0);g.clearRect(0,0,W,H);g.lineCap=g.lineJoin='round'

  // The tail: one segment for each step from a finished build to the App Store
  const want=stage===0||stage===7?STEPS:0,wait=stage?300:2600
  if(still)axon=want;else if(axon>want){axon=Math.max(want,axon-ms/60);busy=true}else if(axon<want){if(now>wait)axon=Math.min(want,axon+ms/(stage?260:110));busy=true}
  const low=Math.min(H-20,Math.max(Y+ry*.5+(tight?30:48),Math.min(top+h-22,Y+ry*.95))),end=X+Math.min(L+w-X-(tight?22:40),rx*1.35),P=[[X,Y],[X-rx*.05,low+ry*.06],[X+rx*.02,low],[end,low]]
  const on=t=>{const u=1-t,f=i=>u*u*u*P[0][i]+3*u*u*t*P[1][i]+3*u*t*t*P[2][i]+t*t*t*P[3][i];return [f(0),f(1)]},walk=[0]
  for(let i=1;i<=80;i++){const a=on((i-1)/80),b=on(i/80);walk.push(walk[i-1]+Math.hypot(b[0]-a[0],b[1]-a[1]))}
  const go=f=>{const l=f*walk[80];let i=1;while(i<80&&walk[i]<l)i++;return on((i-1+(l-walk[i-1])/(walk[i]-walk[i-1]||1))/80)}
  const reached=!stage||stage>5
  g.beginPath();for(let i=0;i<=60;i++)g.lineTo(...on(i/60));g.strokeStyle=reached&&(stage||axon>0)?INK:PENCIL;g.lineWidth=2.4*U+.6;g.stroke()
  const type=tight?12.5:14;let next=null
  for(let i=0;i<STEPS;i++){
    const f=.32+.64*(i+.5)/STEPS,half=.24/STEPS,a=go(f-half),b=go(f+half),full=i<Math.floor(axon+.001),turn=stage===6&&!i,wd=Math.max(8,12*U),seg=(c,l)=>{g.beginPath();g.moveTo(...a);g.lineTo(...b);g.strokeStyle=c;g.lineWidth=l;g.stroke()}
    seg(full?INK:turn?YES:'#AAB3AC',wd);if(!full)seg(PAPER,wd-(turn?4.4:3.4));if(turn)next=a
  }
  g.font=`600 ${type}px Archivo,system-ui`;g.textBaseline='middle';g.textAlign='right'
  g.fillStyle=reached?INK:'#6B747B';g.fillText('App Store',end,low-14*U-12)
  if(next){g.fillStyle='#0A7552';g.fillText('Try it in Expo Go',next[0]-16,next[1]+4)}

  // The branches: all of them in pencil, then the ink that is on them so far
  const stroke=(o,n,color,thick)=>{
    const c=thick&&load(o,n),pens=new Map()
    for(let i=1;i<n;i++){const l=thick?Math.round((.7+.44*Math.sqrt(c[i]))*3)/3:1;if(!pens.has(l))pens.set(l,new Path2D());const p=pens.get(l),q=o.nodes[i],a=o.nodes[q[2]];p.moveTo(px(a),py(a));p.lineTo(px(q),py(q))}
    g.strokeStyle=color;for(const [l,p] of pens){g.lineWidth=Math.max(.7,l*U);g.stroke(p)}
  }
  let turn=0,done=0
  for(const o of arms){
    const s=o.state=stateOf(o),all=o.nodes.length,goal=s==='pending'?0:s==='working'?Math.round(all*.86):all,late=stage?120*turn:150*arms.indexOf(o);if(s==='working')turn++
    if(still)o.n=goal;else if(o.n>goal){o.n=Math.max(goal,o.n-all*ms/450);busy=true}else if(o.n<goal){if(now>late||s==='done'&&stage)o.n=Math.min(goal,o.n+all*ms/(s==='done'&&stage?500:1500));busy=true}
    if(s==='done'&&o.n===goal&&o.phase!==3)done++
    if(o.n<all)stroke(o,all,PENCIL,false)
  }
  for(const o of arms){
    const n=Math.round(o.n),s=o.state,gate=o.phase===3;g.globalAlpha=1
    if(n>1)stroke(o,n,s==='turn'?YES:INK,!gate)
    if(gate){
      const e=o.nodes.at(-1),R=7*U+2,full=s==='done'&&n===o.nodes.length;g.beginPath();g.arc(px(e),py(e),R,0,6.3);g.fillStyle=full?INK:PAPER;g.fill();g.strokeStyle=full?INK:s==='turn'?YES:'#AAB3AC';g.lineWidth=2;g.stroke()
      if(s==='turn'){const k=still?.4:beat*.7%1;g.globalAlpha=1-k;g.beginPath();g.arc(px(e),py(e),R+k*18,0,6.3);g.stroke();busy||=!still}
      continue
    }
    if(n<3)continue
    g.beginPath();for(let i=o.trunk;i<n;i++){const v=o.spines[i];if(!v)continue;const q=o.nodes[i],p=o.nodes[q[2]],dx=px(q)-px(p),dy=py(q)-py(p),l=Math.hypot(dx,dy)||1,z=v*3.4*U;g.moveTo(px(q),py(q));g.lineTo(px(q)-dy/l*z,py(q)+dx/l*z)}
    g.strokeStyle=INK;g.lineWidth=Math.max(.5,.7*U);g.stroke()
    if(s==='working'){  // wet ink at the newest twigs, and a signal running back to the cell
      g.strokeStyle=g.fillStyle=BUSY;g.lineWidth=2.6*U+.4;g.beginPath();for(let i=Math.max(1,n-16);i<n;i++){const q=o.nodes[i],p=o.nodes[q[2]];g.moveTo(px(p),py(p));g.lineTo(px(q),py(q))}g.stroke()
      const way=[];for(let i=n-1;i>=0;i=o.nodes[i][2])way.push(o.nodes[i])
      const f=(still?.5:(beat*.5+o.angle)%1)*(way.length-1),i=Math.floor(f),p=way[i],q=way[Math.min(way.length-1,i+1)];g.beginPath();g.arc(px(p)+(px(q)-px(p))*(f-i),py(p)+(py(q)-py(p))*(f-i),3.6*U+1,0,6.3);g.fill();busy||=!still
    }
  }
  // The cell body, drawn out towards everything that leaves it
  g.globalAlpha=1;const R=Math.max(30,Math.min(rx,ry)*CELL),out=[...arms.stems,Math.PI*.52];g.beginPath()
  for(let i=0;i<=180;i++){const t=i/180*Math.PI*2;let k=1;for(const [j,a] of out.entries()){const d=Math.abs(Math.atan2(Math.sin(t-a),Math.cos(t-a)));k+=(.34+.12*Math.sin(j*2.7))*Math.exp(-d/.13)}k+=.035*Math.sin(t*3+1)+.02*Math.sin(t*5);g.lineTo(X+Math.cos(t)*R*k,Y+Math.sin(t)*R*k*.94)}
  g.fillStyle=INK;g.fill();g.textAlign='center';g.fillStyle=PAPER;g.font=`600 ${Math.max(20,R*.5)}px Archivo,system-ui`;g.fillText(done,X,Y-6);g.fillStyle='#C9CFC9';g.font=`500 ${Math.max(11.5,R*.22)}px Archivo,system-ui`;g.fillText('of 14',X,Y+Math.max(12,R*.32))

  // Names stand round the drawing like the labels of a plate, and move apart where they would touch
  g.font=`600 ${type}px Archivo,system-ui`
  const tags=arms.map(o=>{const c=Math.cos(o.angle),s=Math.sin(o.angle),tw=g.measureText(o.name).width+8,th=type+6;return {o,w:tw,h:th,x:Math.max(L+12+tw/2,Math.min(L+w-4-tw/2,X+c*rx*1.05+c*tw/2)),y:Y+s*ry*1.05+s*th/2}})
  for(let k=0;k<30;k++)for(let i=0;i<tags.length;i++)for(let j=i+1;j<tags.length;j++){const a=tags[i],b=tags[j],dy=(a.h+b.h)/2-Math.abs(a.y-b.y);if(dy<=0||Math.abs(a.x-b.x)>=(a.w+b.w)/2+4)continue;const s=(a.y<=b.y?-1:1)*dy/2;a.y=Math.max(top+a.h/2,a.y+s);b.y=Math.max(top+b.h/2,b.y-s)}
  for(const t of tags){const s=t.o.state;g.fillStyle=s==='turn'?'#0A7552':s==='pending'||!t.o.n?'#6B747B':INK;g.fillText(t.o.name,t.x,t.y);if(s==='working'){g.fillStyle=BUSY;g.beginPath();g.arc(t.x-t.w/2-3,t.y-1,3.2,0,6.3);g.fill()}}
  return busy
}
function spin(ts){if(ts-last>=24){const more=draw(Math.min(400,ts-last));last=ts;if(!more||!seen){running=false;return}}requestAnimationFrame(spin)}
function wake(){if(calm.matches)draw(0);else if(!running&&seen){running=true;last=performance.now();requestAnimationFrame(spin)}}

// The stage of the run is the last part of the story whose top has passed the reading line
const parts=[...document.querySelectorAll('[data-stage]')]
function follow(){
  const line=innerHeight*(wide.matches?.55:.74);let s=0;for(const p of parts)if(p.getBoundingClientRect().top<line)s=+p.dataset.stage
  if(s!==stage){stage=s;since=performance.now();wake()}
}
addEventListener('scroll',follow,{passive:true});calm.addEventListener('change',wake)
new ResizeObserver(()=>{follow();wake()}).observe(plate)
new IntersectionObserver(e=>{seen=e.at(-1).isIntersecting;if(seen)wake()}).observe(plate)
document.fonts.ready.then(wake)

const idea=$('idea')
$('try').onsubmit=e=>{
  e.preventDefault();const text=idea.value.trim();if(!text){$('said').textContent='Type an idea first, in a few words.';idea.focus();return}
  plant(text);$('cmd').textContent='/idea-to-app '+text;$('said').textContent='Drawn. The same idea always grows the same way. Nothing is built, and your words stay in this page.';wake()
  if(!wide.matches){idea.blur();$('stage').scrollIntoView({block:'end'})}
}
for(const b of document.querySelectorAll('.line button'))b.onclick=async()=>{
  const code=b.previousElementSibling
  try{await navigator.clipboard.writeText(code.textContent);b.textContent='Copied'}
  catch{getSelection().selectAllChildren(code);b.textContent='Selected'}
  setTimeout(()=>b.textContent='Copy',2000)
}
plant(idea.value.trim());follow();wake()

// The public walkthrough has no connection to the local dashboard.
const ticketSteps=[
  [$('ticket-title').textContent,$('ticket-note').textContent,'Plan the fix'],
  ['Two independent changes','One developer can stream the export while another fetches the rows in pages. Review the split before either starts.','Approve plan'],
  ['Two developers work in parallel','Each agent edits its own files in a separate Git worktree. Both patches are ready to combine.','Combine and test'],
  ['The export passes its tests','The combined patch exports all 12,001 rows in the sample report. The test command finished with exit code 0.','Review changes'],
  ['The reviewer approves the fix','The reviewer found no issues in the combined patch. The changes are ready, and nothing has been pushed.','Prepare to ship'],
  ['Ship FIX-42?','In Ticket Watch, confirming would commit the fix, push the branch, open a Bitbucket pull request and update Jira.','Confirm sample PR'],
  ['Pull request #42 opened','The sample ticket is now in Code Review. The pull request includes the fix, test results and a note on what caused the failure.','Replay demo']
]
let ticketStep=0
const sampleMap=ticketMap()
const sampleRoles=[
  ['jira','Jira',0,'FIX-42 covers reports that stop at 10,000 rows.'],
  ['plan','Planner',1,'Split the export and query into two independent tasks.'],
  ['dev','Dev 1',2,'Stream rows into the CSV file as they arrive.'],
  ['dev','Dev 2',2,'Fetch the report in pages until every row is returned.'],
  ['merge','Combine',3,'Merge both patches in a separate Git worktree.'],
  ['test','Tests',3,'Check that all 12,001 rows reach the exported file.'],
  ['review','Review',4,'Inspect the combined patch and its test results.'],
  ['pr','PR',5,'Open pull request #42 in Bitbucket and update Jira.']
]
function drawSample(index){
  const items=sampleRoles.map(([kind,name,step,detail])=>{
    const mode=step<index||step===index&&[3,4].includes(step)?'done':step>index?'pending':step===1||step===5?'turn':'working'
    return {kind,name,detail,mode,status:{done:'Done',working:'Active',turn:'Awaiting approval',pending:'Waiting'}[mode]}
  })
  const map=sampleMap('FIX-42',items,$('ticket-map'))
  if(!map.isConnected)$('ticket-views').append(map)
}
function showTicketStep(index){
  ticketStep=index
  const [title,note,button]=ticketSteps[index]
  $('ticket-title').textContent=title
  $('ticket-note').textContent=note
  $('ticket-next').textContent=button
  $('ticket-back').hidden=index===0
  $('ticket-back').textContent=index===5?'Cancel':'Back'
  if(!index)$('ticket-next').focus({preventScroll:true})
  Array.from($('ticket-map').children).forEach((node,i)=>{
    node.classList.toggle('passed',i<index)
    if(i===index)node.setAttribute('aria-current','step')
    else node.removeAttribute('aria-current')
  })
  $('ticket-map').lastElementChild.firstElementChild.textContent=index===6?'PR #42 opened':'Pull request'
  drawSample(index)
}
drawSample(0)
$('ticket-next').onclick=()=>showTicketStep((ticketStep+1)%ticketSteps.length)
$('ticket-back').onclick=()=>showTicketStep(ticketStep-1)

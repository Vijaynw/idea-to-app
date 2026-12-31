// Swarm shares the dashboard's drawing tools, but has its own selection, camera and data.
{
  const atlas=$('atlas'),space=$('space'),signals=$('signals'),feed=$('feed')
  const colors={'Claude Code':'#b84a20',Codex:'#285dc0',Devin:'#087669',MCP:'#7041be'}
  const icons={'Claude Code':'M12 2v20M2 12h20M5 5l14 14M5 19 19 5M8 3l8 18M3 8l18 8M3 16 21 8M8 21l8-18',
    Codex:'M3 6a3 3 0 0 1 3-3h12a3 3 0 0 1 3 3v12a3 3 0 0 1-3 3H6a3 3 0 0 1-3-3zM7 8l4 4-4 4m6 0h4',
    Devin:'M3 8h18v10a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2zM12 8V4M10 4h4M8 13v2m8-2v2',
    MCP:'M3 4h18v6H3zM3 14h18v6H3zM7 7h.1M7 17h.1M13 7h4M13 17h4',
    request:'M4 12h16m-6-6 6 6-6 6',response:'M20 12H4m6-6-6 6 6 6',
    agent:'M7 6a3 3 0 1 1 6 0 3 3 0 1 1-6 0M4 20v-2a6 6 0 0 1 12 0v2m2-14v6m-3-3h6',
    message:'M4 4h16v12H9l-5 4zM8 9h8m-8 3h4',spawn:'M5 4v12a3 3 0 0 0 3 3h11m-5-5 5 5-5 5M5 9h10l4-4',
    result:'M4 12h12a4 4 0 0 0 4-4V4M9 7l-5 5 5 5',call:'M5 19 19 5M7 5h12v12'}
  const verbs={spawn:'Delegated to',message:'Messaged',result:'Returned to',call:'Called',wait:'Checked',close:'Stopped',request:'Requested from',response:'Replied to'}
  const names={spawn:'Delegation',message:'Message',result:'Result',call:'Session call',wait:'Status check',close:'Stop',request:'MCP request',response:'MCP response'}
  const hidden=new Set(),positions=new Map(),buttons=new Map(),offsets=new Map()
  const wires=new Map()
  const speech=$('speech'),swarm=$('swarm')
  const speaking=new Map(),lastReplay=new Map()
  const route=e=>[e.source,e.target].sort().join('|')
  let bubbles=false,frame=0,queued=[],previousPanel=true
  let moving=0
  let raw,snapshot,visible=new Map(),edges=[],focus='',pair=null,onlyLinks=false,paused=false,loading=false,drag=null
  let camera={x:0,y:0,k:1},fitMap=true,bounds,graphKey='',lastFeed=''
  const shortId=n=>n.id.split(':').at(-1).slice(-6)
  const server=n=>n.tool==='MCP'
  const label=n=>server(n)?n.name:(n.parent?n.name||'Subagent':n.repo||n.tool)+(n.host?' @'+n.host:'')
  const identify=n=>server(n)?n.id.slice(4):label(n)+' · '+shortId(n)
  const stateOf=n=>n.done?'Finished':snapshot.now-n.at>600?'Quiet':'Active'
  const plural=(num,word)=>num+' '+word+(num===1?'':'s')
  const eventId=e=>JSON.stringify([e.source,e.target,e.kind,e.at,e.call])
  const serverId=e=>e.kind==='request'?e.target:e.source
  const callerId=e=>e.kind==='request'?e.source:e.target
  const callId=e=>callerId(e)+'|'+e.call
  const duration=ms=>ms<1000?ms+' ms':Number((ms/1000).toFixed(2))+' s'
  function mcpSummary(e,details=false){
    const parts=[e.method]
    if(e.kind==='request'){
      parts.push(plural(e.arguments,'argument'))
      if(details&&e.pending)parts.push('No reply recorded')
    }else{
      parts.push(e.error?'Failed':'Returned')
      if(e.ms!=null)parts.push((e.batch?'Batch ':'')+duration(e.ms))
      else if(details)parts.push('Timing unavailable')
      if(e.blocks!=null)parts.push(plural(e.blocks,'content block'))
    }
    return parts.join(' · ')
  }
  const timeOf=at=>new Date(at*1000).toLocaleTimeString([],{hour:'2-digit',minute:'2-digit',second:'2-digit',hour12:false})
  const actionButton=(text,act)=>{const b=el('button','',text);b.onclick=act;return b}
  const aliases=new Map()
  try{
    for(const [a,b] of JSON.parse(localStorage.getItem('swarm.aliases')||'[]')){
      if(/^MCP:[\w.-]+$/.test(a)&&/^MCP:[\w.-]+$/.test(b)&&a!==b)aliases.set(a,b)
    }
  }catch{}
  function groupedServers(data){
    if(!aliases.size)return data
    const nodes=new Map()
    for(const n of data.nodes){
      const id=aliases.get(n.id)
      if(id)nodes.set(id,{...n,id,name:id.slice(4)})
      else nodes.set(n.id,n)
    }
    const events=data.events.map(e=>{
      if(!e.method||!aliases.has(serverId(e)))return e
      return {...e,alias:serverId(e),source:aliases.get(e.source)||e.source,target:aliases.get(e.target)||e.target}
    })
    return {...data,nodes:[...nodes.values()],events}
  }
  function linkServers(from,to){
    for(const [alias,group] of aliases)if(group===from){
      if(to)aliases.set(alias,to)
      else aliases.delete(alias)
    }
    if(to)aliases.set(from,to)
    try{localStorage.setItem('swarm.aliases',JSON.stringify([...aliases]))}catch{}
    snapshot=groupedServers(raw);fitMap=true;hidden.delete(to);$('nodeInfo').dataset.key=''
    chooseNode(to||from)
  }
  const brainArt=new Map()
  // Draw the same branching ink as Brain once per tool, even with dozens of sessions.
  function arbor(tool){
    if(!brainArt.has(tool)){
      const c=el('canvas'),g=c.getContext('2d')
      c.width=c.height=480;g.translate(240,240);g.scale(2.35,2.35);g.lineCap='round'
      for(let i=0;i<13;i++){
        const a=i*Math.PI*2/13,o=grow(tool+i,a,Math.PI*2/13,false,a)
        const carry=load(o,o.nodes.length),pens=[new Path2D(),new Path2D(),new Path2D()]
        for(let j=1;j<o.nodes.length;j++){
          const [x,y,p]=o.nodes[j],start=o.nodes[p],pen=pens[carry[j]>60?2:carry[j]>8?1:0]
          pen.moveTo(start[0]*100,start[1]*100);pen.lineTo(x*100,y*100)
          if(!carry[j]&&j%8===0){g.beginPath();g.arc(x*100,y*100,1.45,0,7);g.fillStyle=colors[tool];g.fill()}
        }
        pens.forEach((p,j)=>{g.lineWidth=[.65,1.15,1.9][j];g.strokeStyle=colors[tool]+['9e','cc','ff'][j];g.stroke(p)})
      }
      brainArt.set(tool,c.toDataURL())
    }
    const img=el('img','arbor');img.alt='';img.src=brainArt.get(tool);return img
  }

  function arrange(groups,servers){
    positions.clear()
    const w=atlas.clientWidth,h=atlas.clientHeight,count=groups.size
    if(!count)return
    const clusters=[...groups].map(([id,kids])=>{
      const r=kids.length?Math.max(174,30*kids.length):0
      return {id,kids,r,width:Math.max(270,r*2+140),height:kids.length<3?282:r*1.5+118}
    })
    let best=0,layout
    for(let cols=1;cols<=count;cols++){
      const rows=[]
      for(let i=0;i<count;i+=cols){
        const row=clusters.slice(i,i+cols)
        rows.push({row,width:row.reduce((v,c)=>v+c.width,0),height:Math.max(...row.map(c=>c.height))})
      }
      const gridWidth=Math.max(...rows.map(r=>r.width)),gridHeight=rows.reduce((v,r)=>v+r.height,0)
      // Reserve rows below the sessions for shared servers, outside any one brain.
      for(let across=1;across<=Math.max(1,servers.length);across++){
        const width=Math.max(gridWidth,across*200),height=gridHeight+Math.ceil(servers.length/across)*144
        const score=Math.min(w/width,(h-65)/height)
        if(!layout||score>best||score===best&&height<bounds.height){best=score;layout=rows;bounds={width,height,across}}
      }
    }
    let top=0
    for(const {row,width,height} of layout){
      let left=(bounds.width-width)/2
      for(const {id,kids,r,width} of row){
        const x=left+width/2,y=top+height/2+(kids.length<3?-15:8),shift=offsets.get(id)||{x:0,y:0}
        positions.set(id,{x:x+shift.x,y:y+shift.y})
        kids.forEach((kid,i)=>{
          const a=kids.length===1?-.33:Math.PI*.91+Math.PI*1.18*i/(kids.length-1)
          const d=offsets.get(kid)||{x:0,y:0}
          positions.set(kid,{x:x+shift.x+r*Math.cos(a)+d.x,y:y+shift.y+r*.83*Math.sin(a)+d.y})
        })
        left+=width
      }
      top+=height
    }
    const {across}=bounds
    servers.forEach((id,i)=>{
      const row=Math.floor(i/across),count=Math.min(across,servers.length-row*across)
      const d=offsets.get(id)||{x:0,y:0}
      const spacing=Math.min(300,bounds.width/count)
      positions.set(id,{x:bounds.width/2+(i%across-(count-1)/2)*spacing+d.x,y:top+52+row*144+d.y})
    })
    if(fitMap)fitAll()
  }
  function transform(ease=false){
    const {x,y,k}=camera
    space.classList.toggle('ease',ease)
    space.classList.toggle('compact',k<.68)
    space.classList.toggle('tinyMap',k<.31)
    space.style.setProperty('--readable',Math.min(2.5,Math.max(1,.81/k)))
    space.style.transform='translate('+x+'px,'+y+'px) scale('+k+')'
    $('scale').textContent=Math.round(k*100)+'%'
    $('scale').setAttribute('aria-label','Reset zoom, currently '+$('scale').textContent)
    if(speaking.size&&(paused||calm.matches))followSpeech()
  }
  function fitAll(){
    if(!bounds)return
    const w=atlas.clientWidth,h=atlas.clientHeight,k=Math.min(1.55,(w-16)/bounds.width,(h-76)/bounds.height)
    camera={k,x:(w-k*bounds.width)/2,y:(h-k*bounds.height)/2-12};fitMap=true;transform(true)
  }
  function magnify(k,x=atlas.clientWidth/2,y=atlas.clientHeight/2){
    k=Math.min(3,Math.max(.08,k))
    camera={x:x-(x-camera.x)*k/camera.k,y:y-(y-camera.y)*k/camera.k,k};fitMap=false;transform()
  }
  function center(ids){
    const points=ids.map(id=>positions.get(id)).filter(Boolean)
    if(!points.length)return
    const xs=points.map(p=>p.x),ys=points.map(p=>p.y),w=atlas.clientWidth,h=atlas.clientHeight
    const k=Math.min(1.4,w/(Math.max(...xs)-Math.min(...xs)+260),(h-70)/(Math.max(...ys)-Math.min(...ys)+268))
    camera={x:w/2-k*(Math.max(...xs)+Math.min(...xs))/2,y:h/2-22-k*(Math.max(...ys)+Math.min(...ys))/2,k}
    fitMap=false;transform(true)
  }

  function chooseNode(id,link=null,reveal=false){
    stopSpeech()
    focus=id;pair=link
    if(reveal)center(link?[link.source,link.target]:[id])
    render()
  }
  function makeNode(n){
    const b=el('button','neuron'),orb=el('span','orb'),caption=el('span','caption')
    b.style.setProperty('--accent',colors[n.tool])
    b.style.setProperty('--phase',-chance(n.id)()*5+'s')
    b.classList.toggle('serverNode',server(n))
    if(!n.parent&&!server(n))orb.append(arbor(n.tool))
    orb.insertAdjacentHTML('beforeend',pic(icons[n.parent?'agent':n.tool]))
    caption.append(el('b'),el('small'));b.append(orb,caption)
    b.onclick=()=>{
      if(server(n)&&focus!==n.id)showPanel(true)
      chooseNode(focus===n.id&&!pair?'':n.id,null,camera.k<.68&&!server(n))
    }
    b.onfocus=()=>{if(b.matches(':focus-visible')&&!drag)center([n.id])}
    b.dataset.id=n.id;$('neurons').append(b)
    return b
  }
  function drawNodes(previous){
    const near=new Set([focus])
    for(const e of pair?[pair]:edges)if(e.source===focus||e.target===focus){near.add(e.source);near.add(e.target)}
    for(const [id,b] of buttons)if(!visible.has(id)){
      buttons.delete(id);b.inert=true
      if(paused||calm.matches)b.remove()
      else b.animate({opacity:0},{duration:180,easing:'ease-in'}).onfinish=()=>b.remove()
    }
    for(const [id,n] of visible){
      const b=buttons.get(id)||makeNode(n),state=stateOf(n)
      buttons.set(id,b)
      b.classList.toggle('dim',!!focus&&!near.has(id))
      b.classList.toggle('agentNode',!!n.parent);b.classList.toggle('busy',state==='Active')
      if(b.dataset.at&&Number(b.dataset.at)!==n.at&&!paused&&!calm.matches){
        b.querySelector('.orb').animate({scale:[1,1.18,1]},{duration:560,easing:'ease-out',composite:'add'})
      }
      b.dataset.at=n.at
      b.setAttribute('aria-pressed',focus===id||pair?.target===id)
      b.title=identify(n)+' · '+n.tool+' · '+state+' · '+n.action
      b.setAttribute('aria-label',b.title)
      b.querySelector('b').textContent=label(n)
      const small=b.querySelector('small')
      if(server(n))small.replaceChildren(el('strong','','MCP · '),document.createTextNode(plural(n.callers,'caller')))
      else if(n.parent)small.textContent=state
      else small.replaceChildren(el('strong','',n.tool),document.createTextNode(' · '+shortId(n)))
    }
    if(!previous?.size||paused||calm.matches)return positionNodes()
    // Move the endpoints and their wires together when the map regroups.
    const start=performance.now(),destinations=new Map(positions)
    function glide(now){
      const t=1-Math.pow(1-Math.min(1,Math.max(0,now-start)/360),3)
      for(const [id,p] of destinations){
        const from=previous.get(id)||previous.get(visible.get(id).parent)
        if(from)positions.set(id,{x:from.x+(p.x-from.x)*t,y:from.y+(p.y-from.y)*t})
      }
      positionNodes()
      moving=t<1?requestAnimationFrame(glide):0
    }
    glide(start)
  }
  function positionNodes(){
    for(const [id,p] of positions)buttons.get(id).style.transform='translate('+p.x+'px,'+p.y+'px)'
    const grouped=new Map()
    for(const e of edges){
      const key=route(e)
      if(!grouped.has(key))grouped.set(key,[])
      grouped.get(key).push(e)
    }
    const used=new Set()
    const paths=[]
    for(const group of grouped.values()){
      const hit=pair&&group.find(e=>eventId(e)===eventId(pair))
      const active=speaking.size?group.filter(e=>speaking.has(eventId(e))):[]
      if(!active.length)paths.push({e:hit||group[0],hit,offset:0})
      else active.forEach((e,i)=>paths.push({e,hit,offset:36*(i-(active.length-1)/2)}))
    }
    for(const {e,hit,offset} of paths){
      const a=positions.get(e.source),b=positions.get(e.target),dx=b.x-a.x,dy=b.y-a.y,l=Math.hypot(dx,dy)
      if(l<55)continue
      const selected=hit||(!pair&&(focus===e.source||focus===e.target)),dim=focus&&!selected
      const msg=['message','call'].includes(e.kind),reply=e.kind==='result'||e.kind==='response'
      const color=e.error?'#c1333e':e.kind==='request'?colors.MCP:msg?'#c56400':reply?'#08785b':'#808992'
      const parent=positions.get(visible.get(e.source).parent)
      const sibling=parent&&parent===positions.get(visible.get(e.target).parent)
      const bend=(sibling?Math.sign(dy*(parent.x-a.x)-dx*(parent.y-a.y))*l*.38:Math.min(60,l*.15))+offset
      const mx=(a.x+b.x)/2-dy/l*bend,my=(a.y+b.y)/2+dx/l*bend
      const end=Math.atan2(b.y-my,b.x-mx),r=visible.get(e.target).parent?23:server(visible.get(e.target))?31:38
      const x=b.x-r*Math.cos(end),y=b.y-r*Math.sin(end),d='M'+a.x+' '+a.y+' Q'+mx+' '+my+' '+x+' '+y
      // Keep each signal alive across polls, selection changes and dragging.
      const id=eventId(e)
      used.add(id)
      let wire=wires.get(id)
      if(!wire){
        wire=document.createElementNS(signals.namespaceURI,'g')
        wire.innerHTML='<path class="edge"/><path class="packet halo" pathLength="100"/><path class="packet" pathLength="100"/>'+
          '<path d="M-9 -4L0 0 -9 4Z" fill="currentColor"/><text/><path class="hit"><title/></path>'
        wire.setAttribute('color',color)
        wire.style.setProperty('--phase',-chance(id)()*4+'s')
        wire.firstChild.classList.toggle('reply',reply)
        wire.lastChild.firstChild.textContent=names[e.kind]+(e.method?' · '+mcpSummary(e):'')
        wire.lastChild.onclick=()=>chooseNode(e.source,e)
        signals.append(wire);wires.set(id,wire)
      }
      const [line,halo,packet,arrow,text,area]=wire.children
      wire.classList.toggle('recent',!!selected||snapshot.now-e.at<20)
      wire.classList.toggle('speaking',speaking.has(id))
      wire.classList.toggle('dim',!!dim)
      if(line.getAttribute('d')!==d){
        for(const path of [line,halo,packet,area])path.setAttribute('d',d)
        arrow.setAttribute('transform','translate('+x+' '+y+') rotate('+end*180/Math.PI+')')
        text.setAttribute('x',(a.x+x+2*mx)/4);text.setAttribute('y',(a.y+y+2*my)/4-7)
      }
      const caption=!speaking.has(id)&&l>312&&(selected||msg)?names[e.kind]:''
      if(text.textContent!==caption)text.textContent=caption
    }
    for(const [id,wire] of wires)if(!used.has(id)){wire.remove();wires.delete(id)}
    if(speaking.size&&(paused||calm.matches))followSpeech()
  }
  async function readExchange({source,target,at,kind}){
    const res=await fetch('/swarm/message?'+new URLSearchParams({source,target,at,kind}),{headers:{'X-Swarm':'1'}})
    if(!res.ok)return ''
    return await res.json()
  }
  function stopSpeech(){
    cancelAnimationFrame(frame)
    speaking.clear();queued=[];lastReplay.clear();speech.replaceChildren()
  }
  function exchanges(){
    return pair?[pair]:edges.filter(e=>!focus||e.source===focus||e.target===focus)
  }
  function replayOrder(list){
    const history=list.filter(e=>e.readable||e.method)
    if(!history.length)return list
    // Keep the two directions together even when several calls ran in parallel.
    const calls=new Map(),ordered=[]
    for(const e of history){
      if(!e.method){ordered.push(e);continue}
      const key=callId(e)
      if(!calls.has(key)){calls.set(key,[]);ordered.push(calls.get(key))}
      if(e.kind==='request')calls.get(key).unshift(e)
      else calls.get(key).push(e)
    }
    return ordered.flat()
  }
  function startSpeech(e,replay){
    const id=eventId(e),from=visible.get(e.source),to=visible.get(e.target)
    const b=el('button','bubble'),tool=e.method?visible.get(callerId(e)).tool:from.tool
    const who=label(from)===label(to)?identify:label
    const heading=(replay?'Replay':'Live')+' · '+names[e.kind]+' · '+tool+' · '+timeOf(e.at)
    const body=el('span','',e.method?mcpSummary(e):verbs[e.kind]+' '+label(to))
    b.append(el('small','',heading),el('b','',who(from)+' → '+who(to)),body)
    b.classList.toggle('live',!replay)
    b.style.setProperty('--accent',e.error?'#ff7884':e.method?'#c1a3ff':colors[from.tool])
    const current={id,event:e,replay,b,travel:e.method?3600:6000,elapsed:0}
    b.hidden=true
    speaking.set(id,current);speech.append(b)
    b.onclick=()=>{
      showPanel(true);chooseNode(e.source,e,true)
      if(e.readable&&$('nodeInfo').querySelector('.messageBody')?.hidden)$('nodeInfo').querySelector('.actions button').click()
    }
    if(e.readable)readExchange(e).catch(()=>'').then(text=>{
      if(speaking.get(id)!==current)return
      body.textContent=text?.trim().slice(0,320)||'Message unavailable'
      if(paused||calm.matches)followSpeech()
    })
  }
  // Every live exchange gets its own packet. Only a reply waits for its own request.
  function syncSpeech(){
    if(!bubbles||document.hidden||!swarming)return
    const list=exchanges(),eligible=new Map(list.map(e=>[eventId(e),e]))
    const incoming=queued.map(q=>eligible.get(q.id)).filter(Boolean)
    const liveRoutes=new Set(incoming.map(route))
    const busy=new Set(),pending=new Set()
    queued=[]
    for(const [id,s] of speaking){
      const key=route(s.event)
      if(!eligible.has(id)||s.replay&&liveRoutes.has(key)){
        s.b.remove();speaking.delete(id);continue
      }
      busy.add(key)
      if(s.event.kind==='request')pending.add(callId(s.event))
    }
    for(const e of incoming){
      if(e.kind==='response'&&pending.has(callId(e))){queued.push({id:eventId(e)});continue}
      if(e.kind==='request')pending.add(callId(e))
      if(!speaking.has(eventId(e)))startSpeech(e,false)
      busy.add(route(e))
    }
    // Keep quiet links moving, but only replays have a screen-space limit.
    const history=new Map(),capacity=Math.max(2,Math.min(8,Math.floor(atlas.clientWidth*atlas.clientHeight/127000)))
    for(const [id,s] of speaking){
      if(speaking.size<=capacity)break
      if(s.replay){s.b.remove();speaking.delete(id)}
    }
    for(const e of replayOrder(list)){
      const key=route(e)
      if(busy.has(key))continue
      if(!history.has(key))history.set(key,[])
      history.get(key).push(e)
    }
    const ordered=[...history].sort(([a],[b])=>(lastReplay.get(a)?.at||0)-(lastReplay.get(b)?.at||0))
    for(const [key,items] of ordered){
      if(speaking.size>=capacity)break
      const last=lastReplay.get(key)?.id
      const e=items[(items.findIndex(v=>eventId(v)===last)+1)%items.length]
      startSpeech(e,true)
    }
    speech.classList.toggle('dense',speaking.size>3||atlas.clientWidth<600)
  }
  function followSpeech(){
    cancelAnimationFrame(frame)
    if(!speaking.size||document.hidden)return
    const now=performance.now(),bounds=atlas.getBoundingClientRect(),placed=[]
    for(const el of [$('mapTools'),$('mapKey')]){
      const r=el.getBoundingClientRect()
      if(r.width)placed.push({x:r.x-bounds.x,y:r.y-bounds.y,w:r.width,h:r.height})
    }
    const moving=!paused&&!calm.matches
    let changed=false
    const flights=[...speaking.values()].sort((a,b)=>Number(a.replay)-Number(b.replay))
    for(const [index,s] of flights.entries()){
      if(!paused&&s.tick)s.elapsed+=calm.matches?now-s.tick:Math.min(200,now-s.tick)
      s.tick=paused?0:now
      if(s.elapsed>=s.travel){
        lastReplay.set(route(s.event),{id:s.id,at:now})
        s.b.remove();speaking.delete(s.id);changed=true;continue
      }
      const wire=wires.get(s.id)
      if(wire&&wire!==s.wire){
        s.wire=wire
        wire.style.setProperty('--phase','0s')
        wire.style.setProperty('--speech-time',s.travel+'ms')
        for(const animation of wire.getAnimations({subtree:true}))if(animation.animationName==='transmit')animation.currentTime=s.elapsed
      }
      const packet=wire?.querySelector('.packet'),matrix=packet?.getScreenCTM()
      if(!matrix){s.b.hidden=true;continue}
      const progress=calm.matches ? .5 : Math.min(1,Math.abs(parseFloat(getComputedStyle(packet).strokeDashoffset))/100)
      const point=packet.getPointAtLength(packet.getTotalLength()*progress).matrixTransform(matrix)
      const x=point.x-bounds.left,y=point.y-bounds.top,b=s.b
      b.hidden=x<0||y<0||x>bounds.width||y>bounds.height
      if(b.hidden)continue
      const w=b.offsetWidth,h=b.offsetHeight
      // At a busy hub move to the nearest free row and keep a leader on the packet.
      const clamp=(v,max)=>Math.max(8,Math.min(v,max-8))
      const left=clamp(x-w/2,bounds.width-w)
      const sides=s.below?[true,false]:[false,true]
      let pos,best=Infinity
      // On narrow screens a central bubble can block both columns at once.
      if(bounds.width<600&&flights.length>2){
        const rows=Math.ceil(flights.length/2),cell=(bounds.height-100)/rows
        const top=36+Math.floor(index/2)*cell
        const t=top+Math.max(0,cell-h-9)*y/bounds.height
        const l=8+index%2*bounds.width/2+Math.max(0,bounds.width/2-w-16)*x/bounds.width
        pos={x:l,y:t,w,h,below:y<t+h/2}
      }
      const columns=pos?[]:[left,...placed.flatMap(r=>[r.x-w-10,r.x+r.w+10])]
      for(const l of columns){
        if(l<5||l+w>bounds.width-5||Math.abs(l-left)>best)continue
        const obstacles=placed.filter(r=>l<r.x+r.w+8&&l+w+8>r.x)
        for(const below of sides){
          let top=below?y+14:y-h-14
          for(let hit;(hit=obstacles.find(r=>top<r.y+r.h+8&&top+h+8>r.y));)
            top=below?hit.y+hit.h+10:hit.y-h-10
          if(top<5||top+h>bounds.height-5)continue
          const cost=Math.abs(l-left)+Math.abs(y-(below?top:top+h))+(below===s.below?0:24)
          if(cost<best){pos={x:l,y:top,w,h,below};best=cost}
        }
        if(best<=14)break
      }
      if(!pos)pos={x:left,y:clamp(y-h-12,bounds.height-h),w,h,below:false}
      s.below=pos.below;placed.push(pos)
      b.classList.toggle('below',pos.below)
      const tip=Math.max(12,Math.min(x-pos.x,w-12))
      const dx=x-pos.x-tip,dy=y-pos.y-(pos.below?0:h)
      b.style.setProperty('--tip',tip+'px')
      b.style.setProperty('--length',Math.hypot(dx,dy)+'px')
      b.style.setProperty('--angle',Math.atan2(dy,dx)+'rad')
      b.style.transform='translate('+pos.x+'px,'+pos.y+'px)'
    }
    if(changed){syncSpeech();positionNodes()}
    if(moving&&speaking.size)frame=requestAnimationFrame(followSpeech)
  }
  $('bubbles').innerHTML=pic(icons.message)+'Bubbles'
  $('bubbles').onclick=()=>{
    bubbles=!bubbles;queued=[]
    $('bubbles').setAttribute('aria-pressed',bubbles)
    $('bubbles').title=bubbles?'Hide message bubbles':'Show recorded agent messages on the map'
    if(!bubbles)stopSpeech()
    render()
  }
  calm.addEventListener('change',followSpeech)

  function info(){
    const box=$('nodeInfo'),n=visible.get(focus)
    box.hidden=!n
    if(!n){box.replaceChildren();box.dataset.key='';return}
    const others=server(n)&&!pair?snapshot.nodes.filter(server).map(a=>a.id).filter(id=>id!==n.id).sort():[]
    const key=JSON.stringify(pair||[n,stateOf(n),others])
    if(box.dataset.key===key)return
    box.dataset.key=key
    const close=actionButton('',()=>{chooseNode('');atlas.focus()})
    close.className='dismiss';close.setAttribute('aria-label','Clear selection');close.innerHTML=$('close').innerHTML
    const actions=el('div','actions')
    actions.append(actionButton('Focus',()=>center(pair?[focus,pair.target]:[focus])),actionButton('Hide from map',()=>{
      hidden.add(focus);fitMap=true;chooseNode('')
    }))
    const who=a=>a.tool+' · '+identify(a)
    box.replaceChildren(close,el('h2','',pair?names[pair.kind]+' · '+timeOf(pair.at):label(n)),
      el('p','',pair?who(n):server(n)?'MCP · '+plural(n.sessions,'session')+' · '+plural(n.callers,'caller'):n.tool+' · '+shortId(n)+' · '+stateOf(n)),
      el('p','',pair?verbs[pair.kind]+' '+who(visible.get(pair.target)):n.action+(n.at?' · '+timeOf(n.at):'')),actions)
    if(server(n)&&!pair){
      const linked=[...aliases].filter(([,id])=>id===n.id).map(([id])=>id.slice(4))
      if(linked.length){
        box.append(el('p','','Aliases · '+linked.join(', ')))
        actions.append(actionButton('Separate names',()=>linkServers(n.id,'')))
      }
      if(others.length){
        const select=el('select')
        select.setAttribute('aria-label','Link this MCP server to another name')
        select.append(new Option('Same server as…',''),...others.map(id=>new Option(id.slice(4),id)))
        select.onchange=()=>{if(select.value)linkServers(n.id,select.value)}
        actions.append(select)
      }
    }
    if(pair?.method){
      box.append(el('p','messageBody',mcpSummary(pair,true)))
      const other=edges.find(e=>e.method&&e.kind!==pair.kind&&callId(e)===callId(pair))
      if(other)actions.prepend(actionButton('View '+other.kind,()=>chooseNode(other.source,other,true)))
    }
    if(pair?.readable){
      const selected=pair,preview=el('p','messageBody')
      preview.hidden=true;box.append(preview)
      const read=actionButton('Read message',async()=>{
        if(!preview.hidden){preview.hidden=true;preview.textContent='';read.textContent='Read message';return}
        read.disabled=true
        try{
          preview.textContent=await readExchange(selected)||'This message is no longer available.'
        }catch{preview.textContent='Could not load this message.'}
        preview.hidden=false;read.textContent='Hide message';read.disabled=false
        preview.scrollIntoView({block:'nearest'})
      })
      actions.prepend(read)
    }
  }
  function activity(){
    const rows=edges.filter(e=>!focus||e.source===focus||e.target===focus)
    const shown=new Set(rows.map(e=>e.source+'@'+e.at))
    for(const e of rows)if(e.kind==='response')shown.add(e.target+'@'+e.at)
    if(!onlyLinks)for(const n of visible.values())if(!server(n)&&(!focus||focus===n.id)&&!shown.has(n.id+'@'+n.at))rows.push({at:n.at,source:n.id,action:n.action})
    rows.sort((a,b)=>b.at-a.at)
    const key=JSON.stringify([rows,focus,pair,onlyLinks])
    if(lastFeed===key)return
    lastFeed=key
    const list=rows.map(e=>{
      const n=visible.get(e.source),other=visible.get(e.target),b=actionButton('',()=>chooseNode(n.id,other?e:null,true))
      const icon=el('i'),detail=el('span')
      icon.style.setProperty('--accent',e.error?'#c1333e':e.method?colors.MCP:colors[n.tool]);icon.innerHTML=pic(icons[e.kind]||icons[n.tool])
      const title=e.method?mcpSummary(e,true):other?verbs[e.kind]+' '+label(other):e.action
      const route=e.method?label(n)+' → '+label(other):n.tool+' · '+identify(n)
      detail.append(el('b','',title),el('small','',route))
      b.append(icon,detail,el('time','',e.at?timeOf(e.at):''))
      b.title=e.method?names[e.kind]+' · '+route+' · '+title:identify(n)+' · '+title+(other?' · '+shortId(other):'')
      b.setAttribute('aria-pressed',pair?eventId(e)===eventId(pair):!other&&focus===n.id)
      return b
    })
    if(!list.length)list.push(el('p','',onlyLinks?'No recorded connections in this selection.':'No activity in this selection.'))
    const active=feed.contains(document.activeElement)?document.activeElement.title:''
    feed.replaceChildren(...list)
    if(active)list.find(b=>b.title===active)?.focus({preventScroll:true})
  }

  function render(){
    if(!snapshot||!swarming||drag)return
    const all=new Map(snapshot.nodes.map(n=>[n.id,n])),groups=new Map(),roots=new Map(),select=$('repos')
    const repos=[...new Set(snapshot.nodes.map(n=>n.repo).filter(Boolean))].sort()
    if(select.value&&!repos.includes(select.value))repos.push(select.value)
    if(select.dataset.key!==JSON.stringify(repos)){
      const previous=select.value
      select.replaceChildren(new Option('All repos',''),...repos.map(r=>new Option(r,r)))
      select.value=previous;select.dataset.key=JSON.stringify(repos)
    }
    const sources=$('sources'),hosts=[...new Set(snapshot.nodes.map(n=>n.host).filter(Boolean))].sort()
    if(sources.dataset.hosts!==JSON.stringify(hosts)){
      const previous=sources.value
      sources.replaceChildren(new Option('All machines',''),new Option('Local','-'),...hosts.map(h=>new Option(h,h)))
      sources.value=hosts.length&&(hosts.includes(previous)||previous==='-')?previous:''
      sources.hidden=!hosts.length;sources.dataset.hosts=JSON.stringify(hosts)
    }
    const query=$('searchAgents').value.trim().toLowerCase(),tool=$('providers').value,active=$('window').value==='active'
    const after=snapshot.now-(active?600:Number($('window').value))
    const recent=new Set(),matching=new Set(),direct=new Set()
    const matches=e=>[serverId(e),e.alias,e.method].join(' ').toLowerCase().includes(query)
    for(const e of snapshot.events)if(e.at>=after){
      recent.add(e.source);recent.add(e.target)
      if(query&&e.method&&matches(e)&&!hidden.has(serverId(e)))matching.add(callerId(e))
    }
    visible=new Map()
    for(const n of all.values()){
      if(server(n)||hidden.has(n.id)||(active?stateOf(n)!=='Active':n.at<after&&!recent.has(n.id)))continue
      let root=n
      const seen=new Set()
      while(root.parent&&all.has(root.parent)&&!seen.has(root.id)){seen.add(root.id);root=all.get(root.parent)}
      if(seen.has(root.id)||[...seen].some(id=>hidden.has(id))||hidden.has(root.id)||tool&&root.tool!==tool||select.value&&root.repo!==select.value)continue
      if(sources.value&&(n.host||'-')!==sources.value)continue
      if([n.id,n.name,root.id,root.repo,n.host].join(' ').toLowerCase().includes(query))direct.add(n.id)
      else if(!matching.has(n.id))continue
      for(let a=n;a&&!visible.has(a.id);a=all.get(a.parent)){
        if(hidden.has(a.id))break
        visible.set(a.id,a);roots.set(a.id,root.id)
      }
    }
    for(const [id,root] of roots){
      if(!groups.has(root))groups.set(root,[])
      if(id!==root)groups.get(root).push(id)
    }
    // Only count callers that pass the current repository, provider and time filters.
    const callers=new Map()
    edges=snapshot.events.filter(e=>{
      if(e.at<after&&e.kind!=='spawn')return false
      if(!e.method)return visible.has(e.source)&&visible.has(e.target)
      const id=serverId(e),who=callerId(e)
      if(!roots.has(who)||hidden.has(id)||!all.has(id)||(!direct.has(who)&&!matches(e)))return false
      if(!callers.has(id)){
        callers.set(id,new Set())
        visible.set(id,{...all.get(id),at:e.at,action:mcpSummary(e,true)})
      }
      callers.get(id).add(who)
      return true
    })
    const servers=[...callers.keys()].sort()
    for(const [id,ids] of callers){
      const n=visible.get(id)
      n.callers=ids.size
      n.sessions=new Set([...ids].map(uid=>roots.get(uid))).size
    }
    if(!visible.has(focus)){focus='';pair=null}
    if(pair)pair=edges.find(e=>eventId(e)===eventId(pair))||null
    const graph=JSON.stringify([[...groups],servers])
    let previous
    if(graph!==graphKey){
      cancelAnimationFrame(moving)
      previous=new Map(positions);graphKey=graph;arrange(groups,servers)
    }
    const status=plural(groups.size,'session')+' · '+plural(roots.size-groups.size,'subagent')+
      (servers.length?' · '+plural(servers.length,'MCP server'):'')+' · '+plural(edges.length,'interaction')
    if($('idea').textContent!==status)$('idea').textContent=status
    $('restore').hidden=!hidden.size;$('restore').textContent='Restore hidden ('+hidden.size+')'
    const empty=$('emptySwarm');empty.hidden=!!visible.size
    $('mapKey').hidden=!visible.size
    $('mcpKey').hidden=!servers.length
    for(const id of ['less','scale','more','centerMap'])$(id).hidden=!visible.size
    if(!visible.size){
      empty.replaceChildren(el('b','',all.size?'No matching sessions':'Waiting for local sessions'),
        el('span','',all.size?'Try a wider time window or clear the filters.':'Activity from Claude Code, Codex and Devin CLI will appear here.'))
      if(all.size)empty.append(actionButton('Show last 24 hours',()=>{
        hidden.clear();$('sources').value=$('repos').value=$('providers').value=$('searchAgents').value='';$('window').value='86400';fitMap=true;render()
      }))
    }
    if(bubbles)syncSpeech()
    drawNodes(previous);info();activity()
    if(speaking.size)followSpeech()
  }
  for(const id of ['sources','repos','providers','searchAgents','window'])$(id).oninput=()=>{fitMap=true;offsets.clear();render()}
  $('restore').onclick=()=>{hidden.clear();fitMap=true;render()}
  $('everything').onclick=$('messages').onclick=e=>{
    onlyLinks=e.currentTarget.id==='messages'
    $('everything').setAttribute('aria-pressed',!onlyLinks);$('messages').setAttribute('aria-pressed',onlyLinks);render()
  }
  $('searchBox').insertAdjacentHTML('afterbegin',pic('M17 10a7 7 0 1 1-14 0 7 7 0 0 1 14 0zm-2 5 6 6'))
  for(const [id,button] of [['more','in'],['less','out'],['centerMap','fit']])$(id).innerHTML=$(button).innerHTML
  $('less').onclick=()=>magnify(camera.k*.8);$('more').onclick=()=>magnify(camera.k*1.25)
  $('scale').onclick=()=>magnify(1)
  $('centerMap').onclick=()=>{offsets.clear();fitMap=true;graphKey='';render()}
  atlas.onwheel=e=>{
    e.preventDefault();const r=atlas.getBoundingClientRect()
    magnify(camera.k*Math.exp(-e.deltaY*.005),e.clientX-r.left,e.clientY-r.top)
  }
  atlas.onkeydown=e=>{
    const step={ArrowLeft:[48,0],ArrowRight:[-48,0],ArrowUp:[0,48],ArrowDown:[0,-48]}[e.key]
    if(step){e.preventDefault();fitMap=false;camera.x+=step[0];camera.y+=step[1];transform(true)}
    if(e.key==='+'||e.key==='=')$('more').click()
    if(e.key==='-')$('less').click()
    if(e.key==='Home')$('centerMap').click()
  }
  atlas.onpointerdown=e=>{
    if(e.button!==0||drag||e.target.closest('#mapTools,#mapKey,#emptySwarm,#speech,.hit'))return
    if(moving){cancelAnimationFrame(moving);moving=0;graphKey=''}
    const id=e.target.closest('.neuron')?.dataset.id
    drag={id,x:e.clientX,y:e.clientY,pointer:e.pointerId}
  }
  atlas.onpointermove=e=>{
    if(!drag||drag.pointer!==e.pointerId)return
    const dx=e.clientX-drag.x,dy=e.clientY-drag.y
    if(!drag.moved&&Math.hypot(dx,dy)<4)return
    atlas.setPointerCapture(e.pointerId);atlas.classList.add('moving')
    drag.moved=true;drag.x=e.clientX;drag.y=e.clientY;fitMap=false
    const id=drag.id
    if(!id){camera.x+=dx;camera.y+=dy;transform();return}
    const d=offsets.get(id)||{x:0,y:0}
    d.x+=dx/camera.k;d.y+=dy/camera.k;offsets.set(id,d)
    for(const [uid,p] of positions)if(uid===id||rootsForDrag(uid)===id){p.x+=dx/camera.k;p.y+=dy/camera.k}
    positionNodes()
  }
  function rootsForDrag(id){
    let n=visible.get(id)
    while(n?.parent&&visible.has(n.parent))n=visible.get(n.parent)
    return n?.id
  }
  window.addEventListener('pointerup',endDrag);window.addEventListener('pointercancel',endDrag)
  function endDrag(e){
    if(!drag||drag.pointer!==e.pointerId)return
    const old=drag;drag=null;atlas.classList.remove('moving')
    if(!old.moved&&!old.id&&e.target===atlas)chooseNode('')
    else if(old.moved)render()
  }
  function showPanel(show){
    swarm.classList.toggle('mapOnly',!show)
    $('panel').setAttribute('aria-expanded',show)
    $('panel').title=show?'Hide activity':'Show activity'
    $('panel').setAttribute('aria-label',$('panel').title)
  }
  $('panel').innerHTML=pic('M3 4h18v16H3zM15 4v16')
  $('panel').onclick=()=>showPanel(swarm.classList.contains('mapOnly'))
  function expand(on){
    if(on!==swarm.classList.contains('expanded')){
      if(on)previousPanel=!swarm.classList.contains('mapOnly')
      showPanel(!on&&previousPanel)
      swarm.classList.toggle('expanded',on)
      fitMap=true;offsets.clear();graphKey='';render()
    }
    const b=$('fullMap'),name=on?'Exit fullscreen':'Enter fullscreen'
    b.setAttribute('aria-pressed',on);b.setAttribute('aria-label',name);b.title=name+' (F)'
    b.innerHTML=pic(on?'M9 3v6H3M15 3v6h6M3 15h6v6M21 15h-6v6':'M3 9V3h6M15 3h6v6M3 15v6h6M15 21h6v-6')
  }
  expand(false)
  $('fullMap').onclick=async()=>{
    if(document.fullscreenElement===swarm)return document.exitFullscreen()
    if(swarm.classList.contains('expanded'))return expand(false)
    try{await swarm.requestFullscreen()}catch{expand(true)} // Embedded browsers can limit fullscreen to the tab.
  }
  document.addEventListener('fullscreenchange',()=>expand(document.fullscreenElement===swarm))
  document.addEventListener('keydown',e=>{
    if(!swarming||e.repeat||e.metaKey||e.ctrlKey||e.altKey||e.target.matches('input,select,textarea'))return
    if(e.key.toLowerCase()==='f')$('fullMap').click()
    if(e.key==='Escape'){
      if(swarm.classList.contains('expanded'))$('fullMap').click()
      else chooseNode('')
    }
  })
  new ResizeObserver(()=>{if(swarming&&atlas.clientWidth){graphKey='';render()}}).observe(atlas)

  function liveStatus(){
    $('pauseSwarm').setAttribute('aria-pressed',paused)
    $('pauseSwarm').innerHTML=(paused?'Paused':'Live')+(paused?PLAY:PAUSE)
    $('pauseSwarm').title=paused?'Resume updates':'Pause updates'
    $('pauseSwarm').setAttribute('aria-label',$('pauseSwarm').title)
  }
  $('pauseSwarm').onclick=()=>{paused=!paused;liveStatus();atlas.classList.toggle('paused',paused);render();if(!paused)refresh()}
  async function refresh(){
    if(document.hidden)return
    if(ticketing)return refreshTickets()
    if(!swarming)return draw()
    if(loading||paused)return
    loading=true
    try{
      const response=await fetch('/swarm',{headers:{'X-Swarm':'1'}})
      if(!response.ok)throw Error()
      const data=await response.json()
      if(!paused&&swarming){
        raw=data
        const next=groupedServers(data)
        if(bubbles&&snapshot){
          const known=new Set(snapshot.events.map(eventId))
          const added=next.events.filter(e=>!known.has(eventId(e)))
          // A completion-only record can reveal the start of a long request.
          const replies=new Set(added.filter(e=>e.kind==='response'&&e.at>=snapshot.now-5).map(callId))
          const fresh=added.filter(e=>e.at>=snapshot.now-5||e.kind==='request'&&replies.has(callId(e)))
          queued.push(...fresh.reverse().map(e=>({id:eventId(e)})))
        }
        snapshot=next;render()
      }
    }catch{
      if(swarming)$('idea').textContent='Disconnected · retrying…'
    }finally{loading=false}
  }
  function switchTab(){
    swarming=location.hash==='#swarm'
    ticketing=location.hash==='#tickets'
    document.body.classList.toggle('swarming',swarming)
    for(const a of $('workspace').children){
      if(a.hash===(swarming?'#swarm':ticketing?'#tickets':'#app'))a.setAttribute('aria-current','page')
      else a.removeAttribute('aria-current')
    }
    $('swarm').hidden=!swarming
    $('ticketView').hidden=!ticketing
    if(swarming||ticketing){
      playing=false;$('main').hidden=$('tools').hidden=true
    }
    if(swarming){
      $('title').textContent=document.title='Agent swarm';$('idea').textContent='Reading local activity…'
      liveStatus();render()
    }else{
      stopSpeech();bubbles=false;queued=[];$('bubbles').setAttribute('aria-pressed',false)
      $('bubbles').title='Show recorded agent messages on the map'
      if(swarm.classList.contains('expanded'))$('fullMap').click()
      $('nodeInfo').replaceChildren();$('nodeInfo').dataset.key=''
      $('title').textContent=document.title=ticketing?'Ticket Watch':'Idea to app';$('idea').textContent=''
      if(!ticketing&&data)paint()
    }
    refresh()
  }
  window.addEventListener('hashchange',switchTab)
  document.addEventListener('visibilitychange',()=>{if(document.hidden)stopSpeech();else if(swarming&&paused)render();else refresh()})
  switchTab();setInterval(refresh,2000)
}

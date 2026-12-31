// Shared drawing only. Each host supplies its own steps and the existing neuron helpers.
function ticketMap(){
  const root=document.createElement('div')
  root.className='tw-map'
  root.innerHTML='<div class="tw-modes" role="group" aria-label="Ticket view"><button type="button">Brain</button><button type="button">Swarm</button><button type="button">Flow</button></div><div class="tw-picture"><div class="tw-field"><svg viewBox="0 0 560 422" preserveAspectRatio="none" aria-hidden="true"></svg><div class="tw-center" aria-hidden="true"></div></div><div class="tw-caption" role="status"></div></div><div class="tw-flow" hidden></div>'
  const [modes,picture,flow]=root.children,[field,caption]=picture.children,[drawing,core]=field.children
  const icons={
    jira:'M3 3h18v7l-9 11-9-11zM8 8h8l-4 5z',
    plan:'M9 4h6v4H9zM9 6H5v15h14V6h-4M9 12h6m-6 4h5',
    dev:'M7 7l-5 5 5 5m10-10 5 5-5 5M14 4l-4 16',
    merge:'M6 7v10M18 7c0 6-12 3-12 10M6 3a2 2 0 1 0 .01 0M18 3a2 2 0 1 0 .01 0M6 17a2 2 0 1 0 .01 0',
    test:'M9 3h6m-5 0v7l-6 9q-1 2 1 2h14q2 0 1-2l-6-9V3M8 14h8',
    review:'M2 12Q12-3 22 12 12 27 2 12ZM15 12a3 3 0 1 1-6 0 3 3 0 1 1 6 0',
    pr:'M6 7v10M18 17V9q0-3-3-3h-4m3-3-3 3 3 3M6 3a2 2 0 1 0 .01 0M6 17a2 2 0 1 0 .01 0M18 17a2 2 0 1 0 .01 0'
  }
  let nodes=[],points=[],view='Brain',selected=-1,identity=''
  const color={jira:'#2361a3',plan:'#a34821',dev:'#20658e',merge:'#7b5090',test:'#087761',review:'#9a5318',pr:'#126c55'}
  function inspect(index){
    selected=index
    nodes.forEach((n,i)=>n.button.setAttribute('aria-pressed',i===index))
    const n=nodes[index]
    caption.textContent=n?n.name+' · '+n.status+' — '+n.detail:'Select a node to see its role in the run.'
  }
  function layout(){
    const swarm=view==='Swarm',count=nodes.length,part=4.08/(count-2)
    root.dataset.view=view
    for(const b of modes.children)b.setAttribute('aria-pressed',b.textContent===view)
    picture.hidden=view==='Flow'
    flow.hidden=!picture.hidden
    if(picture.hidden)return
    points=nodes.map((n,i)=>{
      const angle=swarm?Math.PI/2+2*Math.PI*(i+1)/count:2.67+part*i
      if(!swarm&&n.kind==='pr')return [413,363]
      return [280+219*Math.cos(angle),207+151*Math.sin(angle)]
    })
    let ink=''
    nodes.forEach((n,i)=>{
      const [x,y]=points[i],active=n.mode==='working'||n.mode==='turn'
      n.button.style.left=x/560*100+'%'
      n.button.style.top=y/422*100+'%'
      const paint=n.mode==='problem'?'#ac3325':active?'#b95c00':n.mode==='pending'?'#adb6b4':swarm?color[n.kind]:INK
      n.button.style.setProperty('--tone',paint)
      n.button.dataset.mode=n.mode
      const path=(d,c,w,cls='')=>'<path class="'+cls+'" d="'+d+'" stroke="'+c+'" stroke-width="'+w+'" pathLength="100"/>'
      if(swarm){
        // Development branches share a planner and rejoin at integration.
        const parents=n.kind==='dev'?[1]:n.kind==='merge'?nodes.flatMap((item,j)=>item.kind==='dev'?[j]:[]):[i-1]
        for(const j of parents){
          const [px,py]=points[j]||[280,207]
          const d='M'+px+' '+py+'Q'+(.33*(px+x+280))+' '+(.33*(py+y+207))+' '+x+' '+y
          ink+=path(d,paint,2,n.mode==='pending'?'tw-dashed':'')
          if(active)ink+=path(d,paint,7,'tw-signal')
        }
        ink+=path('M280 207L'+x+' '+y,paint,1,'tw-spoke')
      }else if(n.kind==='pr'){
        const d='M280 207C280 356 269 363 413 363'
        ink+=path(d,paint,2)+path(d,paint,9,'tw-tail')
        if(active)ink+=path(d,paint,6,'tw-signal')
      }else{
        const angle=2.67+part*i,stem=angle+(i%2?-1:1)*part*.29
        if(!n.branch){
          const tree=grow('ticket'+i,angle,part,false,stem),weights=load(tree,tree.nodes.length)
          const point=q=>Math.round(280+q[0]*198)+' '+Math.round(207+q[1]*136)
          const pens=new Map()
          tree.nodes.forEach((q,k)=>{
            if(!k)return
            const w=Math.round((.75+.37*Math.sqrt(weights[k]))*2)/2
            pens.set(w,(pens.get(w)||'')+'M'+point(tree.nodes[q[2]])+'L'+point(q))
          })
          n.branch=[...pens]
          const trail=[]
          for(let k=tree.nodes.length-1;k>=0;k=tree.nodes[k][2])trail.push(point(tree.nodes[k]))
          n.signal='M'+trail.join('L')
        }
        for(const [width,d] of n.branch)ink+=path(d,paint,n.mode==='pending'?Math.max(.8,width*.5):width)
        if(active)ink+=path(n.signal,paint,7,'tw-signal')
      }
    })
    drawing.innerHTML=ink
    core.innerHTML='<b>'+nodes.filter(n=>n.mode==='done').length+'</b><small>of '+count+'</small>'
  }
  for(const button of modes.children)button.onclick=()=>{view=button.textContent;layout()}
  return function render(key,items,steps){
    const next=key+'|'+items.map(n=>n.name).join('|')
    if(next!==identity){
      identity=next;selected=-1
      for(const n of nodes)n.button.remove()
      nodes=items.map((n,i)=>{
        const button=document.createElement('button')
        button.type='button'
        button.innerHTML='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="'+icons[n.kind]+'"/></svg><span></span>'
        button.lastChild.textContent=n.name
        button.onclick=()=>inspect(selected===i?-1:i)
        field.append(button)
        return {button}
      })
    }
    items.forEach((n,i)=>{
      Object.assign(nodes[i],n)
      nodes[i].button.setAttribute('aria-label',n.name+', '+n.status)
    })
    if(steps.parentNode!==flow)flow.replaceChildren(steps)
    layout()
    inspect(selected)
    return root
  }
}

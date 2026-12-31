// The dashboard polls only while this tab is visible. Ticket Watch owns every action.
const refreshTickets=(()=>{
  const list=$('ticketRuns'),detail=$('ticketDetail')
  const stages=[['Plan',ART.plan],['Develop',ART.fix],['Combine',ART.foundation],
    ['Test',KIND.run],['Review',ART['design review']],['Pull request','M6 8v9m0-14a2.5 2.5 0 1 0 0 5 2.5 2.5 0 1 0 0-5m0 14a2 2 0 1 0 0 4 2 2 0 1 0 0-4m12 0a2 2 0 1 0 0 4 2 2 0 1 0 0-4m0 0V9a3 3 0 0 0-3-3h-4m3-3-3 3 3 3']]
  const labels={planning:'Planning','plan-ready':'Plan ready',developing:'Developing',integrating:'Combining',testing:'Testing',
    reviewing:'Reviewing',ready:'Ready to ship',applied:'Applied locally',failed:'Failed',cancelled:'Cancelled',interrupted:'Interrupted',
    shipped:'Shipped','ship ✗':'Shipping failed','Outcome unknown':'Shipping unconfirmed'}
  const hints={'plan-ready':'Review the plan in Ticket Watch before development starts.',
    ready:'Inspect the patch in Ticket Watch and select Ship to PR.',
    applied:'The patch was staged in the original repository. Check shipping in Ticket Watch.',
    failed:'Check the failed step in Ticket Watch before starting a follow-up run.',
    interrupted:'Open this run in Ticket Watch and choose Resume.',cancelled:'This run was cancelled in Ticket Watch.',
    shipped:'Ticket Watch recorded a successful shipment.','ship ✗':'Check the shipping log in Ticket Watch before retrying.',
    'Outcome unknown':'Check Bitbucket and the shipping log before retrying. The final outcome is unknown.'}
  const status=r=>r.shipping?.outcome||r.status
  const stamp=r=>new Date(Number(r.id.split('-')[0])).toLocaleString(undefined,{dateStyle:'medium',timeStyle:'short'})
  let runs=[],selected='',loading=false
  const drawMap=ticketMap()
  const roles=[['plan','Planner','Split the ticket into independent tasks.'],['dev','Developer','Implement the planned changes.'],
    ['merge','Combine','Combine the developer patches in one worktree.'],['test','Tests','Run the configured checks.'],
    ['review','Review','Review the combined patch and test results.'],['pr','PR','Ship the reviewed changes from Ticket Watch.']]

  function workflow(run){
    const state=run&&status(run),pr=run?.shipping?.pr
    const items=[{kind:'jira',name:'Jira',mode:run?'done':'pending',status:run?'Selected':'Waiting',detail:run?.key||'Select a Jira ticket in Ticket Watch.'}]
    const path=el('ol','ticket-path')
    path.setAttribute('aria-label','Jira to pull request')
    stages.forEach(([name,icon],i)=>{
      const current=i===run?.phase,done=i<run?.phase||state==='shipped'
      const problem=current&&['failed','ship ✗','cancelled','interrupted'].includes(state)
      const mode=done?'done':!current?'pending':problem?'problem':hints[state]?'turn':'working'
      const step=el('li','node '+mode),tile=el('span','tile')
      tile.innerHTML=pic(icon)
      if(current&&!done)step.setAttribute('aria-current','step')
      let text=done?'Done':current?labels[state]:'Waiting'
      if(i===3&&run?.exitCode!=null)text=run.exitCode===0&&done?'Passed':'Exit '+run.exitCode
      if(i===5&&pr)text='PR #'+pr
      step.append(tile,el('b','',name),el('small','',text))
      path.append(step)
      const [kind,title,detail]=roles[i]
      if(kind==='dev'&&run?.tasks.length){
        run.tasks.forEach((task,j)=>{
          const taskMode={done:'done',pending:'pending',running:'working'}[task.state]||'problem'
          items.push({kind,name:'Dev '+(j+1),mode:taskMode,status:label(task.state),detail:task.title})
        })
      }else items.push({kind,name:title,mode,status:text,detail})
    })
    return drawMap(run?.id||'',items,path)
  }

  function show(){
    const run=runs.find(r=>r.id===selected)||runs[0]
    const heading=el('div','ticket-heading'),result=el('div','ticket-result')
    result.setAttribute('role','status')
    const open=el('a','ticket-open',run?'Open this run ↗':'Open Ticket Watch ↗')
    open.href='http://127.0.0.1:8137/#'+(run?'runs/'+encodeURIComponent(run.id):'tickets')
    open.target='_blank'
    open.rel='noopener noreferrer'
    if(!run){
      heading.append(el('h2','','Jira to pull request'))
      result.textContent='Waiting for the first ticket'
      const start=el('div','ticket-empty')
      start.innerHTML='<h3>Start a run in Ticket Watch</h3><p>Launch Ticket Watch.app, load your Jira tickets and select Create plan. Review the goal, repository and test command first.</p><p>Follow agents here. Approve plans, review PRs and respond to comments in Ticket Watch.</p>'
      heading.append(open)
      detail.replaceChildren(heading,result,workflow(),start)
      return
    }
    for(const b of list.children)b.setAttribute('aria-pressed',b.dataset.run===run.id)
    const state=status(run),pr=run.shipping?.pr
    heading.append(el('h2','',run.key),el('span','',stamp(run)+(run.runner?' · '+run.runner:'')))
    result.textContent=labels[state]+(pr?' · PR #'+pr:'')
    const work=el('div','ticket-work')
    work.append(el('h3','','Development tasks'))
    if(!run.tasks.length)work.append(el('p','','No tasks recorded yet.'))
    for(const task of run.tasks){
      const line=el('div','ticket-task')
      line.append(el('span','',task.title),el('small','',label(task.state)))
      work.append(line)
    }
    const note=el('div','ticket-note')
    note.append(el('h3','','Run status'),el('p','',hints[state]||'Showing the last saved step. Follow the agent logs and control this run in Ticket Watch.'))
    const below=el('div','ticket-below')
    below.append(work,note)
    heading.append(open)
    detail.replaceChildren(heading,result,workflow(run),below)
  }

  list.onclick=e=>{
    const button=e.target.closest('button')
    if(button){selected=button.dataset.run;show()}
  }
  return async function(){
    if(loading)return
    loading=true
    try{
      const response=await fetch('/tickets',{headers:{'X-Ticket-Watch':'1'},cache:'no-store'})
      if(!response.ok)throw Error()
      const next=await response.json()
      if(!ticketing)return
      $('idea').textContent='Local history · Read-only'
      if(list.dataset.loaded&&JSON.stringify(next)===JSON.stringify(runs))return
      list.dataset.loaded='1'
      runs=next
      if(!runs.some(r=>r.id===selected))selected=''
      $('ticketCount').textContent=runs.length
      const focused=document.activeElement?.dataset.run
      list.replaceChildren(...runs.map(run=>{
        const b=el('button')
        b.dataset.run=run.id
        b.append(el('b','',run.key),el('span','',labels[status(run)]),el('small','',stamp(run)))
        return b
      }))
      if(!runs.length)list.append(el('p','ticket-none','No Jira runs on this Mac yet.'))
      if(focused)Array.from(list.children).find(b=>b.dataset.run===focused)?.focus({preventScroll:true})
      show()
    }catch{
      if(!ticketing)return
      $('idea').textContent='Disconnected · Retrying…'
      if(!runs.length){
        delete list.dataset.loaded
        detail.replaceChildren(el('p','ticket-empty','Could not read ticket runs. Retrying automatically.'))
      }
    }finally{loading=false}
  }
})()

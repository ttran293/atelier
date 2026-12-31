// The map is a projection of saved steps and the current queue. It never invokes an agent.
const entry={id:'in',name:'Inbox',kind:'in',label:'Task received'}
const checks=(rows=[],label)=>({id:'checks',kind:'checks',name:'Checks',rows,
  label:label|| (rows.some(r=>!r.passed)?'Checks failed':rows.length+' passed')})
const active=['running','pausing','stopping']
const decisions=['idea','needs-review','review changes']
function person(s){
  const id='agent:'+s.name
  const kind=s.stage
  let label=({plan:'Planning',execute:'Working',review:'Reviewing',auxiliary:'Investigating'})[kind]
  if(s.status==='running')label=s.activity?.at(-1)||label
  else if(s.status==='done'){
    label=({plan:'Plan ready',execute:'Finished',review:'Reviewed',auxiliary:'Finished'})[kind]
    if(kind==='review')try{label=JSON.parse(s.output).approved?'Approved':'Changes requested'}catch{}
  }else if(s.status)label=s.status
  return {id,name:s.name,kind,step:s,label}
}
export function floor(t){
  const running=active.includes(t.status),decision=decisions.includes(t.status)
  const frames=[[entry]],pending=[]
  const events=(t.verification||[]).filter(v=>v.checks?.length)
  let lastBatch,checkIndex=0
  const appendChecks=(until,stepIndex)=>{
    while(checkIndex<events.length){
      const v=events[checkIndex]
      if(until!=null&&(v.after!=null?v.after>stepIndex:!v.checks.at(-1).time||v.checks.at(-1).time>until))break
      frames.push([checks(v.checks)])
      checkIndex++
    }
  }
  for(const [i,s] of t.steps.entries()){
    appendChecks(s.time,i)
    if(s.batch&&lastBatch===s.batch)frames.at(-1).push(person(s))
    else frames.push([person(s)])
    lastBatch=s.batch
  }
  appendChecks()
  if(running&&t.checking)frames.push([checks([],t.checking)])
  const hasRunning=t.steps.some(s=>s.status==='running')
  const queued=t.queue||[]
  for(const [i,b] of queued.entries()){
    const group=b.map(person)
    if(!i&&running){
      if(!hasRunning&&!t.checking&&!(t.steps.at(-1)?.status==='done'&&t.steps.at(-1).name===b[0].name))frames.push(group)
    }else pending.push(group)
    if(t.write&&b[0].stage==='execute'&&!(i===0&&t.checking))pending.push([checks([],'Verification')])
  }
  const handoff={id:'out',name:'You',kind:'out',label:({
    idea:'Approve idea','review changes':'Awaiting approval','needs-review':t.evidenceNeeded?'Evidence needed':'Decision needed',
    applied:'Applied',accepted:'Accepted',answered:'Answer ready',planned:'Plan ready',
    'needs-inspection':'Inspect changes',waiting:'Waiting for you',paused:'Paused'
  })[t.status]||'Your decision'}
  if(decision||['applied','accepted','answered','planned','needs-inspection'].includes(t.status))frames.push([handoff])
  else if(running||['waiting','paused','blocked','queued'].includes(t.status))pending.push([handoff])
  // Keep one node per station. A retry replaces the previous result on the line.
  const visits=new Map()
  for(const item of frames.flat()){
    if(!visits.has(item.id))visits.set(item.id,[])
    visits.get(item.id).push(item)
  }
  const nodes=new Map()
  const current=frames.at(-1)
  for(const group of [...frames,...pending]){
    for(const item of group){
      const {id,step}=item
      const queued=!visits.get(id)?.includes(item)
      const failed=['failed','stopped','interrupted'].includes(step?.status)||['Checks failed','Changes requested'].includes(item.label)
      const here=current.includes(item)
      const busy=here&&running&&(!step?.status||step.status==='running')
      const action=here&&item.kind==='out'&&(decision||t.status==='needs-inspection')
      const state=queued?'queued':failed?'issue':busy||action?'current':'done'
      const label=queued?'Queued':item.label
      if(nodes.get(id)?.state==='issue'&&queued)continue
      nodes.delete(id)
      nodes.set(id,{...item,state,label,items:visits.get(id)||[]})
    }
  }
  if(nodes.size>1)nodes.delete('in')
  return {stations:[...nodes.values()],running}
}

// Group live assignments without merging any task's messages or approvals.
export function teamFloor(team,history,agents=[],flow={}){
  const checking=new Set(team.checking||[])
  const roles=new Map(team.roles.map(r=>[r.name,r]))
  const needs=history.filter(h=>decisions.includes(h.status)||['waiting','paused','blocked','needs-inspection'].includes(h.status))
  const station=(name,kind,ids,description)=>{
    const active=new Set(ids)
    const items=history.filter(h=>active.has(h.id)||kind!=='out'&&kind!=='checks'&&h.status==='queued'&&h.assigned?.includes(name))
    const count=active.size
    const label=count?count+(kind==='out'?' pending':' active'):items.length?items.length+' queued':kind==='out'?'Up to date':'Available'
    return {id:kind+':'+name,name,kind,items,description,label,state:count?'current':'idle'}
  }
  const role=(name,kind)=>{
    const r=roles.get(name)
    return station(name,kind,(r?.tasks||[]).filter(id=>!checking.has(id)),(r?.capacity||1)+' simultaneous assignment'+(r?.capacity===1?'':'s'))
  }
  const placed=new Set(['Product Owner','Manager','Developer','Reviewer','Checks','You'])
  const group=names=>{
    const result=[]
    for(const name of names){
      if(placed.has(name))continue
      placed.add(name)
      result.push({...role(name,'auxiliary'),parallel:result.length>0})
    }
    return result
  }
  const fixed=groups=>(groups||[]).flatMap(batch=>group(batch.map(a=>a.name)))
  const start=fixed(flow.beforePlan),develop=fixed(flow.beforeExecute),review=fixed(flow.beforeReview)
  const pinned=stage=>group(agents.filter(a=>a.placement===stage).map(a=>a.name))
  const before=pinned('develop'),after=pinned('review')
  for(const r of team.roles){
    if(placed.has(r.name)||!(r.tasks.length||history.some(h=>h.status==='queued'&&h.assigned?.includes(r.name))))continue
    const target=r.name==='QA'&&agents.some(a=>a.name===r.name)?after:before
    target.push(role(r.name,'auxiliary'))
  }
  return [role('Product Owner','product'),...start,role('Manager','plan'),...before,...develop,role('Developer','execute'),
    station('Checks','checks',checking,'Verification runs in an isolated copy.'),...after,...review,role('Reviewer','review'),
    station('You','out',needs.map(h=>h.id),'Tasks awaiting your decision or intervention.')]
}

const statuses={idea:'Idea awaiting approval','review changes':'Awaiting approval','needs-review':'Changes requested','needs-inspection':'Inspect changes',
  waiting:'Waiting for you',paused:'Paused',blocked:'Blocked',queued:'Queued',running:'Working',pausing:'Pausing',stopping:'Stopping',
  answered:'Answered',applied:'Applied',accepted:'Accepted',planned:'Plan ready',stopped:'Stopped'}

// One row per task, even when multiple specialists are working on it.
export function workspaceRows(team,history,agents,flow){
  const live=new Map(team.live?.map(item=>[item.id,item]))
  history=history.filter(h=>!h.archived).map(h=>({...h,live:live.get(h.id)}))
  const stations=teamFloor(team,history,agents,flow)
  const current=[],closed=[]
  const order=new Map((team.queue||[]).map((id,i)=>[id,i]))
  for(const h of history){
    const owners=stations.filter(s=>s.items.includes(h)).map(s=>s.name)
    const queued=h.status==='queued'
    const checking=team.checking?.includes(h.id)
    const ongoing=active.includes(h.status)
    const pending=ongoing||queued||owners.length>0
    const row={...h,owners:owners.length?owners:pending?h.assigned||[]:[],
      label:checking?'Verifying':statuses[h.status]||h.status,
      rank:ongoing?0:queued?2:1}
    if(pending)current.push(row)
    else closed.push(row)
  }
  current.sort((a,b)=>a.rank-b.rank||(a.rank===2?(order.get(a.id)??Infinity)-(order.get(b.id)??Infinity):0))
  return {stations,current,completed:closed.filter(h=>h.status!=='stopped'),stopped:closed.filter(h=>h.status==='stopped')}
}

export function taskTone(h){
  if(['blocked','failed','error'].includes(h.status)||h.checks?.passed<h.checks?.total)return 'error'
  if(['idea','needs-review','needs-inspection','review changes','waiting','paused','pausing'].includes(h.status))return 'warning'
  if(['applied','accepted','answered','planned'].includes(h.status))return 'success'
  return h.status==='running'?'info':'neutral'
}

export function taskColumns({current,completed}){
  const columns=['Queued','Working','In review','Needs you','Completed'].map(title=>({title,tasks:[]}))
  for(const row of current){
    const lane=row.status==='queued'?0:row.owners.includes('You')?3:
      row.owners.some(name=>name==='Checks'||name==='Reviewer')?2:1
    columns[lane].tasks.push(row)
  }
  columns[4].tasks=completed
  return columns
}

export function activity(h,name){
  if(h.live?.checking)return h.live.checking
  if(h.status==='queued')return h.reason||'Waiting for '+(h.assigned?.join(' + ')||'a team slot')
  if(h.status==='running'){
    const event=h.live?.activity.find(a=>a.name===name)?.event
    return event||({'Product Owner':'Developing an idea',Manager:h.kind==='ask'?'Answering':'Planning',Developer:'Preparing changes',Reviewer:'Reviewing',Checks:'Verifying',Assistant:'Answering'})[name]||'Working'
  }
  if(h.commit)return 'Committed · '+h.commit.slice(0,7)
  if(h.status==='review changes')return 'Ready for approval'
  return h.label||statuses[h.status]||h.status
}

export function matches(h,query){
  return [h.ticket,h.goal,h.title,h.label,...h.owners,h.commit].join(' ').toLowerCase().includes(query.trim().toLowerCase())
}

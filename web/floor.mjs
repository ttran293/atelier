// The map is a projection of saved steps and the current queue. It never invokes an agent.
const entry={id:'in',name:'Inbox',kind:'in',label:'Task received'}
const checks=(rows=[],label)=>({id:'checks',kind:'checks',name:'Checks',rows,
  label:label|| (rows.some(r=>!r.passed)?'Checks failed':rows.length+' passed')})
const active=['running','pausing','stopping']
const decisions=['needs-review','review changes']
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
    'review changes':'Awaiting approval','needs-review':t.evidenceNeeded?'Evidence needed':'Decision needed',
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

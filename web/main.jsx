import React,{useState as state,useEffect as effect,useRef as ref} from 'react'
import {Message} from './message.jsx'
import {Attach,Gallery} from './files.jsx'
import {CheckReports} from './floor.jsx'
import {usePreference} from './preference.jsx'
import {Team,TeamDetails} from './team.jsx'
import {Decision} from './decision.jsx'
import {createRoot} from 'react-dom/client'
import {PanelLeftClose,PanelLeftOpen,Lightbulb,LayoutDashboard,ClipboardList,CodeXml,ScanSearch,ListChecks,PanelsTopLeft,Database,UserRound,DraftingCompass,Plus,History,Users,BookOpen,GitBranch,ChartColumn,ChevronDown,ChevronRight,ArrowUp,ArrowRight,Menu,X,Settings2,Pause,Play,Square,Check,RotateCcw,Folder,ChevronsUpDown,MessageSquare,ShieldCheck,Trash2,Pencil,Clock3,Radio,FileDiff,SlidersHorizontal,Brain,AtSign,Copy,Save,Paperclip} from 'lucide-react'

const fmt=n=>n==null?'—':n.toLocaleString()
const stamp=s=>new Date(s).toLocaleString(undefined,{month:'short',day:'numeric',hour:'numeric',minute:'2-digit'})
const pages={Workspace:LayoutDashboard,History,Agents:Users,Workflows:GitBranch,Memory:BookOpen,Usage:ChartColumn}
const running=['running','pausing','stopping']
const pending=['waiting','paused','blocked','needs-review','review changes']
const open=t=>t.status==='queued'||running.includes(t.status)||pending.includes(t.status)
const initial={autopilot:true,attachments:[],scope:[],checks:[],goal:'',workflow:'code',strategy:'auto',profile:'balanced',mode:'live',calls:8,automatic:true,agents:[],write:false}
async function api(project,body,task){
  const url='/api?project='+encodeURIComponent(project)+(task?'&task='+task:'')
  const response=await fetch(url,{method:body?'POST':'GET',headers:{'X-Agentflow':'1','Content-Type':'application/json'},body:body&&JSON.stringify(body)})
  const data=await response.json()
  if(!response.ok)throw Error(data.error)
  return data
}
function Avatar({name}){
  const Icon=({'Product Owner':Lightbulb,Manager:ClipboardList,Developer:CodeXml,Reviewer:ScanSearch,QA:ListChecks,
    Frontend:PanelsTopLeft,Backend:Database,Assistant:MessageSquare,Architect:DraftingCompass,Analyst:ChartColumn})[name]||UserRound
  return <span className="roleIcon" aria-hidden="true"><Icon/></span>
}
function Tag({status}){return <span className={'tag '+status.split(' ')[0]}>{({idea:'Idea awaiting approval','needs-review':'Changes requested','review changes':'Ready for approval'})[status]??status}</span>}
function Field({title,children}){return <label className="field"><span>{title}</span>{children}</label>}
function Select({label,value,items,set}){
  return <select aria-label={label} value={value} onChange={e=>set(e.target.value)}>{items.map(x=>Array.isArray(x)?<option key={x[0]} value={x[0]}>{x[1]}</option>:<option key={x}>{x}</option>)}</select>
}
function Limits({o,set}){
  return <div className="limits"><Field title="Stage calls"><input type="number" min="1" max="100" value={o.calls??''} onChange={e=>set({calls:+e.target.value})}/></Field>
    <Field title="Token threshold"><input type="number" min="1" placeholder="No threshold" value={o.tokens??''} onChange={e=>set({tokens:+e.target.value||undefined})}/></Field>
    <small>Checked before each stage or parallel group. A running call can exceed the threshold. Workflow caps still apply.</small></div>
}
function Usage({rows,large=false}){
  const sum=k=>rows.reduce((n,r)=>n+(r[k]??0),0)
  const total=sum('tokens'),cached=sum('cached'),input=sum('input'),output=sum('generated')+sum('outputTokens')
  return <div className="usage"><b>{fmt(total)}</b> <small>reported tokens</small>
    <svg width="100%" height="7" preserveAspectRatio="none" viewBox="0 0 100 7"><rect width="100" height="7" fill="#e9e9ee"/>{total>0&&<><rect width={100*input/total} height="7" fill="#8472d8"/><rect width={100*cached/total} height="7" fill="#c9bdfb"/><rect x={100*input/total} width={100*output/total} height="7" fill="#2aa587"/></>}</svg>
    {['Uncached input','Cached input','Output'].map((x,i)=><div key={x}><span><i className={'swatch s'+i}/>{x}</span>{fmt([input-cached,cached,output][i])}</div>)}
    <small>{large?'Cached input is included once. ':''}Usage posts when a call finishes. Subscription balance is unavailable.</small>
  </div>
}
function Roster({t,preview,data}){
  const queue=t?.queue||preview?.queue||[]
  const names=[...new Set([...(t?.steps||[]).map(s=>s.name),...queue.flat().map(s=>s.name)])]
  const aux=names.length?names:['Manager','Developer','Reviewer']
  const jobs={Manager:'Plans the work',Developer:'Implements the plan',Reviewer:'Checks evidence',Assistant:'Answers directly',Analyst:'Investigates findings'}
  return <>
    <div className="section"><h3>Agent team <em>{aux.length}</em></h3>
      {aux.map(name=>{
        const s=t?.steps.filter(s=>s.name===name).at(-1)
        const next=queue[0]?.some(a=>a.name===name)
        return <div className="member" key={name}><Avatar name={name}/><div><strong>{name}</strong><small>{t?(s?.status==='running'?'Working':next&&open(t)?'Up next':s?.status??'Queued'):jobs[name]||'Specialist'}</small></div><i className={'dot '+(s?.status||'')}/></div>
      })}
    </div>
    <div className="section"><h3>{t?'Task usage':'Project usage'}</h3>
      <Usage rows={t?t.steps:data.history.map(h=>({...h,outputTokens:h.output}))}/>
    </div>
    {t&&<div className="section"><h3>Task details</h3><p>{t.options.profile} · {t.options.workflow}</p><p>{t.steps.length} of {t.maxCalls} calls{t.options.autopilot&&running.includes(t.status)?" · Automatic":""}</p><p>{t.write?'Isolated edits':t.options.mode==='demo'?'Simulation':'Read only'}</p><p>{t.memory.length} memory notes</p></div>}
  </>
}
function Composer({data,draft:o,setDraft,preview,ready,routingError,start,busy}){
  const options=ref(null)
  const [reading,pending]=state(false),[mentions,mention]=state(false)
  const patch=v=>setDraft(prev=>({...prev,...v}))
  const showOptions=()=>{mention(false);options.current.showModal()}
  const write=preview?.write
  const over=preview?.calls>preview?.maxCalls
  const stages=preview?.queue.map(batch=>batch.map(agent=>agent.name).join(' + ')).join(' → ')
  const summary=routingError||(over?'Call limit exceeded · Open options':preview?
    stages+' · '+preview.calls+(preview.calls===1?' call':' calls')+(preview.kind==='idea'?' · Approve before planning':write?' · Approval required':' · Read only'):
    o.goal.trim()?'Choosing team…':'')
  return <>
    {o.parent&&<div className="notice">Continuing a previous {o.plan?'plan':'conversation'} <button onClick={()=>patch({parent:undefined,plan:undefined})}>Detach</button></div>}
    <div className="composer" onBlur={e=>{if(!e.currentTarget.contains(e.relatedTarget))mention(false)}} onKeyDown={e=>{if(e.key==='Escape')mention(false)}}><Attach files={o.attachments} change={attachments=>setDraft(prev=>({...prev,attachments,write:false}))} pending={pending} tools={<>
        <button className="link" aria-expanded={mentions} onClick={()=>mention(!mentions)}><AtSign/>Mention</button>
        <button className="link" aria-haspopup="dialog" onClick={showOptions}><SlidersHorizontal/>Options</button>
        <button className="routeHint" aria-label={summary||"Task options"} disabled={!summary} aria-haspopup="dialog" title={summary} onClick={showOptions}>
          <span>{summary}</span>
        </button>
        <button className="primary launchTask" aria-busy={!!preview&&!ready&&!routingError} disabled={busy||reading||!ready||!o.goal.trim()||/^@[\w-]+\s*$/.test(o.goal)||over} onClick={()=>start(!!write)}>
          {preview?.kind==='idea'?'Request idea':'Start task'} <ArrowUp/>
        </button>
      </>}><textarea disabled={busy} aria-label="Task prompt" onFocus={()=>mention(false)} value={o.goal} maxLength={16000} onChange={e=>patch({goal:e.target.value})} placeholder={o.parent?"Continue the selected work…":"What should the team work on? Ask a question or paste a screenshot…"}/></Attach>
      {mentions&&<div className="wrap mentionChoices">{['ProductOwner','Manager','Developer','Reviewer',...data.agents.map(a=>a.name)].map(name=><button key={name} onClick={()=>{
        patch({goal:'@'+name+' '+o.goal.replace(/^@[\w-]+\s*/,''),strategy:name==='ProductOwner'?'auto':o.strategy==='ask'?'ask':'auto',plan:undefined,...(name==='Manager'?{autopilot:true}:{})});mention(false);document.querySelector('[aria-label="Task prompt"]')?.focus({preventScroll:true})
      }}>{name==='ProductOwner'?'@Product Owner':'@'+name}</button>)}</div>}
    </div>
    <dialog ref={options} className="taskOptions" aria-label="Task options">
      <div className="row"><h2>Task options</h2><button className="right" onClick={()=>options.current.close()}>Done <Check/></button></div>
      <Field title="Strategy">
        <Select label="Strategy" value={o.strategy} set={strategy=>patch({strategy,plan:undefined})} items={[['auto','Auto-select team'],['idea','Product Owner idea'],['ask','Quick question'],['plan','Plan only'],['team','Full team']]}/>
      </Field>
    {o.plan&&<Field title="Saved plan"><textarea value={o.plan} onChange={e=>patch({plan:e.target.value})}/></Field>}
      <p className="taskAccess">{(preview?write:data.flows[o.workflow]?.access==='workspace-write'&&!['ask','plan','idea'].includes(o.strategy))
        ?'The team works on a separate copy. Changes reach your project only after you approve them.'
        :'Read only. The team won’t change your files.'}</p>
      {preview&&<>
      <details><summary><strong>{write?'Isolated edits':'Read only'} · {preview.calls} {preview.calls===1?'call':'calls'} · {preview.queue.map(b=>b.map(a=>a.name).join(' + ')).join(' → ')}</strong><ChevronDown/></summary>
      <small>{preview.calls} planned · {preview.maxCalls} calls allowed · {preview.flow.maxRevisions} {preview.flow.maxRevisions===1?'revision':'revisions'} allowed</small>
      {preview.revisionCalls>0&&<p>One automatic revision needs {preview.revisionCalls} extra calls. {preview.calls+preview.revisionCalls>preview.maxCalls?'Raise the limit to allow a complete retry.':''}</p>}
      {preview.queue.map((b,i)=><div className="batch" key={i}><span className="num">{i+1}</span><div>{b.map(a=><details key={a.name}><summary><Avatar name={a.name}/><strong>{a.name}</strong><small>{a.model||'Default model'} · {a.effort||'default effort'}</small><ChevronDown/></summary><p>{a.instructions}</p></details>)}</div>{b.length>1&&<small>Parallel</small>}</div>)}
      <p>{preview.maxTokens?'Token threshold · '+fmt(preview.maxTokens):'No task token limit'}</p>
      </details>
      </>}
      {(routingError||over)&&<p role="alert" className="alert">{routingError||'Raise the call limit or reduce the team.'}</p>}
      <label className="check"><input type="checkbox" checked={!!o.autopilot} onChange={e=>patch({autopilot:e.target.checked})}/>Continue automatically between stages</label>
      {(write||((!preview||preview.kind==='idea')&&data.flows[o.workflow]?.access==='workspace-write'))&&<details>
        <summary>Files and checks <ChevronDown/></summary>
      <div className="verification">
        <label className="field"><span>Allowed files or folders</span>
          <input placeholder="Entire project by default. Example: src/components, tests" value={(o.scope||[]).join(',')} onChange={e=>patch({scope:e.target.value.split(',')})}/></label>
        <small>Separate paths with commas. Changes outside these paths are discarded.</small>
        <p>Git checks the diff. Choose extra checks to run locally.</p>
        <div className="wrap">{data.scripts?.map(name=><label key={name} className="check"><input type="checkbox" checked={o.checks?.includes(name)||false} onChange={e=>patch({checks:e.target.checked?[...(o.checks||[]),name]:o.checks.filter(c=>c!==name)})}/>npm run {name}</label>)}</div>
        {!!o.checks?.length&&<small>Only run trusted scripts. They run on this machine in a temporary copy with installed dependencies. Logs are saved and shared with agents.</small>}
      </div>
      </details>}
      <details><summary>Team, workflow and limits <ChevronDown/></summary>
      <Field title="Model override"><input placeholder="Use each role’s model" value={o.model||''} onChange={e=>patch({model:e.target.value.trim()||undefined})}/></Field>
      <Field title="Workflow"><Select label="Workflow" value={o.workflow} items={Object.keys(data.flows)} set={workflow=>patch({workflow,parent:undefined,plan:undefined})}/></Field>
      <Field title="Level of detail"><Select label="Profile" value={o.profile} set={profile=>patch({profile})} items={[['economy','Economy'],['balanced','Balanced'],['thorough','Thorough']]}/></Field>
      <Limits o={o} set={patch}/>
      <label className="check"><input type="checkbox" checked={o.automatic} onChange={e=>patch({automatic:e.target.checked})}/>Use the project team</label>
      {!o.automatic&&<div className="wrap">{data.agents.map(a=><label className="check" key={a.name}><input type="checkbox" checked={o.agents.includes(a.name)} onChange={e=>patch({strategy:'team',agents:e.target.checked?[...o.agents,a.name]:o.agents.filter(n=>n!==a.name)})}/>{a.name}</label>)}</div>}
      <small>Use the full team to assign extra agents. Specialists work read-only.</small>
    <div className="queueOptions">
      <Field title="Priority"><Select label="Priority" value={o.priority||'normal'} set={priority=>patch({priority})} items={[['high','High'],['normal','Normal'],['low','Low']]}/></Field>
      <Field title="Start after"><Select label="Dependency" value={o.dependsOn||''} set={id=>patch({dependsOn:id||undefined})} items={[['','No dependency'],...data.history.filter(h=>!h.archived&&open(h)&&h.mode==='live').map(h=>[h.id,h.goal+' · '+stamp(h.updated)])]}/></Field>
    </div>
      </details>
    </dialog>
  </>
}
function Diff({text,applied}){
  const lines=text.split('\n'),files=lines.filter(l=>l.startsWith('diff --git')).length
  return <details className="diff"><summary><FileDiff/> {applied?'Applied':'Proposed'} changes · {files} {files===1?'file':'files'}<ChevronDown className="right"/></summary>
  <pre>{lines.map((l,i)=><span className={l[0]==='+'?'add':l[0]==='-'?'del':''} key={i}>{l+'\n'}</span>)}</pre></details>
}
function Report({step:s}){
  let review
  if(s.stage==='review'&&s.output)try{review=JSON.parse(s.output)}catch{}
  return <div className="entry"><Avatar name={s.name}/><div><div className="row"><strong>{s.name}</strong><small>{s.status} · {fmt(s.tokens)} tokens</small></div>
    {review&&s.status==='done'?<>
      <Tag status={review.approved?'accepted':'needs-review'}/>
      <Message>{review.feedback}</Message>
      {!!review.evidence?.length&&<div className="evidence"><strong>Evidence</strong>{review.evidence.map((e,i)=><div key={i}><Check/><Message>{e}</Message></div>)}</div>}
    </>:<Message>{s.output??s.status}</Message>}
    {s.activity?.length>0&&<details><summary><Radio/>{s.activity.at(-1)}</summary><small>{s.activity.join(' · ')}</small></details>}
    <small>{s.editMode&&s.editMode+' · '}{s.commands!=null&&s.commands+' commands · '}{s.model||'Default model'} · {s.effort||'default effort'}{s.input!=null?' · '+fmt(s.input)+' input · '+fmt(s.cached)+' cached · '+fmt(s.generated)+' output':''}</small>
  </div></div>
}
function Implementation({t,project,scripts,act,busy,adjust,msg,setMsg,send}){
  const [draft,set]=state({...t.draft,scope:(t.options.scope||[]).join(', '),checks:t.options.checks||[],autopilot:!!t.options.autopilot})
  const [forecast,show]=state(null)
  const patch=value=>set(prev=>({...prev,...value}))
  const contract={...draft,scope:draft.scope.split(',').map(p=>p.trim()).filter(Boolean)}
  const key=JSON.stringify([t.revision,contract])
  const complete=draft.objective.trim()&&draft.criteria.trim()
  effect(()=>{
    if(!complete)return
    let alive=true
    const timer=setTimeout(()=>api(project,{type:'forecast',id:t.id,contract}).then(result=>{
      if(alive&&result.revision===t.revision)show({...result,key})
    }).catch(e=>{if(alive)show({key,error:e.message})}),180)
    return ()=>{alive=false;clearTimeout(timer)}
  },[key,project])
  const plan=forecast?.key===key?forecast:null
  const spare=plan?.remaining-plan?.calls
  return <section className="panel ideaDecision">
    <strong>What should the Manager deliver?</strong>
    <Field title="Objective"><input value={draft.objective} maxLength={1500} onChange={e=>patch({objective:e.target.value})}/></Field>
    <Field title="Acceptance criteria"><textarea rows={4} value={draft.criteria} maxLength={4000} onChange={e=>patch({criteria:e.target.value})}/></Field>
    <Field title="Out of scope"><input placeholder="Optional boundaries" value={draft.exclusions} maxLength={1500} onChange={e=>patch({exclusions:e.target.value})}/></Field>
    {t.ideaWrite&&<>
      <Field title="Allowed files or folders"><input placeholder="Entire project · separate paths with commas" value={draft.scope} onChange={e=>patch({scope:e.target.value})}/></Field>
      <small>Git checks the diff. Select only trusted scripts to run locally in a temporary copy.</small>
      <div className="wrap">{[...new Set([...scripts,...draft.checks])].map(name=><label key={name} className="check"><input type="checkbox" checked={draft.checks.includes(name)} onChange={e=>patch({checks:e.target.checked?[...draft.checks,name]:draft.checks.filter(v=>v!==name)})}/>npm run {name}</label>)}</div>
    </>}
    <label className="check"><input type="checkbox" checked={draft.autopilot} onChange={e=>patch({autopilot:e.target.checked})}/>Continue automatically between stages</label>
    <div aria-live="polite">{!complete?'Enter an objective and acceptance criteria.':!plan?'Checking route…':plan.error||<>
      <b>{plan.stages.map(b=>b.join(' + ')).join(' → ')}</b>
      <p>{plan.calls} planned · {plan.remaining} calls left · {plan.write?'Isolated edits with final approval':'Read only'}</p>
      {plan.revisionCalls>0&&<p className={spare<plan.revisionCalls?'budgetWarning':''}>One automatic revision needs {plan.revisionCalls} extra calls · {plan.calls+plan.revisionCalls+t.steps.length} total including earlier calls.</p>}
      {plan.tokenBlocked?<p role="alert">Token threshold reached.</p>:spare<=0&&<p className="budgetWarning">{spare<0?'Insufficient calls. Adjust limits before approval.':'No spare calls for revisions. Refining now would leave too few calls for this route.'}</p>}
    </>}</div>
    {adjust}
    <div className="wrap"><button className="primary" disabled={busy||!complete||!plan?.calls||plan.tokenBlocked||spare<0||!!msg.trim()} onClick={()=>act({action:'approveIdea',contract})}><Check/>Approve idea &amp; send to Manager</button>
    <button disabled={busy} onClick={()=>act({action:'stop'})}>Decline idea</button></div>
    <details><summary>Discuss with Product Owner <ChevronDown/></summary>
      <p>A revision replaces this draft and requires approval again.</p>
      <textarea aria-label="Idea feedback" value={msg} onChange={e=>setMsg(e.target.value)} placeholder="What should change?"/>
      <button disabled={!msg.trim()||busy||t.steps.length>=t.maxCalls} onClick={()=>send('refineIdea')}>Revise idea · 1 call</button>
    </details>
  </section>
}

function Journeys({data,save}){
  const [draft,set]=state(null)
  const split=s=>[...new Set(s.split(',').map(p=>p.trim()).filter(Boolean))]
  const edit=j=>set({id:j?.id,name:j?.name||'',steps:j?.steps||'',criteria:j?.criteria||'',files:j?.files.join(', ')||'',tickets:j?.tickets.join(', ')||''})
  return <section className="setup">
    <div className="wrap"><h2>User journeys</h2><button className="right" disabled={!!draft} onClick={()=>edit()}><Plus/>Add journey</button></div>
    <p>Link a user action to its behavior and tests. Agents receive up to two relevant journeys with unchanged sources.</p>
    {draft&&<div className="panel">
      {Object.entries({name:'Journey name',steps:'What does the user do?',criteria:'What should happen?',files:'Source and test paths · comma separated',tickets:'Related ticket IDs · optional'}).map(([key,title])=>{
        const props={value:draft[key],onChange:e=>set({...draft,[key]:e.target.value})}
        return <Field key={key} title={title}>{['steps','criteria'].includes(key)?<textarea {...props}/>:<input {...props}/>}</Field>
      })}
      <small>Select files below or enter tracked paths from the map.</small>
      <div className="journeyLinks">{data.featureMap?.features.flatMap(f=>[...f.files,...f.tests]).map(path=>{
        const files=split(draft.files),on=files.includes(path)
        return <label className="check" key={path}><input type="checkbox" checked={on} onChange={()=>set({...draft,files:(on?files.filter(p=>p!==path):[...files,path]).join(', ')})}/>{path}</label>
      })}</div>
      <div className="wrap"><button className="primary" disabled={!draft.name.trim()||!draft.steps.trim()||!draft.criteria.trim()||!split(draft.files).length} onClick={async()=>{if(await save({type:'journey',journey:{...draft,files:split(draft.files),tickets:split(draft.tickets)}}))set(null)}}>Verify &amp; save</button><button onClick={()=>set(null)}>Cancel</button></div>
    </div>}
    {data.journeys?.map(j=><details key={j.id}><summary>{j.name} · {j.stale.length?'Review sources':j.files.length+' linked files'}<ChevronDown/></summary>
      {j.stale.length>0&&<p className="budgetWarning">Excluded until verified · {j.stale.join(', ')}</p>}
      <p>{j.steps}</p><p>{j.criteria}</p><small>{[...j.files,...j.tickets].join(' · ')}</small>
      {data.notes.filter(n=>j.files.includes(n.source)).map(n=><p key={n.id}>{n.category} · {n.stale?'Stale · ':''}{n.text}</p>)}
      <div className="wrap"><button disabled={!!draft} onClick={()=>edit(j)}>Edit &amp; verify</button><button disabled={!!draft} onClick={()=>{if(window.confirm('Remove this journey from project knowledge?'))save({type:'removeJourney',id:j.id})}}>Remove</button></div>
    </details>)}
  </section>
}
function ProjectSetup({data,save}){
  const [checking,check]=state(false)
  const [values,set]=state(data.profile||{})
  const health=data.health
  return <section className="setup">
    <div className="wrap"><h2>Project setup</h2><button className="right" disabled={checking} onClick={async()=>{check(true);try{await save({type:"inspect"})}finally{check(false)}}}>{checking?"Checking…":"Check readiness"}</button></div>
    <small>Tests one sandbox read and a blank local page in a temporary browser profile. No model calls or project scripts.</small>
    {health&&<>
      <p>{health.issue||'Clean checkout · '+health.commit.slice(0,8)} · {health.dependencies}</p>
      <small>{stamp(health.checked)} · {health.scripts.length?'Available scripts · '+health.scripts.join(', '):'No supported npm scripts'}</small>
      {health.stack?<dl className="readiness">
        <dt>Environment</dt><dd>{[health.git,'Node '+health.node,...health.stack,...health.locks].filter(Boolean).join(' · ')}</dd>
        <dt>Instructions</dt><dd>{health.instructions.join(', ')||'No AGENTS.md found'}</dd>
        <dt>Subprojects</dt><dd>{health.packageCount?health.packageCount+' nested manifests · '+health.packages.join(', '):'No nested npm manifests found'}</dd>
        <dt>Codex sandbox</dt><dd>{health.access||"Run Check readiness"}{health.access&&health.access!=='File read passed'&&' · Supply specific source paths or check sandbox permissions and retry.'}</dd>
        <dt>Browser</dt><dd>{health.browser||"Run Check readiness"} · App behavior unverified</dd>
      </dl>:<p>Check again to test sandbox and browser access.</p>}
    </>}
    <details open={!data.profile}><summary>Product profile <ChevronDown/></summary>
      <p>Shared with agents on new repository tasks. Leave unknown fields blank.</p>
      {health?.draft&&Object.values(health.draft).some(Boolean)&&<div className="panel">
        <strong>Suggested from {health.source}</strong>{Object.entries(health.draft).filter(([,v])=>v).map(([k,v])=><p key={k}>{k} · {v}</p>)}
        <button onClick={()=>set(Object.fromEntries(Object.entries(health.draft).map(([k,v])=>[k,values[k]||v])))}>Fill empty fields</button>
      </div>}
      {Object.entries({audience:'Who uses this product?',objective:'Product goal',priority:'Current priority',measure:'How will you measure success?',avoid:'Non-goals'}).map(([id,label])=><Field title={label} key={id}><input maxLength={600} value={values[id]||''} onChange={e=>set({...values,[id]:e.target.value})}/></Field>)}
      <button className="primary" onClick={()=>save({type:'profile',profile:values})}>Save profile</button>
    </details>
  </section>
}

function Task({t,project,scripts,online,act,busy,follow,remember,agents,parent}){
  const decision=['needs-review','review changes'].includes(t.status)
  const [msg,setMsg]=state(''),[to,setTo]=state('Team'),[plan,setPlan]=state(t.plan),[limits,setLimits]=state({calls:t.maxCalls,tokens:t.maxTokens})
  effect(()=>setPlan(t.plan),[t.plan])
  const adjust=<details className="adjust"><summary><Settings2/>Adjust limits<ChevronDown/></summary><Limits o={limits} set={v=>setLimits({...limits,...v})}/><button onClick={()=>act({action:'limit',...limits})}>Update limits</button></details>
  const next=t.queue[0], waiting=pending.includes(t.status),active=running.includes(t.status)
  const future=t.queue.slice(active?1:0)
  const targets=['Team',...new Set(future.flat().map(a=>a.name))]
  const [consult,choose]=state(agents[0]?.name)
  effect(()=>{if(!targets.includes(to))setTo('Team')},[t.revision])
  const send=action=>act({action,text:msg,to}).then(ok=>{if(ok)setMsg('')})
  const goal=t.options.goal.trim()
  const title=goal.match(/^.{1,105}?[.!?](?=\s|$)/)?.[0]|| (goal.length>105?goal.slice(0,100)+'…':goal)
  const diff=t.diff&&<Diff text={t.diff} applied={t.status==='applied'||t.alreadyPresent}/>
  return <>
    {!!(t.journeys?.length||t.declined?.length||t.features?.length||t.recentWork?.length)&&<details className="original"><summary><BookOpen/>Project context · {t.features?.length||0} features · {t.recentWork?.length||0} recent tasks <ChevronDown/></summary>
      {t.journeys?.map((j,i)=><p key={i}><strong>{j.name}</strong> · {j.reason}<br/>{j.steps} · {j.criteria}<br/>{[...j.files,...j.tickets].join(', ')}</p>)}
      {t.declined?.map(line=><p key={line}>Declined · {line}</p>)}
      {t.features?.map(f=><p key={f.name}><strong>{f.name}</strong> · {[...f.files,...f.tests].join(', ')}</p>)}
      {t.recentWork?.map((line,i)=><p key={i}>{line}</p>)}
    </details>}
    <CheckReports t={t} stamp={stamp}/>
    {(title!==goal||goal.length>100||!!t.attachments?.length)&&<details className="original"><summary><Paperclip/>Full request{t.attachments?.length?" · "+t.attachments.length+" attached":""} <ChevronDown/></summary><Gallery files={t.attachments}/><Message>{goal}</Message></details>}
    <div className="row taskmeta">{active&&<button className="right" disabled={busy||t.status!=='running'} onClick={()=>act({action:'pause'})}><Pause/>Pause after stage</button>}
    {!t.archived&&open(t)&&!decision&&<button className="danger" disabled={busy} onClick={()=>act({action:'stop'})}><Square/>Stop</button>}</div>
    {t.options.parent&&<button className="link parent" onClick={parent}>← Return to original task</button>}
    {t.accessCheck&&<small>Sandbox · {t.accessCheck}</small>}
    {t.similarWork?.length>0&&t.status==='idea'&&<div className="budgetWarning">Possible duplicate · {t.similarWork.join(' · ')}</div>}
    {t.error&&<div className="alert">{t.error}</div>}
    {t.status==='queued'&&<div className="panel">
      <strong>{t.reason||'Waiting for an available agent'}</strong>
      <div className="wrap foot"><Select label="Queue priority" value={t.options.priority||'normal'} set={priority=>act({action:'priority',priority})} items={[['high','High priority'],['normal','Normal priority'],['low','Low priority']]}/>
      <button disabled={busy} onClick={()=>act({action:'pause'})}>Pause task</button></div>
    </div>}
    {decision&&!t.archived?<Decision key={t.status} t={t} act={act} busy={busy} limits={adjust}>{diff}</Decision>:diff}
    {!(decision||waiting||active)&&!t.approval&&<>
    {t.memory.length>0&&<details><summary><BookOpen/>Context used · {t.memory.length} notes</summary>{t.memory.map((n,i)=><p key={i}>{n.source} · {n.reason&&n.reason+" · "}{n.text}</p>)}</details>}
    {t.steps.map((s,i)=>{
      const prior=t.status==='idea'&&i<t.steps.length-1
      const report=<>{t.messages.filter(m=>m.after===i).map((m,j)=><p className="mine" key={j}>@{m.to} {m.text}</p>)}<Report step={s}/></>
      return prior?<details key={i}><summary>Earlier response · {stamp(s.time)} <ChevronDown/></summary>{report}</details>:<React.Fragment key={i}>{report}</React.Fragment>
    })}
    {t.messages.filter(m=>m.after>=t.steps.length).map((m,j)=><p className="mine" key={j}>@{m.to} {m.text}</p>)}
</>}
    {t.status==='idea'&&!t.archived&&<Implementation key={t.steps.length} {...{t,project,scripts,act,busy,adjust,msg,setMsg,send}}/>}
    {t.contract&&<details className="original"><summary>Approved assignment <ChevronDown/></summary><strong>{t.contract.objective}</strong><Message>{t.contract.criteria}</Message><p>Excluded · {t.contract.exclusions||'None'}</p><p>Scope · {t.contract.scope.join(', ')||'Whole project'}</p></details>}
    {t.ideaApproval&&<details className="original"><summary><Lightbulb/>Idea approved · {stamp(t.ideaApproval.time)} <ChevronDown/></summary><Message>{t.ideaApproval.request}</Message></details>}
    {t.approval&&<div className="panel approved"><strong>Approved by you · {stamp(t.approval.time)}</strong>
      <p>{t.approval.override?'Reviewer decision overridden. ':''}{t.approval.commit?'Committed locally · '+t.approval.commit.slice(0,10):t.approval.alreadyPresent?'Patch already present. No files changed.':t.write?'Patch applied to your checkout.':'Result accepted.'}</p>
      {t.approval.note&&<Message>{t.approval.note}</Message>}</div>}
    {!t.archived&&open(t)&&!decision&&t.status!=='queued'&&<div className="panel guidance">
      {waiting&&next&&<h3>Next step · {next.map(a=>a.name).join(' + ')}</h3>}
      {waiting&&next?.[0].stage==='execute'&&t.plan&&<Field title="Edit the plan before execution"><textarea value={plan} onChange={e=>setPlan(e.target.value)}/></Field>}
      {waiting&&next&&<button disabled={busy||!!msg.trim()||!!(t.plan&&!plan.trim())} className="primary" onClick={()=>act({action:'continue',text:plan})}><Play/>{t.status==='blocked'?'Retry stage':t.status==='paused'?'Resume':'Approve and continue with '+next.map(a=>a.name).join(' + ')}</button>}
      <details open={!!msg.trim()}><summary>Add instructions or ask someone else <ChevronDown/></summary>
      <Field title="Instructions for the next turn"><textarea rows="2" value={msg} onChange={e=>setMsg(e.target.value)} placeholder="Add guidance or request changes…"/></Field>
      <div className="wrap"><Select label="Message recipient" value={to} set={setTo} items={targets.map(n=>[n,'@'+n])}/>
        <button disabled={!msg.trim()||busy||!targets.includes(to)||!future.length} onClick={()=>send('message')}>Queue message</button>
        {waiting&&t.attempt<t.maxRevisions&&t.steps.some(s=>s.stage==='execute')&&<button disabled={!msg.trim()||busy} onClick={()=>send('revise')}>Request revision</button>}
      </div>
      <small>Messages are delivered on the next matching turn. Running calls keep their original input.</small>
      {waiting&&next&&agents.length>0&&<details><summary><Users/>Consult another specialist</summary>
        <p>Insert one read-only call before the next stage using the instructions above.</p>
        <div className="row"><Select label="Consult specialist" value={consult} items={agents.map(a=>a.name)} set={choose}/>
        <button disabled={busy} onClick={async()=>{if(await act({action:'consult',to:consult,text:msg}))setMsg('')}}>Consult now · 1 call</button></div>
      </details>}
      </details>{waiting&&adjust}
    </div>}
    {(decision||active||waiting||t.approval)&&<>
      <details className="activityLog"><summary>Activity · {t.steps.length} {t.steps.length===1?'call':'calls'} <ChevronDown/></summary>
      {t.memory.length>0&&<details><summary>Context · {t.memory.length} notes <ChevronDown/></summary>{t.memory.map((n,i)=><p key={i}>{n.source} · {n.reason&&n.reason+" · "}{n.text}</p>)}</details>}
      {t.steps.map((s,i)=><React.Fragment key={i}>
        <details className="stage" open={s.status==='running'||(waiting&&!decision&&i===t.steps.length-1)}>
          <summary><i className={'dot '+s.status}/><strong>{s.name}</strong><span>{s.status==='running'?s.activity?.at(-1)||'Working':s.status==='done'?({review:'Review complete',execute:'Work complete',plan:'Plan ready'}[s.stage]||'Done'):s.status}</span><ChevronDown className="right"/></summary>
          {t.messages.filter(m=>m.after===i).map((m,j)=><p className="mine" key={j}>@{m.to} {m.text}</p>)}
          <Report step={s}/>
        </details>
      </React.Fragment>)}
      {t.messages.filter(m=>m.after>=t.steps.length).map((m,j)=><p className="mine" key={j}>@{m.to} {m.text}</p>)}
      </details>
    </>}
    {!active&&<div className="wrap foot">
      {!t.archived&&decision&&<button className="danger" disabled={busy} onClick={()=>act({action:'stop'})}>Stop task</button>}<button onClick={()=>follow(false)}><MessageSquare/>Start follow-up</button>
      {!t.archived&&t.canHandoff&&<button className="primary" disabled={busy} title="Use this answer and attachments in a separate copy. Stop for approval." onClick={()=>act({action:'handoff'})}>Send to Developer in isolated copy <ArrowRight/></button>}
      {t.status==='planned'&&t.options.mode==='live'&&<button className="primary" onClick={()=>follow(true)}>Resume plan <ArrowRight/></button>}
      {t.steps.some(s=>s.output)&&<button onClick={remember}><BookOpen/>Save a note</button>}</div>}
  </>
}
function Settings({page,data,save,seed}){
  const [agents,setAgents]=state(data.agents),[raw,setRaw]=state(data.raw),[expected,setExpected]=state(data.raw)
  const [findFeature,searchFeatures]=state('')
  const [note,setNote]=state({text:seed||'',source:'',pin:false})
  const [idx,choose]=state(0)
  const a=agents[idx]
  const edit=v=>setAgents(agents.map((x,i)=>i===idx?{...x,...v}:x))
  if(page==='Agents')return <><h1>Agents</h1><p>Choose read-only specialists for custom teams. Edit the core roles under Workflows.</p>
    <div className="wrap foot">{agents.map((x,i)=><button key={i} className={idx===i?'tinted':''} onClick={()=>choose(i)}><Avatar name={x.name}/>{x.name}</button>)}<button onClick={()=>{choose(agents.length);setAgents([...agents,{name:'Specialist'+(agents.length+1),instructions:'',provider:'codex'}])}}><Plus/>Add agent</button></div>
    {a&&<div className="panel"><Field title="Agent name"><input value={a.name} onChange={e=>edit({name:e.target.value})}/></Field>
      <Field title="Instructions"><textarea value={a.instructions} onChange={e=>edit({instructions:e.target.value})}/></Field>
      <Field title="Model"><input placeholder="Use Codex default" value={a.model||''} onChange={e=>edit({model:e.target.value||undefined})}/></Field>
      <Field title="Reasoning effort"><Select label="Reasoning effort" value={a.effort||''} items={[['','Default'],'minimal','low','medium','high','xhigh','max','ultra','persistent']} set={effort=>edit({effort:effort||undefined})}/></Field>
      <button className="danger" onClick={()=>{setAgents(agents.filter((_,i)=>i!==idx));choose(0)}}><Trash2/>Remove agent</button></div>}
    <button className="primary" onClick={()=>save({type:'agents',agents})}><Save/>Save agents</button></>
  if(page==='Workflows')return <><h1>Workflows</h1><p>Edit this project’s workflows.json. Each role supports optional model and effort fields. Active tasks keep their original configuration.</p>
    <textarea className="code" spellCheck={false} aria-label="Workflow JSON" value={raw} onChange={e=>setRaw(e.target.value)}/>
    <div className="row"><button onClick={()=>{setExpected(data.raw);setRaw(data.raw)}}>Reload</button><button className="primary" onClick={async()=>{if(await save({type:'flows',raw,expected}))setExpected(raw.trim()+'\n')}}><Save/>Validate & save</button></div></>
  const map=data.featureMap
  const features=(map?.features||[]).filter(f=>[f.name,...f.files,...f.tests].join(' ').toLowerCase().includes(findFeature.toLowerCase()))
  return <><h1>Project knowledge</h1><ProjectSetup {...{data,save}}/>
    <div className="wrap"><h2>Feature map</h2><button className="right" onClick={()=>save({type:'map'})}><RotateCcw/>{map?'Refresh map':'Build map'}</button></div>
    <p>Grouped by tracked filenames. Confirm the behavior in code. {map&&map.features.length+' of '+map.total+' groups · '+stamp(map.updated)+(map.reused!=null?' · '+map.reused+' paths reused · '+map.added+' indexed · '+map.removed+' removed':'')}</p>
    {map&&<><input type="search" placeholder="Find a feature or file" aria-label="Find a feature" value={findFeature} onChange={e=>searchFeatures(e.target.value)}/>
      <div className="featureMap">{features.map(f=><details key={f.name}><summary>{f.name}<small>{f.files.length} files · {f.tests.length} tests</small><ChevronDown/></summary>
        {[...f.files,...f.tests].map(path=><button className="link" key={path} onClick={()=>setNote({...note,source:path,feature:f.name})}>{path} · Link to note</button>)}
        {data.notes.filter(n=>n.feature===f.name).map(n=><p key={n.id}>{n.stale?'Stale · ':''}{n.text}</p>)}
      </details>)}{!features.length&&<p>No matching files.</p>}</div></>}
    {map&&<Journeys {...{data,save}}/>}
    <h2>Project notes</h2><p>Up to four relevant or pinned notes travel with a task. Stale notes are excluded.</p>
    <div className="panel"><div className="wrap"><Field title="Category"><Select label="Category" items={['Product','Engineering','Design','Decision','Lesson']} value={note.category||'Decision'} set={category=>setNote({...note,category})}/></Field>
    <Field title="Feature"><Select label="Feature" items={[[ '', 'Project-wide'],...new Set([...(map?.features||[]).map(f=>f.name),...(note.feature?[note.feature]:[])])]} value={note.feature||''} set={feature=>setNote({...note,feature})}/></Field></div><Field title="Note"><textarea value={note.text} onChange={e=>setNote({...note,text:e.target.value})}/></Field>
    <Field title="Source file · optional"><input value={note.source} placeholder="Relative path or leave blank to track Git HEAD" onChange={e=>setNote({...note,source:e.target.value})}/></Field>
    {!note.source&&<label className="check"><input type="checkbox" checked={!!note.persistent} onChange={e=>setNote({...note,persistent:e.target.checked})}/>Keep valid across commits until edited</label>}
    <label className="check"><input type="checkbox" checked={note.pin} onChange={e=>setNote({...note,pin:e.target.checked})}/>Pin for all repository tasks</label>
    <button className="primary" disabled={!note.text.trim()} onClick={async()=>{if(await save({type:'note',...note,category:note.category||'Decision'}))setNote({text:'',source:'',pin:false})}}><Save/>Save note</button></div>
    {data.notes.map(n=><div className="panel" key={n.id}><small>{n.category||'Note'} · {n.feature&&n.feature+' · '}{n.stale?'Stale · ':n.pin?'Pinned · ':''}{n.source||(n.persistent?'Persistent':'Git HEAD')} · {stamp(n.updated)}</small><p>{n.text}</p><div className="wrap"><button onClick={()=>{setNote(n);window.scrollTo(0,0)}}>Edit & verify</button><button onClick={()=>save({type:'forget',id:n.id})}>Forget</button></div></div>)}</>
}
const initialView=new URLSearchParams(location.search)
function App(){
  const [sidebar,setSidebar]=usePreference('sidebar','compact')
  const compact=sidebar==='compact'
  const toggleLabel=compact?'Expand sidebar':'Collapse sidebar'
  const [project,projectSet]=state(initialView.get('project')||'home'),[page,setPage]=state('Workspace'),[id,select]=state(initialView.get('task')||''),[data,load]=state(null)
  const [draft,setDraft]=state(initial),[preview,setPreview]=state(null),[err,error]=state(''),[busy,setBusy]=state(false)
  const [online,connected]=state(false),[drawer,setDrawer]=state(''),[seed,setSeed]=state(''),[saved,setSaved]=state('')
  const [path,setPath]=state(''),[routingError,routeError]=state('')
  const counter=ref(0)
  const go=(p,key='')=>{setDrawer('');setPage(p);select(key);setSeed('');error('');setSaved('');if(page!=='Workspace'||p!=='Workspace')window.scrollTo(0,0)}
  async function refresh(){
    const request=++counter.current
    try{const d=await api(project,null,id);if(counter.current!==request)return
      d.history.sort((a,b)=>b.updated.localeCompare(a.updated))
      load(d)
      if(!Object.hasOwn(d.flows,draft.workflow))setDraft(v=>({...v,workflow:Object.keys(d.flows)[0]}))
    }catch(e){if(request===counter.current)error(e.message)}
  }
  effect(()=>{
    const query=new URLSearchParams()
    if(project!=='home')query.set('project',project)
    if(id)query.set('task',id)
    window.history.replaceState(null,'',query.size?'/?'+query:'/')
    refresh()
    const stream=new EventSource('/events')
    stream.onmessage=()=>{connected(true);refresh()}
    stream.onerror=()=>connected(false)
    return ()=>{counter.current++;stream.close()}
  },[project,id])
  const fingerprint=data?.raw+JSON.stringify(data?.agents)
  const routeKey=JSON.stringify({fingerprint,...draft,scope:undefined,attachments:undefined,checks:undefined,autopilot:undefined,write:false})
  effect(()=>{
    if(page!=='Workspace'||!data||!draft.goal.trim()){setPreview(null);routeError('');return}
    let ok=true;routeError('')
    const timer=setTimeout(async()=>{
      try{const p=await api(project,{type:'preview',options:{...draft,attachments:undefined,scope:undefined,checks:undefined,goal:draft.goal.trim()||'Build a feature'}})
        if(ok)setPreview({...p,routeKey})
      }catch(e){if(ok)routeError(e.message)}
    },160)
    return ()=>{ok=false;clearTimeout(timer)}
  },[routeKey,fingerprint,page,project])
  function switchProject(key){
    projectSet(key);load(null);go('Workspace');setDraft(initial);setPreview(null)
  }
  async function save(body){
    if(busy)return false
    setBusy(true);error('');setSaved('')
    try{
      const result=await api(project,body)
      if(result.id){setDraft({...initial,workflow:draft.workflow});setPreview(null);go('Workspace');window.scrollTo(0,0)}
      else if(result.project){setPath('');if(result.project===project){setDrawer('');refresh()}else {switchProject(result.project);go("Memory")}}
      else{await refresh();if(body.type!=='command'&&!(page==='Workspace'&&body.type==='agents'))setSaved('Saved')}
      return true
    }catch(e){
      error(e.message)
      requestAnimationFrame(()=>document.querySelector('[role="alert"]')?.scrollIntoView({block:'nearest'}))
      return false
    }
    finally{setBusy(false)}
  }
  if(!data)return <div className="loading">{err?<>{err} <a href="/">Open workspace</a></>:'Opening Atelier…'}</div>
  const current=data.projects.find(p=>p.id===project),t=data.task?.id===id?data.task:null
  const follow=resume=>{
    if((draft.goal.trim()||draft.attachments?.length)&&!window.confirm('Replace the current draft with this follow-up?'))return
    setDraft({...t.options,dependsOn:undefined,priority:'normal',mode:'live',attachments:t.attachments||[],checks:[],goal:resume?t.options.goal:'',parent:t.options.mode==='live'?t.id:undefined,plan:resume?t.plan:undefined,strategy:resume?'team':'auto',write:false})
    go('Workspace');requestAnimationFrame(()=>document.querySelector('[aria-label="Task prompt"]')?.focus())
  }
  const history=rows=>rows.map(h=><button className={'history '+(id===h.id?'picked':'')} key={h.id} onClick={()=>go('Workspace',h.id)}>
    <span title={h.goal}>{h.ticket} · {h.title||h.goal}</span><small>{page==='History'&&stamp(h.updated)+' · '}{({'needs-review':'Changes requested','review changes':'Awaiting approval'})[h.status]||h.status}{h.mode==='demo'?' · Demo':''}</small></button>)
  return <div className={'shell '+drawer+(compact?' compact':'')}>
    {drawer&&<button className="scrim" aria-label="Close sidebar" onClick={()=>setDrawer('')}/>}
    <aside id="navigation">
      <div className="brand"><span><DraftingCompass/></span><b>Atelier</b>
        <button className="sidebarToggle" aria-controls="navigation" aria-expanded={!compact} aria-label={toggleLabel} title={toggleLabel} onClick={()=>setSidebar(compact?'expanded':'compact')}>
          {compact?<PanelLeftOpen/>:<PanelLeftClose/>}
        </button></div>
      <button className="project" title={current?.name} aria-label={current?.name} onClick={()=>setDrawer(drawer==='picker'?'':'picker')}><Folder/><span>{current?.name}</span><ChevronsUpDown className="right"/></button>
      <div className="nav">{Object.entries(pages).map(([name,Icon])=><button key={name} title={name==='Memory'?'Knowledge':name} aria-label={name==='Memory'?'Knowledge':name} className={page===name?'picked':''} onClick={()=>go(name)}><Icon/><span>{name==='Memory'?'Knowledge':name}</span></button>)}</div>

    </aside>
    {drawer==='picker'&&<div className="picker"><div className="row"><h2>Projects</h2><button className="right" onClick={()=>setDrawer('')}><X/></button></div>
      {data.projects.map(p=><button key={p.id} className="history" onClick={()=>p.id===project?setDrawer(''):switchProject(p.id)}><span>{p.name} · {p.active} active</span><small>{p.path}</small></button>)}
      <Field title="Path to a trusted Git project"><input value={path} onChange={e=>setPath(e.target.value)} placeholder="Absolute project directory"/></Field>
      <button className="primary" onClick={()=>save({type:'project',path})}><Plus/>Add project</button>{err&&<p className="alert">{err}</p>}</div>}
    <main>
      <header><button className="mobile" aria-label="Navigation" onClick={()=>setDrawer('navopen')}><Menu/></button><span>{current?.name}</span><ChevronRight/><strong>{page==='Memory'?'Knowledge':page}</strong>
        <div className="topStats right">
          {!online?<span className="connection offline" role="status">Reconnecting</span>:data.team&&<span>Today · {fmt(data.team.spent)} tokens · {data.team.dailyTokens?fmt(data.team.dailyTokens)+' daily limit':'No daily limit'}</span>}
        </div><button className="teamBtn" aria-label="Details" aria-expanded={drawer==='teamopen'} onClick={()=>setDrawer('teamopen')}><Users/> Details</button>
      </header>
      <article>
        {err&&!t&&<div role="alert" className="alert">{err} <button onClick={()=>error('')}><X/></button></div>}
        {saved&&<small className="saved">✓ {saved}</small>}
        {page==='Workspace'&&data.team&&<Team key={project} askOwner={()=>{
          setDraft(v=>({...v,strategy:'idea',plan:undefined,write:false,goal:v.goal.trim()||'Suggest one improvement that would make this product more useful to its users.'}))
          requestAnimationFrame(()=>document.querySelector('[aria-label="Task prompt"]')?.focus())
        }} draft={draft} error={err} {...{data,go,t,online,save,busy}}
          composer={<div className="assignment"><Composer {...{data,draft,setDraft,busy}} preview={draft.goal.trim()?preview:null} ready={!!preview&&preview.routeKey===routeKey&&!routingError} routingError={routingError} start={write=>save({type:'start',options:{...draft,write,mode:'live',scope:write||preview?.kind==='idea'?draft.scope?.map(p=>p.trim()).filter(Boolean):[],checks:write||preview?.kind==='idea'&&preview.flow.access==='workspace-write'?draft.checks:[]}})}/></div>}>
          {t&&<section className="focusedTask">{err&&<div role="alert" className="alert">{err}<button aria-label="Dismiss error" onClick={()=>error('')}><X/></button></div>}<Task key={id} project={project} scripts={data.scripts} parent={()=>go('Workspace',t.options.parent)} agents={data.agents} {...{t,busy,follow,online}} act={command=>save({type:'command',command:{...command,id,revision:t.revision}})} remember={()=>{go('Memory');setSeed(t.steps.filter(s=>s.output&&s.stage!=='review').at(-1)?.output?.slice(0,4000)||'')}}/></section>}
        </Team>}
        {page==='History'&&<><h1>Task history</h1><p>{data.history.length} saved conversations in {current?.name}</p>{history(data.history.filter(h=>!h.archived))}
          {data.history.some(h=>h.archived)&&<><h2 className="foot">Removed from board</h2>{history(data.history.filter(h=>h.archived))}</>}</>}
        {page==='Usage'&&<><h1>Usage</h1><p>Live dashboard tasks · {data.history.filter(h=>h.mode==='live').length} runs</p><div className="panel"><Usage large rows={data.history.filter(h=>h.mode==='live').map(h=>({...h,outputTokens:h.output}))}/></div>
          {data.history.map(h=><button key={h.id} className="history" onClick={()=>go('Workspace',h.id)}><span>{h.ticket} · {h.title||h.goal}</span><small>{h.mode} · {h.calls} calls · {fmt(h.tokens)} tokens · {stamp(h.updated)}</small></button>)}
          {data.terminal.length>0&&<><h2 className="foot">CLI and earlier runs</h2><p>Reported separately because only totals were recorded.</p>
            {data.terminal.map(h=><div className="history" key={h.id}><span>{h.name} · {h.status}</span><small>{h.demo?'demo':'live'} · {h.calls} calls · {fmt(h.tokens)} tokens · {stamp(h.updated)}</small></div>)}</>}</>}
        {['Agents','Memory','Workflows'].includes(page)&&<Settings key={page+project} {...{data,save,page,seed}}/>}
      </article>
    </main>
    <section className="rail"><div className="railhead"><Settings2/>Details <button className="right teamBtn" aria-label="Close team" onClick={()=>setDrawer('')}><X/></button></div>
      {data.team&&<TeamDetails key={project} {...{data,save,busy}} open={id=>go('Workspace',id)}/>}
      {drawer==='teamopen'&&(err?<p className="alert" role="alert">{err}</p>:saved&&<small className="saved">{saved}</small>)}
      {page==='Workspace'&&!t&&data.team?<div className="section"><h3>Project usage</h3><Usage rows={data.history.filter(h=>h.mode==='live').map(h=>({...h,outputTokens:h.output}))}/></div>:<Roster t={t} preview={page==='Workspace'?preview:null} data={data}/>}
    </section>
  </div>
}
createRoot(document.getElementById('root')).render(<App/>)

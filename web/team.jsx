import React,{useState,useEffect} from 'react'
import {createPortal} from 'react-dom'
import {Floor} from './floor.jsx'
import {usePreference} from './preference.jsx'
import {taskTone,taskColumns,workspaceRows,activity,matches} from './floor.mjs'
import {Users,Plus,Minus,Activity,Search,LayoutGrid,List,Circle,LoaderCircle,CircleCheck,CircleAlert,CircleX,Eye,ChevronDown,ChevronRight,X} from 'lucide-react'

const format=n=>n.toLocaleString()
const taskTitle=h=>h.goal.match(/^.{1,105}?[.!?](?=\s|$)/)?.[0]||(h.goal.length>100?h.goal.slice(0,97).trimEnd()+'…':h.goal)
const stamp=h=>new Date(h.updated).toLocaleString(undefined,{month:'short',day:'numeric',hour:'numeric',minute:'2-digit'})
export function TeamDetails({data,save,busy,open}){
  const {team,history}=data
  const [budget,setBudget]=useState(team.dailyTokens||'')
  const [capacity,setCapacity]=useState({})
  useEffect(()=>setBudget(team.dailyTokens||''),[team.dailyTokens])
  const byId=new Map(history.map(h=>[h.id,h]))
  return <div className="section teamDetails">
    <details><summary>All roles ({team.roles.length})<ChevronDown/></summary><div className="roleList">{team.roles.map(r=><div key={r.name}>
      <strong>{r.name}</strong><small>{r.tasks.length} of {r.capacity} busy</small>
      {r.tasks.map(id=><button className="link" key={id} onClick={()=>open(id)}>{byId.get(id)?.goal}</button>)}
    </div>)}</div></details>
    <details><summary>Team settings<ChevronDown/></summary><div className="officeLimits">
      <form onSubmit={async e=>{
        e.preventDefault()
        const values=Object.fromEntries(team.roles.map(r=>[r.name,Number(capacity[r.name]??r.capacity)]))
        if(await save({type:'team',settings:{capacity:values,dailyTokens:budget?Number(budget):undefined}}))setCapacity({})
      }}>
        <label className="field">Daily project token threshold<input type="number" min="1" placeholder="No limit" value={budget} onChange={e=>setBudget(e.target.value)}/></label>
        <p>Counts live dashboard calls by local start date. Running stages can exceed this threshold. Resume blocked tasks manually.</p>
        <h3>Concurrent assignments per role</h3>
        <div className="capacities">{team.roles.map(r=><label key={r.name} className="field">{r.name}<input type="number" required min="1" max="8" value={capacity[r.name]??r.capacity} onChange={e=>setCapacity({...capacity,[r.name]:e.target.value})}/></label>)}</div>
        <p>More slots allow more simultaneous calls. Each task keeps its own context, review and approval.</p>
        <button className="primary" disabled={busy}>Save team settings</button>
      </form>
    </div></details>
  </div>
}

function TaskDrawer({row,t,close,children,save,busy}){
  const dialog=React.useRef(null)
  React.useLayoutEffect(()=>{
    const node=dialog.current
    node.showModal()
    return ()=>node.close()
  },[])
  return createPortal(
    <dialog ref={dialog} className="taskDrawer" aria-labelledby="taskTitle"
      onCancel={e=>{e.preventDefault();close()}}
      onClick={e=>{if(e.target===dialog.current&&e.clientX<dialog.current.getBoundingClientRect().left)close()}}>
      <div className="drawerBar">
        <strong>{row.ticket} · {row.label}</strong>
        <button className="right boardVisibility" disabled={busy||['queued','running','stopping','pausing','applying','needs-inspection'].includes(t.status)}
          title={['queued','running','stopping','pausing'].includes(t.status)?'Pause or stop this task first':'Removed tasks stay in History'}
          onClick={async()=>{
            if(!t.archived&&t.reserved&&!window.confirm('Remove this proposal from the board and release its files for other tasks? The proposal stays in History.'))return
            if(await save({type:'command',command:{action:t.archived?'restore':'archive',id:t.id,revision:t.revision}})&&!t.archived)close()
          }}>{t.archived?'Restore to board':'Remove from board'}</button>
        <button aria-label="Close task details" title="Close (Esc)" onClick={close}><X/></button>
      </div>
      <div className="drawerBody" tabIndex={0} role="region" aria-label="Task details">
        <h2 id="taskTitle">{t.title||taskTitle({...row,goal:t.options.goal})}</h2>
        <small>{stamp(row)} · {t.steps.length} of {t.maxCalls} calls · {format(row.tokens)}{row.maxTokens?' of '+format(row.maxTokens)+' tokens':' tokens · No task limit'}</small>
        {children}
      </div>
    </dialog>,document.body)
}

function ago(time,now){
  const mins=Math.max(0,Math.floor((now-Date.parse(time))/60000))
  return mins<1?'Just now':mins<60?mins+'m ago':mins<1440?Math.floor(mins/60)+'h ago':Math.floor(mins/1440)+'d ago'
}

const statusIcons={neutral:Circle,info:LoaderCircle,warning:CircleAlert,error:CircleX,success:CircleCheck}
const stages={'Queued':'neutral','Working':'info','In review':'info','Needs you':'warning','Completed':'success'}

function Status({h,name,showOwner=false}){
  const tone=taskTone(h)
  const Icon=statusIcons[tone]
  return <span className="taskState" data-tone={tone}><Icon aria-hidden="true"/><span>{showOwner&&name&&h.status==='running'&&name+' · '}{activity(h,name)}</span></span>
}

function CardDetails({h,now}){
  const stats=h.stats,checks=h.checks
  const working=h.status==='running'
  const total=h.done+h.remaining
  return <>
    <small className="ticketLine">{h.ticket}<time title={stamp(h)}>{ago(h.updated,now)}</time></small>
    <strong>{h.title||taskTitle(h)}</strong>
    {working&&h.owners.length?h.owners.map(name=><Status showOwner key={name} h={h} name={name}/>):<Status h={h}/>}
    {working&&total>0&&<small className="stageCount">
      <progress value={h.done} max={total} aria-label="Finished agent calls"/>{h.done}/{total} calls
    </small>}
    {h.issue&&['blocked','needs-review'].includes(h.status)&&<small className="issueText">{h.issue}</small>}
    {(checks||stats?.files>0)&&<small className="cardFacts">
      {checks&&<b data-tone={checks.passed===checks.total?'success':'error'}>{checks.passed===checks.total?checks.total+' passed':(checks.total-checks.passed)+' failed'}</b>}
      {stats?.files>0&&<>{stats.files} {stats.files===1?'file':'files'}
        {(!stats.binary||stats.added+stats.removed>0)&&<><i>+{stats.added}</i><em>−{stats.removed}</em></>}
      </>}
    </small>}
  </>
}

function Ideas({history,open,askOwner}){
  const dialog=React.useRef(null)
  const [tab,setTab]=useState('Pending')
  const ideas=history.filter(h=>!h.archived&&(h.ideaApproved||h.kind==='idea'))
  const group=h=>h.ideaApproved?'Approved':h.status==='stopped'?'Dismissed':'Pending'
  const rank={low:1,medium:2,high:3}
  const score=({ideaRatings:r})=>r?.impact?(rank[r.impact]*3+(rank[r.confidence]||0)-(rank[r.effort]||0)):0
  const items=ideas.filter(h=>group(h)===tab).sort((a,b)=>score(b)-score(a))
  return <>
    <button onClick={()=>dialog.current.showModal()}>Ideas · {ideas.filter(h=>group(h)==='Pending').length}</button>
    {createPortal(<dialog className="taskDrawer" aria-label="Ideas inbox" ref={dialog}>
      <div className="drawerBar"><strong>Product Owner</strong><button className="right" aria-label="Close ideas" onClick={()=>dialog.current.close()}><X/></button></div>
      <div className="drawerBody"><h2>Ideas inbox</h2>
        <div className="wrap">{['Pending','Approved','Dismissed'].map(label=><button key={label} aria-pressed={tab===label} onClick={()=>setTab(label)}>{label}</button>)}</div>
        <p>Ranked by estimated impact, confidence and effort.</p>
        {items.map(h=><button className="eventLine" key={h.id} onClick={()=>{dialog.current.close();open(h.id)}}>
          <small>{h.ticket} · {h.status==='idea'?'Awaiting approval':h.status}</small><strong>{h.title||h.goal}</strong>
          {h.ideaRatings?.impact&&<small>Impact {h.ideaRatings.impact} · Effort {h.ideaRatings.effort||'—'} · Confidence {h.ideaRatings.confidence||'—'}</small>}
        </button>)}
        {!items.length&&<p>No {tab.toLowerCase()} ideas.</p>}
        <button className="primary" onClick={()=>{dialog.current.close();askOwner()}}><Plus/>Ask for an idea</button>
      </div>
    </dialog>,document.body)}
  </>
}

function Recent({tasks,open,now}){
  const dialog=React.useRef(null)
  const entries=tasks.flatMap(h=>(h.events?.length?h.events:[{time:h.updated,text:h.label}]).map(e=>({...e,h})))
    .sort((a,b)=>b.time.localeCompare(a.time)).slice(0,30)
  const latest=entries[0]
  if(!latest)return null
  return <>
    <button className="latest" aria-label={'Recent activity · '+latest.h.ticket+' · '+latest.text} aria-haspopup="dialog" onClick={()=>dialog.current.showModal()}>
      <Activity/><b>{latest.h.ticket}</b><span data-tone={taskTone(latest.h)}>{latest.text}</span><small>{ago(latest.time,now)}</small><ChevronRight/>
    </button>
    {createPortal(<dialog ref={dialog} className="taskDrawer" aria-label="Recent activity" onClick={e=>{
      if(e.target===dialog.current&&e.clientX<dialog.current.getBoundingClientRect().left)dialog.current.close()
    }}>
      <div className="drawerBar"><strong>Recent activity</strong><button className="right" aria-label="Close activity" onClick={()=>dialog.current.close()}><X/></button></div>
      <div className="drawerBody">{entries.map(({h,time,text},index)=>
        <button className="eventLine" key={index} onClick={()=>{dialog.current.close();open(h.id)}}>
          <small>{h.ticket} · {stamp({updated:time})}</small><strong>{h.title||taskTitle(h)}</strong>{text}
        </button>)}</div>
    </dialog>,document.body)}
  </>
}

function TeamEditor({data,flow,save,busy,error}){
  const dialog=React.useRef(null)
  const [members,setMembers]=useState([])
  const [original,setOriginal]=useState('')
  const [creating,create]=useState(false)
  const [name,setName]=useState(''),[instructions,describe]=useState('')
  const [submitted,submit]=useState(false)
  const fixed=new Set([flow?.beforePlan,flow?.beforeExecute,flow?.beforeReview].flat(2).filter(Boolean).map(a=>a.name.toLowerCase()))
  const changed=original!==JSON.stringify(data.agents)
  const update=(a,placement)=>setMembers(members.map(m=>m===a?{...m,placement}:m))
  const add=()=>{
    setMembers([...members,{name,instructions:instructions.trim(),placement:'develop',provider:'codex'}])
    create(false);setName('');describe('')
  }
  const valid=/^[A-Za-z][A-Za-z0-9_-]{0,39}$/.test(name)&&
    ![...members.map(a=>a.name),...data.team.roles.map(r=>r.name),'You','Checks','Team'].some(n=>n.toLowerCase()===name.toLowerCase())
  return <>
    <button aria-haspopup="dialog" onClick={()=>{
      setMembers(data.agents);setOriginal(JSON.stringify(data.agents));create(false);setName('');describe('');submit(false)
      dialog.current.showModal()
    }}><Users/>Edit team</button>
    {createPortal(<dialog ref={dialog} className="taskDrawer" aria-label="Edit team">
      <div className="drawerBar"><strong>Edit team</strong><button className="right" aria-label="Close team editor" onClick={()=>dialog.current.close()}><X/></button></div>
      <div className="drawerBody rosterEditor">
        <h2>Project team</h2>
        <p>Product Owner suggests an idea. You decide whether it goes to the Manager.</p>
        <p>Choose read-only specialists for new team tasks. Tasks already queued or running keep their team.</p>
        <div className="rosterPath">Manager → Developer → Checks → Reviewer → You</div>
        <p>Core steps stay in place. Specialists at the same step work in parallel and each uses one call per pass.</p>
        {members.map(a=>{
          const included=['develop','review'].includes(a.placement)
          return <div className="memberRow" key={a.name}>
            <div><strong>{a.name}</strong><small>{a.instructions}</small></div>
            {fixed.has(a.name.toLowerCase())?<small>Set in Workflows</small>:<>
              <select aria-label={a.name+' assignment'} value={a.placement||'auto'} onChange={e=>update(a,e.target.value==='auto'?undefined:e.target.value)}>
                <option value="auto">As needed</option><option value="develop">Before development</option>
                <option value="review">Before review</option><option value="off">Off</option>
              </select>
              <button aria-label={(included?'Remove ':'Add ')+a.name} onClick={()=>update(a,included?'off':(a.name==='QA'?'review':'develop'))}>
                {included?<Minus/>:<Plus/>}{included?'Remove':'Add'}
              </button>
            </>}
          </div>
        })}
        {creating?<div className="newMember">
          <label className="field">Agent name<input value={name} maxLength={40} onChange={e=>setName(e.target.value)}/></label>
          {name&&!valid&&<small>Choose a unique name starting with a letter. Use letters, numbers, underscores or hyphens.</small>}
          <label className="field">Instructions<textarea value={instructions} onChange={e=>describe(e.target.value)} placeholder="What should this specialist check or contribute?"/></label>
          <div className="wrap"><button disabled={!valid||!instructions.trim()} onClick={add}>Add to team</button><button onClick={()=>create(false)}>Cancel</button></div>
        </div>:<button className="link" disabled={members.length>=32} onClick={()=>create(true)}><Plus/>New specialist</button>}
        <p>As needed lets Atelier choose by task. Removing a specialist switches them off but keeps them in Agents.</p>
        {changed?<p role="alert">The team changed elsewhere. Reopen this panel to refresh.</p>:submitted&&error&&<p role="alert">{error}</p>}
      </div>
      <div className="rosterActions"><button className="primary" disabled={changed||busy||creating||JSON.stringify(members)===original} onClick={async()=>{
        submit(true)
        if(await save({type:'agents',agents:members}))dialog.current.close()
      }}>Save team</button></div>
    </dialog>,document.body)}
  </>
}

export function Team({data,draft,askOwner,error,go,t,online,composer,children,save,busy}){
  const {team,history}=data
  const running=history.filter(h=>['running','stopping','pausing'].includes(h.status))
  const flow=data.flows[draft.workflow]
  const all=workspaceRows(team,history,data.agents,flow)
  const [query,search]=useState(''),[filter,filterBy]=useState(''),[hover,highlight]=useState(null)
  const [now,setNow]=useState(Date.now)
  useEffect(()=>{const timer=setInterval(()=>setNow(Date.now()),30000);return ()=>clearInterval(timer)},[])
  const {stations}=all
  const tasks=[...all.current,...all.completed,...all.stopped]
  const visible=h=>matches(h,query)&&(!filter||h.status===filter)
  const current=all.current.filter(visible),completed=all.completed.filter(visible),stopped=all.stopped.filter(visible)
  const interactions=h=>({onMouseEnter:()=>highlight(h.id),onMouseLeave:()=>highlight(null),
    onFocus:()=>highlight(h.id),onBlur:()=>highlight(null)})
  const open=id=>go('Workspace',id)
  const [view,setView]=usePreference('view','board')
  const board=view==='board'
  const scroll=React.useRef({})
  const pane=React.useRef(null)
  const scrollers=()=>[pane.current,...pane.current.querySelectorAll('.laneCards')]
  function switchView(next){
    if(view===next)return
    scroll.current[view]=scrollers().map(el=>el.scrollTop)
    setView(next)
  }
  React.useLayoutEffect(()=>{
    scrollers().forEach((el,i)=>{el.scrollTop=scroll.current[view]?.[i]??0})
  },[view])
  const selected=t&&(t.archived?{...history.find(h=>h.id===t.id),label:'Removed'}:tasks.find(h=>h.id===t.id))
  function renderBoard(desk){
    return <>
      <div className="taskBoard" aria-label="Task board">
        {taskColumns({current,completed}).map(({title,tasks})=>{
          const Icon=title==='In review'?Eye:statusIcons[stages[title]]
          return <section key={title} className="lane" data-tone={stages[title]} data-stage={title} aria-label={title}>
            <h3><Icon aria-hidden="true"/>{title}<span>{tasks.length}</span></h3>
            <div className="laneCards">
              {tasks.map(h=><button key={h.id} {...interactions(h)} className={'jobCard'+(desk?.items.some(item=>item.id===h.id)?' highlighted':'')}
                title={h.goal} aria-haspopup="dialog" aria-expanded={selected?.id===h.id} onClick={()=>open(h.id)}>
                <CardDetails h={h} now={now}/>
              </button>)}
            </div>
          </section>})}
      </div>
    </>
  }
  function rows(tasks,desk){
    return tasks.map(h=>{
      const expanded=t?.id===h.id
      const match=desk?.items.some(item=>item.id===h.id)
      return <div key={h.id} className={'assignmentRow'+(match?' highlighted':'')}>
        <button {...interactions(h)} className="assignmentLine" aria-haspopup="dialog" aria-expanded={expanded} onClick={()=>open(h.id)}>
          <span className="owner">{h.owners.join(' + ')||stamp(h)}</span>
          <span className="subject" title={h.goal}>{h.ticket} · {h.title||taskTitle(h)}{h.owners.includes('You')&&<small>{stamp(h)}</small>}
            {h.reason&&h.status==='queued'&&<small>{h.reason}</small>}
          </span>
          <Status h={h} name={h.owners[0]}/>
          <ChevronRight/>
        </button>
      </div>
    })
  }
  const list=(title,tasks)=>tasks.length>0&&<section className="worklist">
    <h3>{title} <small>{tasks.length}</small></h3>
    {rows(tasks)}
  </section>
  return <div className="office">
    <Floor askOwner={askOwner} hover={hover} online={online} stations={stations} open={open}>
      {desk=><>
    <div className="wrap officeTools">
      <TeamEditor {...{data,flow,save,busy,error}}/>
      <Ideas {...{history,open,askOwner}}/>
      <small role="status">{running.length} active · {team.queue.length} queued · {all.current.length} open</small>
      <div className="boardSearch"><Search/><input type="search" aria-label="Search tasks" placeholder="Search tasks" value={query} onChange={e=>search(e.target.value)}/></div>
      <select aria-label="Filter by status" value={filter} onChange={e=>filterBy(e.target.value)}>
        <option value="">All statuses</option>
        {[...new Map(tasks.map(h=>[h.status,h.label]))].map(([value,label])=><option key={value} value={value}>{label}</option>)}
        {filter&&!tasks.some(h=>h.status===filter)&&<option value={filter}>{filter}</option>}
      </select>
      {filter&&<button className="link" onClick={()=>filterBy('')}>Clear filter</button>}
      <div className="viewSwitch" role="group" aria-label="Task layout">
        <button aria-pressed={board} onClick={()=>switchView('board')}><LayoutGrid/>Board</button>
        <button aria-pressed={!board} onClick={()=>switchView('list')}><List/>List</button>
      </div>
    </div>
      <div className="taskPane" ref={pane} key={view}>
        {board&&renderBoard(desk)}
        {!board&&(current.length?<div className="assignments" aria-label="All open tasks">{rows(current,desk)}</div>:<p className="emptyBoard">{query||filter?'No matching open tasks.':'No open tasks. Give the team an assignment below.'}</p>)}
        {!board&&list('Completed',completed)}
      </div>
      </>}
    </Floor>
    {list('Stopped',stopped)}
    <Recent tasks={tasks} open={open} now={now}/>
    {composer}
    {selected&&<TaskDrawer key={t.id} save={save} busy={busy} row={selected} t={t} close={()=>go('Workspace')}>{children}</TaskDrawer>}
  </div>
}

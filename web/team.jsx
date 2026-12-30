import React,{useState,useEffect} from 'react'
import {Floor} from './floor.jsx'
import {usePreference} from './preference.jsx'
import {taskColumns,workspaceRows} from './floor.mjs'
import {Columns3,List,ChevronDown,X} from 'lucide-react'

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

export function Team({data,go,t,online,composer,children}){
  const {team,history}=data
  const running=history.filter(h=>['running','stopping','pausing'].includes(h.status))
  const {stations,current,completed,stopped}=workspaceRows(team,history)
  const open=id=>{go('Workspace',t?.id===id?'':id)}
  const [view,setView]=usePreference('view','board')
  const board=view==='board'
  const selected=board&&[...current,...completed].find(h=>h.id===t?.id)
  const detail=React.useRef(null)
  useEffect(()=>{
    if(selected)detail.current?.scrollIntoView({block:'nearest'})
  },[selected?.id])
  const review=h=><div className="inlineReview">
          <small>{stamp(h)} · {t.steps.length} of {t.maxCalls} calls · {format(h.tokens)}{h.maxTokens?' of '+format(h.maxTokens)+' tokens':' tokens · No task limit'}</small>
          {children}
        </div>
  function renderBoard(desk){
    return <>
      <div className="taskBoard" aria-label="Task board">
        {taskColumns({current,completed}).map(({title,tasks})=>
          <section key={title} className="lane" data-stage={title} aria-label={title}>
            <h3>{title}<span>{tasks.length}</span></h3>
            <div className="laneCards">
              {tasks.map(h=><button key={h.id} className={'jobCard'+(desk?.items.some(item=>item.id===h.id)?' highlighted':'')}
                title={h.goal} aria-expanded={selected?.id===h.id} onClick={()=>open(h.id)}>
                <strong>{taskTitle(h)}</strong>
                <span>{[h.owners.filter(name=>name!=='You').join(' + '),h.label].filter(Boolean).join(' · ')}</span>
                <small>{h.status==='queued'&&h.reason||stamp(h)}</small>
              </button>)}
            </div>
          </section>)}
      </div>
      {selected&&<div className="boardDetail" ref={detail}>
        <div className="row"><strong>{taskTitle(selected)}</strong>
          <button aria-label="Close task details" onClick={()=>open(selected.id)}><X/></button></div>
        {review(selected)}
      </div>}
    </>
  }
  function rows(tasks,desk){
    return tasks.map(h=>{
      const expanded=t?.id===h.id
      const match=desk?.items.some(item=>item.id===h.id)
      return <div key={h.id} className={'assignmentRow'+(match?' highlighted':'')}>
        <button className="assignmentLine" aria-expanded={expanded} onClick={()=>open(h.id)}>
          <span className="owner">{h.owners.join(' + ')||stamp(h)}</span>
          <span className="subject" title={h.goal}>{taskTitle(h)}{h.owners.includes('You')&&<small>{stamp(h)}</small>}
            {h.reason&&h.status==='queued'&&<small>{h.reason}</small>}
          </span>
          <span className="taskState">{h.label}</span>
          <ChevronDown/>
        </button>
        {expanded&&review(h)}
      </div>
    })
  }
  const list=(title,tasks)=>tasks.length>0&&<section className="worklist">
    <h3>{title} <small>{tasks.length}</small></h3>
    {rows(tasks)}
  </section>
  return <div className={board?'office boardView':'office'}>
    <Floor online={online} stations={stations} open={open}>
      {desk=><>
    <div className="wrap officeTools">
      <small role="status">{running.length} active · {team.queue.length} queued · {current.length} open</small>
      <div className="viewSwitch" role="group" aria-label="Task layout">
        <button aria-pressed={board} onClick={()=>setView('board')}><Columns3/>Board</button>
        <button aria-pressed={!board} onClick={()=>setView('list')}><List/>List</button>
      </div>
    </div>
      {board?renderBoard(desk):current.length?<div className="assignments" aria-label="All open tasks">{rows(current,desk)}</div>:<p className="emptyBoard">No open tasks. Give the team an assignment below.</p>}
      </>}
    </Floor>
    {!board&&list('Completed',completed)}
    {list('Stopped',stopped)}
    {composer}
  </div>
}

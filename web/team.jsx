import React,{useState,useEffect} from 'react'
import {createPortal} from 'react-dom'
import {Floor} from './floor.jsx'
import {usePreference} from './preference.jsx'
import {taskColumns,workspaceRows} from './floor.mjs'
import {Columns3,List,ChevronDown,ChevronRight,X} from 'lucide-react'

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

function TaskDrawer({row,t,close,children}){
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
        <strong>{row.label}</strong>
        <button className="right" aria-label="Close task details" title="Close (Esc)" onClick={close}><X/></button>
      </div>
      <div className="drawerBody" tabIndex={0} role="region" aria-label="Task details">
        <h2 id="taskTitle">{taskTitle({...row,goal:t.options.goal})}</h2>
        <small>{stamp(row)} · {t.steps.length} of {t.maxCalls} calls · {format(row.tokens)}{row.maxTokens?' of '+format(row.maxTokens)+' tokens':' tokens · No task limit'}</small>
        {children}
      </div>
    </dialog>,document.body)
}

export function Team({data,go,t,online,composer,children}){
  const {team,history}=data
  const running=history.filter(h=>['running','stopping','pausing'].includes(h.status))
  const {stations,current,completed,stopped}=workspaceRows(team,history)
  const open=id=>go('Workspace',id)
  const [view,setView]=usePreference('view','board')
  const board=view==='board'
  const selected=t&&[...current,...completed,...stopped].find(h=>h.id===t.id)
  function renderBoard(desk){
    return <>
      <div className="taskBoard" aria-label="Task board">
        {taskColumns({current,completed}).map(({title,tasks})=>
          <section key={title} className="lane" data-stage={title} aria-label={title}>
            <h3>{title}<span>{tasks.length}</span></h3>
            <div className="laneCards">
              {tasks.map(h=><button key={h.id} className={'jobCard'+(desk?.items.some(item=>item.id===h.id)?' highlighted':'')}
                title={h.goal} aria-haspopup="dialog" aria-expanded={selected?.id===h.id} onClick={()=>open(h.id)}>
                <strong>{taskTitle(h)}</strong>
                <span>{[h.owners.filter(name=>name!=='You').join(' + '),h.label].filter(Boolean).join(' · ')}</span>
                <small>{h.status==='queued'&&h.reason||stamp(h)}</small>
              </button>)}
            </div>
          </section>)}
      </div>
    </>
  }
  function rows(tasks,desk){
    return tasks.map(h=>{
      const expanded=t?.id===h.id
      const match=desk?.items.some(item=>item.id===h.id)
      return <div key={h.id} className={'assignmentRow'+(match?' highlighted':'')}>
        <button className="assignmentLine" aria-haspopup="dialog" aria-expanded={expanded} onClick={()=>open(h.id)}>
          <span className="owner">{h.owners.join(' + ')||stamp(h)}</span>
          <span className="subject" title={h.goal}>{taskTitle(h)}{h.owners.includes('You')&&<small>{stamp(h)}</small>}
            {h.reason&&h.status==='queued'&&<small>{h.reason}</small>}
          </span>
          <span className="taskState">{h.label}</span>
          <ChevronRight/>
        </button>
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
    {selected&&<TaskDrawer key={t.id} row={selected} t={t} close={()=>go('Workspace')}>{children}</TaskDrawer>}
  </div>
}

import React,{useState,useEffect} from 'react'
import {Desk} from './desks.jsx'
import {Plus,Settings2,ChevronDown} from 'lucide-react'

const kind={Manager:'plan',Developer:'execute',Reviewer:'review'}
const format=n=>n.toLocaleString()
const taskTitle=h=>h.goal.match(/^.{1,105}?[.!?](?=\s|$)/)?.[0]||(h.goal.length>100?h.goal.slice(0,97).trimEnd()+'…':h.goal)
const stamp=h=>new Date(h.updated).toLocaleString(undefined,{month:'short',day:'numeric',hour:'numeric',minute:'2-digit'})
const labels={'review changes':'Awaiting approval','needs-review':'Changes requested','needs-inspection':'Inspect changes',waiting:'Waiting for you',paused:'Paused',blocked:'Blocked'}
export function Team({data,save,busy,go,fresh}){
  const {team,history}=data
  const [budget,setBudget]=useState(team.dailyTokens||'')
  const [capacity,setCapacity]=useState({})
  const [settings,configure]=useState(false)
  const [more,show]=useState(false)
  useEffect(()=>setBudget(team.dailyTokens||''),[team.dailyTokens])
  const byId=new Map(history.map(h=>[h.id,h]))
  const running=history.filter(h=>['running','stopping','pausing'].includes(h.status))
  const attention=history.filter(h=>labels[h.status])
  const pending=team.queue.map(id=>byId.get(id)).filter(Boolean)
  const open=id=>go('Conversation',id)
  const desks=team.roles.filter(r=>more||Object.hasOwn(kind,r.name)||r.tasks.length||pending.some(h=>h.assigned.includes(r.name)))
  const list=(title,rows)=>rows.length>0&&<section className="worklist">
    <h3>{title} <small>{rows.length}</small></h3>
    {rows.map(h=><button className="history" key={h.id} onClick={()=>open(h.id)}>
      <span title={h.goal}>{taskTitle(h)}</span>
      <small>{h.status==='queued'?(h.priority==='normal'?'':h.priority+' priority · ')+h.reason:labels[h.status]||h.assigned?.join(' + ')||h.status} · {format(h.tokens)}{h.maxTokens?' of '+format(h.maxTokens):''} tokens · {stamp(h)}</small>
    </button>)}
  </section>
  return <div className="office">
    <section className="teamFrame">
    <h1 className="frameTitle">Project team</h1>
    <div className="wrap officeTools">
      <button onClick={()=>show(!more)} aria-expanded={more}>{more?'Core roles':'All roles ('+team.roles.length+')'}<ChevronDown/></button>
      <button aria-expanded={settings} onClick={()=>configure(!settings)}><Settings2/>Team settings</button><button className="primary right" onClick={fresh}><Plus/>New task</button></div>
    {settings&&<div className="officeLimits">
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
    </div>}
    <div className="stations">
      <h2 className="frameTitle">Workstations</h2>
      <div className="officeDesks">
      {desks.map(r=><div key={r.name} className={r.tasks.length?'occupied':''}>
        <Desk kind={kind[r.name]} active={r.tasks.length>0}/>
        <strong>{r.name}</strong>
        <small>{r.tasks.length===0?'Available':r.tasks.length+' active'} · {r.capacity} {r.capacity===1?'slot':'slots'}</small>
        {r.tasks.map(id=><button className="link" key={id} onClick={()=>open(id)} title={byId.get(id)?.goal}>{byId.get(id)?.goal}</button>)}
      </div>)}
      </div>
    </div>
    <div className="wrap teamMeta">
      <span>Today · {format(team.spent)}{team.dailyTokens?' of '+format(team.dailyTokens)+' tokens':' tokens · No daily limit'}</span>
      <span role="status">{running.length} active · {pending.length} queued</span>
    </div>
    </section>
    {list('In progress',running)}
    {list('Queue',pending)}
    {list('Needs you',attention)}
    {!running.length&&!pending.length&&!attention.length&&<p>Your team is available. Start a task to assign work.</p>}
    {list('Recently completed',history.filter(h=>['applied','accepted','answered','planned'].includes(h.status)).slice(0,3))}
  </div>
}

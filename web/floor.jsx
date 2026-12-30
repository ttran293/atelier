import React,{useState} from 'react'
import {Desk} from './desks.jsx'
import {X} from 'lucide-react'
import {floor} from './floor.mjs'

export function CheckReports({t,stamp}){
  const station=floor(t).stations.find(s=>s.kind==='checks')
  const items=station?.items.filter(item=>item.rows?.length)
  if(!items?.length)return null
  return <details className="activityLog"><summary>Checks · {items.at(-1).label}</summary>
    <div className="inspection">{items.map((item,i)=><div key={i}>
      {items.length>1&&<small>Attempt {i+1}</small>}
      {item.rows.map((c,j)=><div key={j}><b>{c.passed?'Passed':'Failed'} · {c.name}</b><small>{stamp(c.time)} · exit {c.exit??'unknown'}</small><pre>{c.output||'No command output.'}</pre></div>)}
    </div>)}</div>
  </details>
}

export function Floor({online,stations,children,open}){
  const [inspect,select]=useState(null)
  const selected=stations.find(s=>s.id===inspect)
  return <section className="floor" aria-label="Team workload" onKeyDown={e=>{if(e.key==='Escape')select(null)}}>
    <div className="teamOutline">
    {!online&&<p role="status">Reconnecting. Showing the last update.</p>}
    <ol className={'route'+(stations.length>6?' long':'')} aria-live="polite">
      {stations.map(s=><li key={s.id} className={s.state}>
        <button aria-expanded={inspect===s.id} onClick={()=>select(inspect===s.id?null:s.id)}>
          <span className="deskArt">
            <Desk kind={s.kind} active={s.state==='current'}/>
            {s!==stations.at(-1)&&<svg className="handoff" aria-hidden="true" viewBox="0 0 32 14" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round">
              <path d="M1 7H30 M24 1L30 7L24 13"/>
            </svg>}
          </span>
          <strong>{s.name}</strong>
          <small>{s.label}</small>
        </button>
        {s.kind!=='out'&&s.items.map(h=><button className="deskJob" key={h.id} title={h.goal} onClick={()=>open(h.id)}>
          <span>{h.status==='queued'?'Queued · ':''}{h.goal}</span>
        </button>)}
      </li>)}
    </ol>
    {selected&&<div className="deskInfo">
      <span><strong>{selected.name}</strong> · {selected.description} · {selected.items.length} assigned</span>
      <button className="link" aria-label="Clear desk highlight" onClick={()=>select(null)}><X/></button>
    </div>}
    </div>
    {children(selected)}
  </section>
}

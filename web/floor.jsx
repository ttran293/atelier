import React,{useState} from 'react'
import {Desk} from './desks.jsx'
import {X} from 'lucide-react'
import {floor,activity} from './floor.mjs'

export function CheckReports({t,stamp}){
  const station=floor(t).stations.find(s=>s.kind==='checks')
  const items=station?.items.filter(item=>item.rows?.length)
  if(!items?.length)return null
  return <details className="activityLog"><summary>Checks · {items.at(-1).label}</summary>
    {t.proof&&<small>Patch fingerprint · {t.proof.slice(0,12)} · Base {t.base.slice(0,8)}</small>}<div className="inspection">{items.map((item,i)=><div key={i}>
      {items.length>1&&<small>Attempt {i+1}</small>}
      {item.rows.map((c,j)=><div key={j}><b>{c.passed?'Passed':'Failed'} · {c.name}</b><small>{stamp(c.time)} · exit {c.exit??'unknown'}</small><pre>{c.output||'No command output.'}</pre></div>)}
    </div>)}</div>
  </details>
}

// Animate only observed transfers, never the first render or an idle refresh.
function useEffectForHandoffs(stations,previous){
  React.useEffect(()=>{
    const next=new Map()
    for(const station of stations){
      for(const h of station.items){
        if(h.status==='queued'){
          if(previous.current.has(h.id))next.set(h.id,previous.current.get(h.id))
          continue
        }
        const ids=next.get(h.id)||[]
        ids.push(station.id)
        next.set(h.id,ids)
        const prior=previous.current.get(h.id)
        if(prior&&!prior.includes(station.id)&&!window.matchMedia('(prefers-reduced-motion: reduce)').matches){
          document.getElementById('desk-'+station.id)?.animate?.(
            [{transform:'translateY(0)'},{transform:'translateY(-4px)'},{transform:'translateY(0)'}],{duration:460})
        }
      }
    }
    previous.current=next
  },[stations])
}

export function Floor({askOwner,online,stations,children,open,hover}){
  const [inspect,select]=useState(null)
  const [over,setOver]=useState(null)
  const selected=stations.find(s=>s.id===inspect)
  const outline=React.useRef(null)
  React.useEffect(()=>{
    if(!inspect)return
    const dismiss=e=>{if(!outline.current?.contains(e.target))select(null)}
    document.addEventListener('pointerdown',dismiss)
    document.addEventListener('focusin',dismiss)
    return ()=>{
      document.removeEventListener('pointerdown',dismiss)
      document.removeEventListener('focusin',dismiss)
    }
  },[inspect])
  const previous=React.useRef(new Map())
  useEffectForHandoffs(stations,previous)
  return <section className="floor" aria-label="Team workload" onKeyDown={e=>{if(e.key==='Escape')select(null)}}>
    <div ref={outline} className="teamOutline">
    {!online&&<p role="status">Reconnecting. Showing the last update.</p>}
    <ol className={'route'+(stations.length>6?' extended':'')} aria-live="polite">
      {stations.map((s,i)=><li key={s.id} className={s.state+(s.items.some(i=>i.id===hover)||inspect===s.id?' linked':'')}
        onMouseEnter={()=>setOver(s.id)} onMouseLeave={()=>setOver(null)}
        onFocus={()=>setOver(s.id)} onBlur={()=>setOver(null)}>
        <button aria-expanded={inspect===s.id} onClick={()=>select(inspect===s.id?null:s.id)}>
          <span className="deskArt" id={'desk-'+s.id}>
            <Desk kind={s.kind} active={s.state==='current'}/>
            {s!==stations.at(-1)&&<svg className="handoff" aria-hidden="true" viewBox="0 0 32 14" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round">
              <path d={stations[i+1].parallel?"M10 7H22 M16 1V13":"M1 7H30 M24 1L30 7L24 13"}/>
            </svg>}
          </span>
          <strong>{s.name}</strong>
          <small>{s.label}</small>
        </button>
        {s.kind!=='out'&&s.items.length>0&&<section className="deskTickets">
          {s.items.map(h=><button className="deskJob" key={h.id} title={h.goal} onClick={()=>open(h.id)}>
            <span>{h.status==='queued'?'→ ':''}{h.ticket||h.goal}</span>
          </button>)}
        </section>}
      </li>)}
    </ol>
    {selected&&<div className="deskPopover" role="region" aria-label={selected.name+' assignments'}
      style={{'--desk-x':((stations.indexOf(selected)+.5)/stations.length*100)+'%'}}>
    <div className="deskInfo">
      <span><strong>{selected.name}</strong> · {selected.kind==='product'?'Suggests improvements for your approval':selected.description} · {selected.label}</span>
      <button className="link" aria-label="Clear desk highlight" onClick={()=>select(null)}><X/></button>
    </div>
    {selected.kind==='product'&&<button className="workerLine" onClick={()=>{select(null);askOwner()}}>Ask for an idea →</button>}
    {[...selected.items].sort((a,b)=>Number(a.status==='queued')-Number(b.status==='queued')).map(h=>{
      const slot=h.live?.workers.find(w=>w.name===selected.name)?.slot
      return <button key={h.id} className="workerLine" onClick={()=>open(h.id)}>
        <b>{h.status==='queued'?'Queued':selected.name} {slot}</b><span>{h.ticket} · {h.title||h.goal}</span><small>{activity(h,selected.name)}</small>
      </button>
    })}
    </div>}
    </div>
    {children(stations.find(s=>s.id===over)||selected)}
  </section>
}

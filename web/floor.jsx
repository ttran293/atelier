import React,{useState} from 'react'
import {Desk} from './desks.jsx'
import {Check,X} from 'lucide-react'
import {floor} from './floor.mjs'
import {Message} from './message.jsx'

function Inspection({items,station,t,close,stamp}){
  return <div className="inspection">
    <div className="row"><strong>{station.name}</strong><button className="right" onClick={close} aria-label="Close station"><X/></button></div>
    {station.kind==='in'?<Message>{t.options.goal}</Message>:
      !items.length?<p>Waiting for the task.</p>:items.map((item,i)=>{
        const s=item.step
        let report=s?.output
        if(s?.stage==='review'&&report)try{const r=JSON.parse(report);report=[r.feedback,...(r.evidence||[]).map(e=>'• '+e)].join('\n\n')}catch{}
        return <div key={i}>
          <small>{items.length>1?'Attempt '+(i+1)+' · ':''}{item.label}{s?.tokens!=null?' · '+s.tokens.toLocaleString()+' tokens':''}</small>
          {report&&<Message>{report}</Message>}
          {item.rows?.map((c,j)=><div key={j}><b>{c.passed?'Passed':'Failed'} · {c.name}</b><small>{stamp(c.time)} · exit {c.exit??'unknown'}</small><pre>{c.output||'No command output.'}</pre></div>)}
        </div>
      })}
  </div>
}

export function Floor({t,online,stamp}){
  const {stations,running}=floor(t)
  const [inspect,select]=useState(null)
  const selected=stations.find(s=>s.id===inspect)
  return <section className="floor" aria-label="Task status" onKeyDown={e=>{if(e.key==='Escape')select(null)}}>
    <h2 className="frameTitle">Task flow</h2>
    {running&&!online&&<p role="status">Reconnecting. Showing the last update.</p>}
    <ol className={'route'+(stations.length>6?' long':'')} aria-live="polite">
      {stations.map(s=>{
        const interactive=s.kind!=='out'&&s.items.length>0
        const content=<>
          <span className="deskArt">
            <Desk kind={s.kind} active={s.state==='current'}/>
            {s!==stations.at(-1)&&<svg className="handoff" aria-hidden="true" viewBox="0 0 32 14" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round">
              <path d="M1 7H30 M24 1L30 7L24 13"/>
            </svg>}
          </span>
          <strong>{s.name}</strong>
          <small>{s.state==='done'&&<Check aria-hidden="true"/>}{s.label}</small>
        </>
        return <li key={s.id} className={s.state} aria-current={s.state==='current'?'step':undefined}>
          {interactive?<button aria-expanded={inspect===s.id} onClick={()=>select(inspect===s.id?null:s.id)}>{content}</button>:<div>{content}</div>}
        </li>
      })}
    </ol>
    {selected&&<Inspection items={selected.items} station={selected} t={t} stamp={stamp} close={()=>select(null)}/>}
  </section>
}

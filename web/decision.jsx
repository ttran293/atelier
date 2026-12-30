import React,{useState} from 'react'
import {Check,RotateCcw,Send,ChevronDown} from 'lucide-react'
import {Attach} from './files.jsx'
import {Message} from './message.jsx'

export function Decision({t,act,busy,limits,children}){
  const [note,edit]=useState(''),[action,select]=useState('')
  const [files,change]=useState([]),[reading,pending]=useState(false)
  const [commit,setCommit]=useState(false)
  const [message,setMessage]=useState('')
  const failed=t.checks?.some(c=>!c.passed)||t.write&&!t.diff
  const concerns=t.status==='needs-review'
  const canApprove=!failed
  const canRevise=t.attempt<t.maxRevisions&&!t.alreadyPresent
  const spent=t.steps.reduce((n,s)=>n+(s.tokens??0),0)
  const reached=[t.steps.length>=t.maxCalls&&'call limit',t.maxTokens&&spent>=t.maxTokens&&'token threshold'].filter(Boolean)
  const limited=reached.length>0
  const label=t.alreadyPresent?'Record approval':t.write?'Approve changes':'Approve result'
  const approval=action==='approve',revise=action==='revise'
  let feedback=t.steps.filter(s=>s.stage==='review').at(-1)?.output
  try{feedback=JSON.parse(feedback).feedback}catch{}
  const short=feedback?.length>280
  const submit=()=>act({action,attachments:approval?undefined:files,text:note.trim(),...(approval?{override:concerns,alreadyPresent:t.alreadyPresent,commitMessage:commit?message.trim():undefined}:{})})
  return <div className="decision" id="decision">
    <h2>{failed?'Verification needs attention':t.evidenceNeeded?'Reviewer needs evidence':concerns?'Reviewer requested changes':'Ready for your approval'}</h2>
    {!failed&&feedback&&(short?<details className="reason"><summary>{feedback.slice(0,255).replace(/\s+\S*$/,'')}… <b>Read more</b></summary><Message>{feedback}</Message></details>:<Message>{feedback}</Message>)}
    {children}
    {t.alreadyPresent?<p>These changes are already in the project. Approval only updates this task.</p>:
     !t.diff&&t.write?<p>No file changes were produced.</p>:null}
    {failed&&!canRevise&&!t.canPrepare&&<p>Revision limit reached. Start a follow-up task to continue.</p>}
    {limited&&<p>{t.steps.length>=t.callCap?'No more agent calls are available.':'You’ve reached the '+reached.join(' and ')+'. Adjust limits below to ask the team again.'}</p>}
    {!action?<div className="wrap">
      {t.canPrepare&&<button disabled={busy||limited} className="primary" onClick={()=>act({action:'prepare'})}>Prepare and verify proposal</button>}
      {!failed&&<button disabled={busy||limited} className={concerns&&!limited?'primary':''} onClick={()=>select('rereview')}><Send/>Ask reviewer again</button>}
      {canRevise&&<button className={failed?'primary':''} disabled={busy||limited} onClick={()=>select('revise')}><RotateCcw/>Ask for changes</button>}
      {canApprove&&<button className={concerns&&!limited?'':'primary'} disabled={busy} onClick={()=>select('approve')}><Check/>{label}</button>}
    </div>:<div className="reply">
      <strong>{approval?(concerns?'Approve despite the reviewer’s concerns?':'Confirm approval'):revise?'What should the developer change?':'What should the reviewer check?'}</strong>
      <p>{approval?(!t.write||t.alreadyPresent?'No files will change.':commit?'Creates one local commit on your current branch. Nothing is pushed.':'Applies the reviewed changes without committing them.'):revise?'The developer will revise the work in this task.':'Only the reviewer will run. This uses one '+t.options.mode+' call.'}</p>
      {approval&&t.write&&!t.alreadyPresent&&<>
        <label className="check"><input type="checkbox" checked={commit} onChange={e=>setCommit(e.target.checked)}/>Commit these changes locally</label>
        {commit&&<label className="field">Commit message<input maxLength={200} value={message} onChange={e=>setMessage(e.target.value)} placeholder="Describe the change"/></label>}
      </>}
      {approval?<textarea autoFocus aria-label="Approval note" value={note} onChange={e=>edit(e.target.value)} placeholder="Add a note (optional)"/>:
      <Attach files={files} existing={t.attachments} change={change} pending={pending}><textarea autoFocus aria-label="Feedback" rows="3" placeholder={approval?'Add a note (optional)':revise?'Describe the change…':'Add test results or feedback (optional)'} value={note} onChange={e=>edit(e.target.value)}/></Attach>}
      <div className="wrap"><button className="primary" disabled={busy||reading||(approval&&commit&&!message.trim())||(!approval&&limited)||(revise&&!note.trim())} onClick={submit}>{approval?(commit?'Approve and commit':concerns?'Confirm override':label==='Approve changes'?'Approve and apply':'Confirm approval'):revise?'Send to developer':'Send to reviewer'}</button>
      <button disabled={busy} onClick={()=>select('')}>Cancel</button></div>
    </div>}
    {limits}
  </div>
}

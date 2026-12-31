import './isolated-home.mjs'
import test from 'node:test'
import assert from 'node:assert/strict'
import {DatabaseSync} from 'node:sqlite'
import {execFileSync} from 'node:child_process'
import {mkdtempSync,rmSync,mkdirSync,readFileSync,writeFileSync,existsSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {Manager} from '../dist/manager.js'
import {Store} from '../dist/store.js'
import {validateFiles} from '../dist/attachments.js'
import {serve} from '../dist/server.js'
import {once} from 'node:events'

function repo(t){
  const root=mkdtempSync(join(tmpdir(),'af-project-'))
  const git=(...args)=>execFileSync('git',args,{cwd:root,windowsHide:true})
  git('init','-q')
  writeFileSync(join(root,'file.txt'),'old\n')
  writeFileSync(join(root,'package.json'),JSON.stringify({scripts:{test:'node verify.cjs'}}))
  writeFileSync(join(root,'verify.cjs'),"const fs=require('fs');fs.writeFileSync('generated','test');if(fs.readFileSync('file.txt','utf8').trim()!=='new'){console.error('expected new');process.exitCode=1}")
  git('add','.')
  git('-c','user.name=Test','-c','user.email=test@example.org','commit','-qm','base')
  t.after(()=>rmSync(root,{recursive:true,force:true,maxRetries:3}))
  return root
}
const options={workflow:'code',goal:'Change file',strategy:'team',profile:'balanced',mode:'live',calls:6,automatic:false,agents:[],write:true,scope:['file.txt'],autopilot:true}
const image={name:'example.png',type:'image/png',caption:'target',data:'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jRZkAAAAASUVORK5CYII='}
const verdict=approved=>JSON.stringify({approved,feedback:'Check the result',evidence:['file.txt']})
async function finish(manager,id){
  for(let i=0;i<1200&&manager.active.has(id);i++)await new Promise(r=>setTimeout(r,25))
  assert(!manager.active.has(id))
  return manager.detail(id)
}
test('registration and starting a task do not write project files',async t=>{
  const root=repo(t),other=repo(t),server=serve(root)
  server.listen(0,'127.0.0.1');await once(server,'listening')
  const origin='http://127.0.0.1:'+server.address().port
  try{
    const post=async(path,body)=>await (await fetch(origin+'/api'+path,{method:'POST',headers:{origin,'X-Agentflow':'1','Content-Type':'application/json'},body:JSON.stringify(body)})).json()
    const {project}=await post('',{type:'project',path:other})
    assert.ok(project)
    const {id}=await post('?project='+project,{type:'start',options:{...options,mode:'demo',write:false,attachments:[image]}})
    assert.ok(id)
    await new Promise(r=>setTimeout(r,60))
    for(const dir of [root,other])assert(!existsSync(join(dir,'.agentflow')))
  }finally{server.close();await once(server,'close')}
})
test('legacy records import once and local changes survive restart',t=>{
  const root=repo(t),dir=join(root,'.agentflow','state')
  mkdirSync(dir,{recursive:true})
  const old=new DatabaseSync(join(dir,'agentflow.db'))
  old.exec('CREATE TABLE records(kind TEXT,key TEXT,value TEXT)')
  old.prepare('INSERT INTO records VALUES(?,?,?)').run('task','example','{"status":"old"}')
  old.close()
  const s=new Store(root)
  assert.equal(s.get('task','example').status,'old')
  s.put('task','example',{status:'new'});s.db.close()
  const reopened=new Store(root)
  assert.equal(reopened.get('task','example').status,'new')
  reopened.db.close()
})
test('reject invalid or excessive attachments',()=>{
  assert.throws(()=>validateFiles([{...image,data:'bm90IGFuIGltYWdl'}]))
  assert.throws(()=>validateFiles(Array(7).fill(image)))
})
for(const failure of ['test','review','scope','budget','persistent','rereview']){
  test('automatic handoff, '+failure,async t=>{
    const root=repo(t),store=new Store(root)
    t.after(()=>store.db.close())
    const requests=[]
    let attempts=0
    const m=new Manager(store,()=>{},async req=>{
      const input=JSON.parse(req.input)
      requests.push({stage:req.stage,input,images:req.images})
      req.usage(25)
      if(req.stage==='execute'){
        attempts++
        writeFileSync(join(req.directory,failure==='scope'?'other.txt':'file.txt'),failure==='persistent'||failure==='test'&&attempts===1?'bad\n':'new\n')
      }
      if(req.stage==='review')return verdict(attempts>1||failure==='test'||failure==='rereview'&&requests.length===3)
      return 'done'
    })
    const job=await finish(m,m.start({...options,attachments:[image],checks:['test'],calls:failure==='budget'?3:6}))
    const approve=()=>m.act({id:job.id,action:'approve',revision:job.revision,override:true})
    assert.equal(readFileSync(join(root,'file.txt'),'utf8'),'old\n')
    assert(!existsSync(join(root,'generated')))
    if(failure==='scope'){
      assert.equal(job.status,'blocked');assert.match(job.error,/outside allowed/);assert(!job.diff);return
    }
    if(failure==='rereview'){
      assert.equal(job.status,'review changes',job.error)
      m.act({id:job.id,action:'rereview',revision:job.revision,attachments:[{...image,caption:'new evidence'}]})
      const retry=await finish(m,job.id)
      assert.equal(retry.status,'needs-review')
      assert.equal(attempts,1)
      assert.equal(requests.length,4)
      assert.equal(requests.at(-1).images[1].caption,'new evidence')
      return
    }
    if(failure==='budget'){assert.equal(job.status,'needs-review',job.error);assert.equal(attempts,1);return}
    if(failure==='persistent'){assert.equal(job.status,'needs-review',job.error);assert.throws(approve,/failed checks/);return}
    assert.equal(job.status,'review changes',job.error)
    assert.equal(job.attempt,1)
    assert.equal(job.verification.length,2)
    assert.equal(job.checks[1].passed,true)
    assert.equal(job.files.join(),'file.txt')
    assert(requests.every(r=>r.images[0].data===image.data&&r.input.references[0].caption==='target'))
    if(failure==='test')assert.match(requests[2].input.checks[1].output,/expected new/)
    assert.equal(requests.at(-1).input.checks[1].passed,true)
    assert.doesNotMatch(job.diff,/generated/)
    approve()
    assert.equal(readFileSync(join(root,'file.txt'),'utf8').trim(),'new')
  })
}
test('prepare a saved read-only proposal without re-running the developer or editing the checkout',async t=>{
  const root=repo(t),store=new Store(root)
  t.after(()=>store.db.close())
  const m=new Manager(store,()=>{},async req=>{
    if(req.stage==='execute')return ['Proposal','```diff','-old','+new','```'].join('\n')
    if(req.stage==='review'){
      assert.equal(readFileSync(join(req.directory,'file.txt'),'utf8').trim(),'new')
      return verdict(true)
    }
    return 'plan'
  })
  const job=await finish(m,m.start({...options,calls:3}))
  assert.equal(job.canPrepare,true)
  m.act({action:'prepare',revision:job.revision,id:job.id})
  const result=await finish(m,job.id)
  assert.equal(result.status,'review changes',result.error)
  assert.equal(result.steps.length,3)
  assert.equal(result.checks[0].passed,true)
  assert.equal(readFileSync(join(root,'file.txt'),'utf8'),'old\n')
})
test('reject ambiguous, unscoped and unsafe saved replacements',async t=>{
  const {proposal,prepare}=await import('../dist/proposal.js')
  const root=repo(t),answer=['```diff','-old','+new','```'].join('\n')
  assert(!proposal(['../file.txt'],answer))
  assert(!proposal([],answer))
  assert(!proposal(['file.txt'],answer+answer))
  writeFileSync(join(root,'file.txt'),'old\nold\n')
  assert.throws(()=>prepare(root,proposal(['file.txt'],answer)),/exactly once/)
})
import {applyEdits,scopedContext} from '../dist/edits.js'
test('structured developer edits reach real checks and a fresh reviewer without a manual proposal',async t=>{
  const root=repo(t),store=new Store(root)
  t.after(()=>store.db.close())
  const stages=[]
  const manager=new Manager(store,()=>{},async req=>{
    stages.push(req.stage)
    const ctx=JSON.parse(req.input)
    req.usage(10)
    if(req.stage==='plan')return 'Change the label'
    if(req.stage==='execute'){
      assert.equal(req.proposeEdits,true)
      return JSON.stringify({summary:'Changed label',edits:[{path:'file.txt',before:'old',after:'new'}]})
    }
    assert(!req.proposeEdits)
    assert.match(ctx.currentDiff,/\+new/)
    assert(ctx.checks.every(c=>c.passed))
    assert.equal(readFileSync(join(req.directory,'file.txt'),'utf8').trim(),'new')
    return verdict(true)
  },true)
  const result=await finish(manager,manager.start({...options,checks:['test'],calls:3}))
  assert.equal(result.status,'review changes',result.error)
  assert.deepEqual(stages,['plan','execute','review'])
  assert.equal(result.checks.length,2)
  assert.equal(result.attempt,0)
  assert.equal(readFileSync(join(root,'file.txt'),'utf8'),'old\n')
})
test('validate all replacements before writing and preserve line endings',t=>{
  const root=repo(t),file=join(root,'test.css')
  writeFileSync(file,'one\r\ntwo\r\none\r\n')
  const apply=(edits,scope=[])=>applyEdits(root,scope,JSON.stringify({summary:'test',edits}))
  const first={path:'test.css',before:'one\ntwo',after:'one\nthree'}
  for(const path of ['../outside','.git/config','a/../b','a\\b','C:/bad','a/.env','/outside','dir/con.txt']){
    assert.throws(()=>apply([first,{path,before:'',after:'x'}]),/Unsafe/)
  }
  assert.throws(()=>apply([first],['test']),/outside/)
  assert.throws(()=>apply([{...first,before:'one'}]),/exact match/)
  assert.throws(()=>apply([{...first,before:''}]),/exact match/)
  assert.equal(readFileSync(file,'utf8'),'one\r\ntwo\r\none\r\n')
  apply([first,{path:'src/new.ts',before:'',after:'export {}'}],['src','test.css'])
  assert.equal(readFileSync(file,'utf8'),'one\r\nthree\r\none\r\n')
  assert.equal(readFileSync(join(root,'src/new.ts'),'utf8'),'export {}')
  const data=scopedContext(root,['test.css','.env','../x.ts'],'execute',root,'')
  assert.equal(data.sources.length,1)
  assert.equal(data.sources[0].text,readFileSync(file,'utf8'))
  assert.equal(scopedContext(root,['test.css'],'plan',root,'').sources,undefined)
})
test('evidence-only review pauses instead of revising and the reviewer gets project guidance',async t=>{
  const root=repo(t),store=new Store(root)
  t.after(()=>store.db.close())
  const git=(...args)=>execFileSync('git',args,{cwd:root,windowsHide:true})
  writeFileSync(join(root,'AGENTS.md'),'Read the CSS guide')
  writeFileSync(join(root,'style.css'),'body {}')
  writeFileSync(join(root,'.gitignore'),'node_modules/\n')
  git('add','.')
  git('-c','user.name=Test','-c','user.email=test@example.org','commit','-qm','guide')
  const dir=join(root,'node_modules/next/dist/docs/app/getting-started')
  mkdirSync(dir,{recursive:true})
  writeFileSync(join(dir,'css.md'),'guide contents')
  const manager=new Manager(store,()=>{},async req=>{
    if(req.stage==='plan')return 'plan'
    const ctx=JSON.parse(req.input)
    assert.equal(ctx.projectInstructions[0].text,'Read the CSS guide')
    assert.equal(ctx.installedNextCssGuide,'guide contents')
    if(req.stage==='execute')return JSON.stringify({summary:'updated',edits:[{path:'style.css',before:'body {}',after:'body {color:red}'}]})
    return JSON.stringify({approved:false,missingEvidenceOnly:true,feedback:'Check in browser',evidence:['style.css']})
  },true)
  const result=await finish(manager,manager.start({...options,scope:['style.css']}))
  assert.equal(result.status,'needs-review',result.error)
  assert.equal(result.evidenceNeeded,true)
  assert.equal(result.steps.length,3)
  assert.equal(result.attempt,0)
})

test('overlapping edits wait through review, independent paths can run',async t=>{
  const root=repo(t),store=new Store(root);
  t.after(()=>store.db.close());
  const m=new Manager(store,()=>{},async req=>{
    req.usage(3);
    if(req.write)writeFileSync(join(req.directory,JSON.parse(req.input).allowedPaths[0]),'changed');
    return req.stage==='review'?verdict(true):'done';
  });
  const a=m.start(options);
  const b=m.start({...options,goal:'same path'});
  const c=m.start({...options,scope:['other.txt']});
  assert.match(m.detail(b).reason,/Overlapping/);
  assert.match(m.detail(c).reason,/Manager/);
  await finish(m,a);
  await finish(m,c);
  assert.equal(m.detail(c).status,'review changes');
  assert.equal(m.detail(b).status,'queued');
  m.act({id:a,revision:m.detail(a).revision,action:'stop'});
  assert.equal((await finish(m,b)).status,'review changes');
});

for(const legacy of [false,true])test('Manager to local commit, prior answer = '+legacy,async t=>{
  const root=repo(t),store=new Store(root),seen=[]
  t.after(()=>store.db.close())
  const git=(...args)=>execFileSync('git',args,{cwd:root,windowsHide:true}).toString().trim()
  git('config','user.name','Test')
  git('config','user.email','test@example.org')
  const m=new Manager(store,()=>{},async req=>{
    seen.push(req.name)
    if(req.write){
      assert.equal(JSON.parse(req.input).plan,'Plan for developer')
      assert.equal(req.images.length,1)
      writeFileSync(join(req.directory,'file.txt'),'new\n')
    }
    return req.stage==='review'?verdict(true):'Plan for developer'
  })
  const id=m.start({...options,goal:'@Manager the back button skips a page',strategy:legacy?'ask':'auto',write:!legacy,attachments:[image]})
  if(legacy){
    const answer=await finish(m,id)
    assert.equal(answer.status,'answered')
    assert.ok(answer.canHandoff)
    m.act({id,revision:answer.revision,action:'handoff'})
  }
  const ready=await finish(m,id)
  assert.deepEqual(seen,['Manager','Developer','Reviewer'])
  assert.equal(ready.status,'review changes',ready.error)
  assert.equal(git('status','--porcelain'),'')
  const approve=()=>m.act({action:'approve',id,revision:m.detail(id).revision,commitMessage:'Update navigation'})
  writeFileSync(join(root,'other.txt'),'other')
  git('add','other.txt')
  assert.throws(approve)
  git('restore','--staged','other.txt')
  rmSync(join(root,'other.txt'))
  approve()
  assert.equal(m.detail(id).approval.commit,git('rev-parse','HEAD'))
  const summary=m.summaries().find(h=>h.id===id)
  assert.equal(summary.commit,m.detail(id).approval.commit)
  assert.deepEqual(summary.stats,{files:1,added:1,removed:1,binary:false})
  assert.equal(summary.ticket,ready.ticket)
  assert.ok(summary.events.at(-1).text.startsWith('Committed'))
  assert.equal(git('log','-1','--format=%s'),'Update navigation')
  assert.equal(git('diff','--name-only','HEAD~','HEAD'),'file.txt')
  assert.equal(git('status','--porcelain'),'')
})

test('Product Owner waits for approval, then Manager gets the proposal on the same ticket before final patch approval',async t=>{
  const root=repo(t),store=new Store(root),calls=[]
  t.after(()=>store.db.close())
  const proposal='Title: Improve the example\nReplace old with new in file.txt.'
  const manager=new Manager(store,()=>{},async req=>{
    calls.push(req)
    req.usage(10)
    if(req.name==='Product Owner')return proposal
    if(req.stage==='execute')writeFileSync(join(req.directory,'file.txt'),'new\n')
    return req.stage==='review'?verdict(true):'Ready'
  })
  const id=manager.start({...options,goal:'@ProductOwner suggest one idea',strategy:'auto',write:false,attachments:[image]})
  const idea=await finish(manager,id)
  assert.equal(idea.status,'idea')
  assert.equal(idea.title,'Improve the example')
  assert.equal(idea.queue.length,0)
  assert.equal(calls.length,1)
  assert.equal(calls[0].write,false)
  const command={id,revision:idea.revision,contract:{objective:'Improve the example',criteria:'Replace old with new in file.txt.',checks:['test']}}
  for(const action of ['continue','approve','handoff','retry'])assert.throws(()=>manager.act({...command,action}))
  assert.equal(manager.forecast(id,command.contract).revisionCalls,2)
  manager.act({...command,action:'approveIdea'})
  assert.throws(()=>manager.act({...command,action:'approveIdea'}))
  const result=await finish(manager,id)
  assert.equal(result.ticket,idea.ticket)
  assert.deepEqual(calls.map(c=>c.name),['Product Owner','Manager','Developer','Reviewer'])
  assert.equal(JSON.parse(calls[1].input).approvedContract.objective,'Improve the example')
  assert.deepEqual(result.options.scope,['file.txt'])
  assert.ok(result.proof)
  assert.ok(result.checks.some(c=>c.name==='npm run test'&&c.passed))
  assert.equal(calls[1].images.length,1)
  assert.equal(result.status,'review changes')
  assert.equal(readFileSync(join(root,'file.txt'),'utf8'),'old\n')
})

import './isolated-home.mjs'
import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,rmSync,mkdirSync,writeFileSync,readFileSync} from 'node:fs';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {execFileSync} from 'node:child_process';
import {once} from 'node:events';
import {serve} from '../dist/server.js';
import {Store} from '../dist/store.js';
import {Manager} from '../dist/manager.js';
import {route,defaults} from '../dist/routing.js';
import {workflow,orchestrate,reviewResult} from '../dist/core.js';

const spec={provider:'codex',instructions:'Respect project rules',effort:'low'};
const code=workflow.parse({access:'workspace-write',plan:spec,execute:spec,review:spec});
const flows={code,check:{...code,access:'read-only'},brief:{...code,access:'text'}};
const opts={goal:'Implement a feature',strategy:'team',profile:'balanced',workflow:'check',mode:'live',calls:8,write:false,automatic:true,agents:[]};
const ok=JSON.stringify({approved:true,feedback:'checked',evidence:['fixture.txt:1']});
const provider=async req=>{
  req.usage(20,{input:15,cached:10,output:5});
  return req.stage==='review'?ok:req.stage==='plan'?'proposed':'complete';
};
const handles=new Map();
function project(t){
  const root=mkdtempSync(join(tmpdir(),'agentflow-test-'));
  mkdirSync(join(root,'.agentflow'));
  writeFileSync(join(root,'.agentflow','workflows.json'),JSON.stringify(flows));
  handles.set(root,[]);
  t.after(()=>{
    for(const db of handles.get(root))if(db.isOpen)db.close();
    handles.delete(root);
    rmSync(root,{recursive:true,force:true,maxRetries:3});
  });
  return root;
}
function open(t,root,invoke=provider){
  const s=new Store(root);
  handles.get(root).push(s.db);
  return new Manager(s,()=>{},invoke);
}
async function settled(m,id){
  for(let i=0;m.active.has(id)&&i<100;i++)await new Promise(resolve=>setTimeout(resolve,10));
  assert.equal(m.active.has(id),false);
  return m.detail(id);
}
const act=(m,t,action,args={})=>m.act({id:t.id,revision:t.revision,action,...args});
test('CLI reserves review calls before editing and retains quick question rules',async()=>{
  const requests=[];
  const invoke=async req=>{requests.push(req);return provider(req)};
  await assert.rejects(orchestrate({...code,maxCalls:2},'goal',invoke,{allowWrite:true}),/budget/);
  assert.equal(requests.some(r=>r.write),false);
  await orchestrate(code,'goal',invoke,{quick:true});
  assert.match(requests.at(-1).instructions,/project rules/);
  assert.equal(requests.at(-1).write,false);
  assert.throws(()=>reviewResult('{"approved":true,"feedback":"trust me"}'),/evidence/);
});
test('routing chooses single, read-only investigation, full or custom teams',()=>{
  const pick=o=>route(code,{...opts,strategy:'auto',...o},defaults);
  assert.equal(pick({goal:'Where is the button?'}).calls,1);
  assert.equal(pick({goal:'Audit the API'}).write,false);
  assert.equal(pick({goal:'Audit the API'}).kind,'audit');
  assert.deepEqual(pick({profile:'thorough',goal:'Build a UI with backend'}).queue[1].map(a=>a.name),['Architect','Frontend','Backend']);
  assert.equal(pick({automatic:false,agents:['Backend']}).calls,4);
});
test('SQLite restores messages, edited plans, usage and approval checkpoints',async t=>{
  const dir=project(t),seen=[];
  const invoke=async req=>{seen.push(req);return provider(req)};
  let m=open(t,dir,invoke);
  assert.throws(()=>m.start({...opts,calls:2}),/Insufficient/);
  let job=await settled(m,m.start(opts));
  act(m,job,'message',{to:'Developer',text:'Keep the API'});
  assert.throws(()=>act(m,job,'continue'),/changed/);
  m.store.db.close();
  m=open(t,dir,invoke);
  job=m.detail(job.id);
  act(m,job,'continue',{text:'edited plan'});
  job=await settled(m,job.id);
  const input=JSON.parse(seen.at(-1).input);
  assert.equal(input.plan,'edited plan');
  assert.equal(input.messages[0].text,'Keep the API');
  act(m,job,'continue');
  job=await settled(m,job.id);
  assert.equal(job.status,'accepted');
  assert.equal(JSON.parse(seen.at(-1).input).messages.length,0);
  assert.equal(m.summaries()[0].tokens,60);
  assert.equal(m.summaries()[0].cached,30);
});
test('memory is scoped, stale sources excluded and text runs do not use project notes',async t=>{
  const root=project(t),m=open(t,root);
  const file=join(root,'fixture.txt');
  writeFileSync(file,'one');
  m.store.remember('API convention','fixture.txt',false);
  assert.equal(m.store.recall('API feature').length,1);
  assert.equal(m.store.recall('unrelated').length,0);
  assert.equal(open(t,project(t)).store.notes().length,0);
  const job=await settled(m,m.start({...opts,workflow:'brief',goal:'API',strategy:'ask'}));
  assert.deepEqual(job.memory,[]);
  writeFileSync(file,'two');
  assert.equal(m.store.notes()[0].stale,true);
  assert.deepEqual(m.store.recall('API'),[]);
});
test('readers run concurrently, pause and stop are independent, threshold blocks the next stage',async t=>{
  const releases=[];
  const m=open(t,project(t),async req=>{
    if(req.stage==='plan')await new Promise(resolve=>releases.push(resolve));
    return provider(req);
  });
  const a=m.start({...opts,tokens:15}),b=m.start(opts);
  act(m,m.detail(a),'pause');act(m,m.detail(b),'stop');
  releases.forEach(f=>f());
  const x=await settled(m,a);
  assert.equal(x.status,'paused');
  assert.equal((await settled(m,b)).status,'stopped');
  assert.throws(()=>act(m,x,'continue'),/threshold/);
  act(m,x,'limit',{tokens:100});
  act(m,m.detail(a),'continue');
  assert.equal((await settled(m,a)).status,'waiting');
});
test('approval without evidence fails closed, retry and human revisions work',async t=>{
  let attempt=0;
  const m=open(t,project(t),async req=>req.stage==='review'&&!attempt++?'{"approved":true,"feedback":"ok"}':provider(req));
  let job=await settled(m,m.start(opts));
  act(m,job,'continue');job=await settled(m,job.id);
  act(m,job,'continue');job=await settled(m,job.id);
  assert.equal(job.status,'blocked');
  assert.match(job.error,/evidence/);
  act(m,job,'revise',{text:'add tests'});job=await settled(m,job.id);
  assert.equal(job.attempt,1);
  act(m,job,'continue');
  assert.equal((await settled(m,job.id)).status,'accepted');
});
test('isolated patch survives a restart, rejects conflicts and applies only the reviewed change',async t=>{
  const root=project(t),file=join(root,'fixture.txt');
  const git=(...args)=>execFileSync('git',args,{cwd:root,windowsHide:true});
  git('init','-q');writeFileSync(file,'old\n');git('add','fixture.txt');
  git('-c','user.name=Test','-c','user.email=test@example.org','commit','-qm','base');
  const invoke=async req=>{
    if(req.write)writeFileSync(join(req.directory,'fixture.txt'),'new\n');
    if(req.stage==='review')assert.equal(readFileSync(join(req.directory,'fixture.txt'),'utf8').trim(),'new');
    return provider(req);
  };
  let m=open(t,root,invoke);
  assert.throws(()=>m.start({...opts,workflow:'code'}),/Confirm/);
  let job=await settled(m,m.start({...opts,workflow:'code',write:true}));
  act(m,job,'continue');job=await settled(m,job.id);
  assert.match(job.diff,/\+new/);
  assert.equal(readFileSync(file,'utf8'),'old\n');
  m.store.db.close();m=open(t,root,invoke);
  act(m,m.detail(job.id),'continue');
  job=await settled(m,job.id);
  assert.equal(job.status,'review changes',job.error);
  writeFileSync(file,'unrelated\n');
  assert.throws(()=>act(m,job,'apply'),/clean/);
  writeFileSync(file,'old\n');
  act(m,m.detail(job.id),'apply');
  assert.equal(readFileSync(file,'utf8').trim(),'new');
  assert.equal(m.detail(job.id).status,'applied');
});
test('dashboard serves React, blocks cross-origin actions and keeps registered projects separate',async t=>{
  const root=project(t),other=project(t);
  const server=serve(root,provider);
  server.listen(0,'127.0.0.1');await once(server,'listening');
  try{
    const origin='http://127.0.0.1:'+server.address().port;
    const post=(body,from=origin)=>fetch(origin+'/api',{method:'POST',headers:{origin:from,'X-Agentflow':'1','Content-Type':'application/json'},body:JSON.stringify(body)});
    assert.equal((await fetch(origin+'/main.js')).status,200);
    assert.equal((await post({type:'start',options:opts},'https://other.invalid')).status,403);
    const id=(await (await post({type:'project',path:other})).json()).project;
    const task=await (await post({type:'start',options:{...opts,mode:'demo'}})).json();
    assert.ok(task.id);
    const get=async path=>(await fetch(origin+'/api'+path,{headers:{'X-Agentflow':'1'}})).json();
    assert.equal((await get('?project='+id)).history.length,0);
    assert.equal((await get('?task='+task.id)).task.status,'waiting');
    writeFileSync(join(root,'.agentflow','workflows.json'),JSON.stringify({...flows,extra:code}));
    assert.ok((await get('')).flows.extra);
  }finally{server.close();await once(server,'close');}
});

test('a directed question takes one call, a mid-task consult preserves the remaining stages',async t=>{
  const m=open(t,project(t));
  const single=await settled(m,m.start({...opts,strategy:'auto',goal:'@Backend inspect the data model'}));
  assert.equal(single.steps[0].name,'Backend');
  assert.equal(single.status,'answered');
  let task=await settled(m,m.start(opts));
  act(m,task,'consult',{to:'QA',text:'look for edge cases'});
  task=await settled(m,task.id);
  assert.equal(task.steps.at(-1).name,'QA');
  assert.equal(task.queue[0][0].name,'Developer');
  assert.equal(task.messages[0].to,'QA');
});
test('plan continuation skips planning and retains its source conversation',async t=>{
  const m=open(t,project(t));
  const source=await settled(m,m.start({...opts,strategy:'plan'}));
  assert.equal(source.status,'planned');
  const child=await settled(m,m.start({...opts,parent:source.id,plan:'edited'}));
  assert.equal(child.steps[0].name,'Developer');
  assert.equal(child.plan,'edited');
  assert.match(child.context,/proposed/);
  assert.throws(()=>m.start({...opts,parent:source.id,mode:'demo'}),/same/);
});
test('browser event stream supports same-origin connections without Origin header',async t=>{
  const server=serve(project(t),provider);
  server.listen(0,'127.0.0.1');await once(server,'listening');
  const origin='http://127.0.0.1:'+server.address().port;
  const controller=new AbortController();
  try{
    const response=await fetch(origin+'/events',{signal:controller.signal});
    assert.equal(response.status,200);
    const reader=response.body.getReader();
    assert.match(Buffer.from((await reader.read()).value).toString(),/ready/);
    await fetch(origin+'/api',{method:'POST',headers:{origin,'Content-Type':'application/json','X-Agentflow':'1'},body:JSON.stringify({type:'start',options:{...opts,mode:'demo'}})});
    assert.match(Buffer.from((await reader.read()).value).toString(),/refresh/);
  }finally{controller.abort();server.close();server.closeAllConnections();await once(server,'close');}
});

const rejected=JSON.stringify({approved:false,feedback:'Check keyboard navigation',evidence:['Missing verification']});
test('same-task review uses only a reviewer, retains evidence across restarts and respects call limits',async t=>{
  const root=project(t);
  const seen=[];
  const invoke=async req=>{
    seen.push(req);
    if(req.stage==='review'&&seen.length===3)return rejected;
    return provider(req);
  };
  let m=open(t,root,invoke);
  let job=await settled(m,m.start({...opts,calls:3}));
  for(let i=0;i<2;i++){act(m,job,'continue');job=await settled(m,job.id)}
  assert.equal(job.status,'needs-review');
  assert.throws(()=>act(m,job,'rereview'),/Insufficient calls/);
  act(m,job,'limit',{calls:4});
  assert.throws(()=>act(m,job,'approve',{override:true}),/changed/);
  m.store.db.close();
  m=open(t,root,invoke);
  act(m,m.detail(job.id),'rereview',{text:'Arrow keys verified.'});
  const result=await settled(m,job.id);
  assert.equal(result.status,'accepted');
  assert.equal(result.attempt,0);
  assert.deepEqual(seen.map(r=>r.stage),['plan','execute','review','review']);
  const request=JSON.parse(seen.at(-1).input);
  assert.equal(request.messages.at(-1).text,'Arrow keys verified.');
  assert.equal(request.feedback,'Check keyboard navigation');
  assert.equal(result.steps[2].output,rejected);
  assert.equal(m.summaries().length,1);
});

for(const state of ['absent','uncommitted','committed']){
  const present=state!=='absent';
  test('human approval protects the exact patch, '+state,async t=>{
    const root=project(t),file=join(root,'fixture.txt');
    const git=(...args)=>execFileSync('git',args,{cwd:root,windowsHide:true});
    git('init','-q');writeFileSync(file,'old\n');git('add','fixture.txt');
    git('-c','user.name=Test','-c','user.email=test@example.org','commit','-qm','base');
    writeFileSync(join(root,'.agentflow','workflows.json'),JSON.stringify({code:{...code,maxRevisions:0}}));
    const m=open(t,root,async req=>{
      if(req.write)writeFileSync(join(req.directory,'fixture.txt'),'new\n');
      if(req.stage==='review'){
        assert.equal(readFileSync(join(req.directory,'fixture.txt'),'utf8').trim(),'new');
        return rejected;
      }
      return provider(req);
    });
    let job=await settled(m,m.start({...opts,workflow:'code',write:true}));
    for(let i=0;i<2;i++){act(m,job,'continue');job=await settled(m,job.id)}
    if(present)writeFileSync(file,'new\n');
    if(state==='committed')git('-c','user.name=Test','-c','user.email=test@example.org','commit','-qam','apply patch');
    act(m,job,'rereview',{text:'Please review again.'});
    job=await settled(m,job.id);
    assert.equal(job.status,'needs-review',job.error);
    assert.equal(job.alreadyPresent,present);
    assert.equal(job.steps.filter(s=>s.stage==='execute').length,1);
    assert.throws(()=>act(m,job,'approve'),/Confirm/);
    assert.throws(()=>act(m,job,'approve',{override:true,alreadyPresent:!present}),/Checkout changed/);
    act(m,job,'approve',{override:true,alreadyPresent:present,text:'I verified it.'});
    const saved=m.detail(job.id);
    assert.equal(saved.status,'applied');
    assert.equal(saved.approval.note,'I verified it.');
    assert.equal(saved.approval.alreadyPresent,present);
    assert.equal(saved.steps.at(-1).output,rejected);
    assert.equal(readFileSync(file,'utf8').trim(),'new');
    assert.throws(()=>act(m,saved,'approve',{override:true}),/unavailable/);
  });
}

test('shared role limits, priority and independent assignments',async t=>{
  const releases=[],order=[];
  const m=open(t,project(t),async req=>{
    order.push(JSON.parse(req.input).goal);
    if(order.length===1)await new Promise(resolve=>releases.push(resolve));
    return provider(req);
  });
  const ask=goal=>m.start({...opts,goal,strategy:'ask'});
  const a=ask('first'),b=ask('second'),c=ask('third');
  assert.deepEqual(m.team().queue,[b,c]);
  act(m,m.detail(c),'priority',{priority:'high'});
  assert.deepEqual(m.team().queue,[c,b]);
  const d=ask('@QA check issue');
  assert.equal((await settled(m,d)).status,'answered');
  releases[0]();
  await settled(m,a);
  assert.deepEqual(order,['first','@QA check issue','third','second']);
  assert.equal(m.detail(b).status,'answered');
});
test('dependencies wait for success and daily thresholds survive restart',async t=>{
  const root=project(t),m=open(t,root);
  m.configure({capacity:{Manager:2},dailyTokens:60});
  const first=m.start(opts);
  await settled(m,first);
  const next=m.start({...opts,strategy:'ask',dependsOn:first});
  assert.equal(m.detail(next).status,'queued');
  for(let i=0;i<2;i++){
    act(m,m.detail(first),'continue');
    await settled(m,first);
  }
  assert.equal(m.detail(first).status,'accepted');
  assert.equal(m.detail(next).status,'blocked');
  assert.match(m.detail(next).error,/daily token/);
  const again=open(t,root);
  assert.equal(again.team().spent,60);
  assert.equal(again.team().roles.find(role=>role.name==='Manager').capacity,2);
  again.configure({capacity:{Manager:2},dailyTokens:100});
  act(again,again.detail(next),'continue');
  assert.equal((await settled(again,next)).status,'answered');
});
test('queued work can be paused and cancelled independently',async t=>{
  const m=open(t,project(t));
  const first=m.start(opts);
  await settled(m,first);
  const next=m.start({...opts,dependsOn:first});
  act(m,m.detail(next),'pause');
  assert.equal(m.detail(next).status,'paused');
  act(m,m.detail(next),'continue');
  assert.equal(m.detail(next).status,'queued');
  act(m,m.detail(next),'stop');
  assert.deepEqual(m.team().queue,[]);
});

test('workspace mentions and model selection preserve review boundaries',()=>{
  const pick=goal=>route(code,{...opts,strategy:'auto',goal,model:'test-model'},defaults)
  const review=pick('@Reviewer inspect this')
  assert.equal(review.queue[0][0].name,'Reviewer')
  assert.equal(review.write,false)
  assert.equal(review.calls,1)
  const edit=pick('@Developer update the form')
  assert.equal(edit.write,true)
  assert.equal(edit.queue.at(-1)[0].stage,'review')
  assert.ok(edit.queue.flat().every(m=>m.model==='test-model'))
  assert.equal(code.review.model,undefined)
})

test('board tickets persist across restart and backfill existing work once',async t=>{
  const dir=project(t)
  let m=open(t,dir,async req=>'Title: Improve navigation\nInspect back button')
  const first=await settled(m,m.start({...opts,strategy:'plan'}))
  const second=await settled(m,m.start({...opts,strategy:'ask'}))
  assert.equal(first.title,'Improve navigation')
  assert.notEqual(first.ticket,second.ticket)
  for(const kind of ['task','summary']){
    const row=m.store.get(kind,first.id)
    delete row.ticket
    m.store.put(kind,first.id,row)
  }
  m.store.db.close()
  m=open(t,dir)
  const ticket=m.detail(first.id).ticket
  assert.ok(ticket)
  assert.equal(m.detail(second.id).ticket,second.ticket)
  assert.equal(m.summaries().find(h=>h.id===first.id).ticket,ticket)
  m.store.db.close()
  m=open(t,dir)
  assert.equal(m.detail(first.id).ticket,ticket)
  assert.notEqual((await settled(m,m.start({...opts,strategy:'ask'}))).ticket,ticket)
})

test('removing a task persists, preserves usage and requires restore before resuming',async t=>{
  const root=project(t)
  let m=open(t,root)
  const id=m.start(opts)
  assert.throws(()=>act(m,m.detail(id),'archive'),/pause or stop/)
  const job=await settled(m,id)
  act(m,job,'archive')
  assert.throws(()=>act(m,job,'restore'),/changed/)
  m.store.db.close()
  m=open(t,root)
  const archived=m.detail(id)
  assert.equal(archived.archived,true)
  assert.equal(m.summaries()[0].archived,true)
  assert.equal(m.summaries()[0].tokens,20)
  assert.equal(archived.updated,job.updated)
  assert.throws(()=>act(m,archived,'continue'),/Restore/)
  act(m,archived,'restore')
  const restored=m.detail(id)
  assert.equal(restored.archived,false)
  assert.equal(restored.ticket,job.ticket)
  assert.deepEqual(restored.steps,job.steps)
  assert.equal(restored.status,job.status)
})

test('project team placements drive preview, execution and revisions without changing saved queues',async t=>{
  const m=open(t,project(t))
  const agents=defaults.map((a,i)=>({...a,placement:['review','off','develop','off'][i]}))
  m.store.put('settings','agents',agents)
  const options={...opts,goal:'Fix a UI bug',autopilot:true}
  const r=m.preview(options)
  const names=batches=>batches.flat().map(a=>a.name)
  assert.deepEqual(names(r.queue),['Manager','Backend','Developer','Architect','Reviewer'])
  assert.deepEqual(names(r.work),names(r.queue).slice(1))
  assert.equal(r.calls,5)
  assert.equal(m.preview({...options,strategy:'ask'}).calls,1)
  assert.equal(m.preview({...options,automatic:false,agents:[]}).calls,3)
  const id=m.start(options)
  m.store.put('settings','agents',agents.map(a=>({...a,placement:'off'})))
  assert.equal(m.preview(options).calls,3)
  assert.deepEqual((await settled(m,id)).steps.map(s=>s.name),names(r.queue))
})

test('idea decisions survive restart and enforce the total budget',async t=>{
  const root=project(t),m=open(t,root)
  for(const goal of ['@Product Owner prioritize navigation','Suggest one product improvement','Brainstorm ideas'])
    assert.equal(m.preview({...opts,strategy:'auto',goal}).kind,'idea')
  const id=m.start({...opts,strategy:'idea',calls:1,autopilot:true})
  const proposal=await settled(m,id)
  const again=open(t,root)
  assert.throws(()=>act(again,proposal,'approveIdea',{contract:{objective:'Improve it',criteria:'Has a test'}}),/Insufficient calls/)
  assert.equal(again.detail(id).status,'idea')
  act(again,proposal,'stop')
  assert.equal(again.detail(id).status,'stopped')
  assert.equal(again.detail(id).steps.length,1)
})

test('feature map links tests and relevant context, with approval required after refinement',async t=>{
  const root=project(t)
  execFileSync('git',['init','-q'],{cwd:root})
  for(const file of ['filter.ts','filter.test.ts','unrelated.ts','.hidden.ts'])writeFileSync(join(root,file),'example')
  execFileSync('git',['add','--','filter.ts','filter.test.ts','unrelated.ts','.hidden.ts'],{cwd:root})
  const calls=[]
  const m=open(t,root,async req=>{
    calls.push(JSON.parse(req.input))
    return 'Title: Improve filter\nImpact: High\nEffort: Low\nConfidence: Medium\nCheck focus.'
  })
  m.store.remember('Preserve focus','filter.ts',false,undefined,'Design','Filter')
  const map=m.store.refreshMap()
  assert.equal(map.total,2)
  assert.deepEqual(map.features.find(f=>f.name==='Filter').tests,['filter.test.ts'])
  assert.equal(m.store.recall('filter').length,1)
  assert.equal(m.store.recall('unrelated').length,0)
  assert.equal(open(t,project(t)).store.featureMap(),undefined)
  await settled(m,m.start({...opts,strategy:'ask',goal:'Explain filter'}))
  assert.deepEqual(calls[0].featureMap.map(f=>f.name),['Filter'])
  const id=m.start({...opts,strategy:'idea',goal:'Suggest ideas',autopilot:true})
  const idea=await settled(m,id)
  assert.equal(calls[1].recentWork.length,1)
  assert.equal(calls[1].notes.length,1)
  assert.equal(idea.ideaRatings.impact,'high')
  writeFileSync(join(root,'filter.ts'),'changed')
  act(m,idea,'refineIdea',{text:'Focus on accessibility'})
  const revised=await settled(m,id)
  assert.equal(revised.status,'idea')
  assert.equal(revised.steps.length,2)
  assert.equal(calls[2].notes.length,0)
  assert.equal(calls[2].messages[0].text,'Focus on accessibility')
  assert.throws(()=>act(m,idea,'approveIdea'),/changed/)
})

test('reviewed contract survives restart and forecast does not launch the Manager',async t=>{
  const root=project(t),inputs=[]
  const m=open(t,root,async req=>{
    inputs.push(JSON.parse(req.input))
    return inputs.length===1?'Title: Faster search\nAssumption not approved\n**Acceptance criteria**\n- Search works':provider(req)
  })
  m.store.put('settings','profile',{audience:'Readers'})
  const id=m.start({...opts,strategy:'idea',scope:['src/'],autopilot:false})
  const idea=await settled(m,id)
  assert.equal(inputs[0].productProfile.audience,'Readers')
  assert.equal(idea.draft.criteria,'- Search works')
  const contract={...idea.draft,objective:'Keyboard search'}
  assert.throws(()=>m.forecast(id,{...contract,scope:['../outside']}),/relative/)
  assert.throws(()=>act(m,idea,'approveIdea'),/criteria/)
  const preview=m.forecast(id,contract)
  assert.equal(preview.remaining,idea.maxCalls-1)
  assert.equal(preview.stages[0][0],'Manager')
  assert.equal(inputs.length,1)
  act(m,idea,'approveIdea',{contract})
  await settled(m,id)
  const again=open(t,root),task=again.detail(id)
  assert.equal(task.contract.autopilot,false)
  assert.deepEqual(task.contract.scope,['src'])
  assert.equal(inputs[1].approvedContract.objective,'Keyboard search')
  assert.doesNotMatch(JSON.stringify(inputs[1]),/Assumption not approved/)
  assert.ok(again.store.list('event').some(e=>e.id===id&&e.text==='Idea approved'))
})

test('sandbox failure pauses before a call, supports selected files and skips text tasks',async t=>{
  const root=project(t),s=new Store(root),calls=[]
  handles.get(root).push(s.db)
  let probes=0
  const m=new Manager(s,()=>{},async req=>{calls.push(req);return provider(req)},true,async()=>{probes++;return 'Read probe failed'})
  const ask={...opts,strategy:'ask'}
  const task=await settled(m,m.start(ask))
  assert.equal(task.status,'blocked')
  assert.equal(task.steps.length,0)
  assert.equal(calls.length,0)
  writeFileSync(join(root,'filter.ts'),'const filter=1')
  const answer=await settled(m,m.start({...ask,scope:['filter.ts']}))
  assert.equal(answer.status,'answered')
  assert.equal(JSON.parse(calls[0].input).sources[0].text,'const filter=1')
  assert.match(calls[0].instructions,/Do not call tools/)
  await settled(m,m.start({...ask,workflow:'brief'}))
  assert.equal(probes,2)
  assert.equal(JSON.parse(calls[1].input).sources,undefined)
})

test('curated journeys match by behavior and invalidate on edits or moved paths',async t=>{
  const root=project(t),m=open(t,root)
  const git=(...args)=>execFileSync('git',args,{cwd:root})
  git('init','-q')
  for(const f of ['filter.ts','filter.test.ts'])writeFileSync(join(root,f),'init')
  git('add','--','filter.ts','filter.test.ts')
  const data={name:'Filter records',steps:'Select category',criteria:'Only matching records appear',files:['filter.ts','filter.test.ts'],tickets:[]}
  m.store.saveJourney(data)
  assert.equal(m.store.refreshMap().reused,2)
  assert.equal(m.store.matchJourneys('category',false).length,1)
  assert.equal(m.store.matchJourneys('unrelated',false).length,0)
  const id=m.start({...opts,strategy:'ask',goal:'Filter records'})
  assert.equal((await settled(m,id)).journeys[0].name,data.name)
  writeFileSync(join(root,'filter.ts'),'edit')
  assert.equal(m.store.matchJourneys('category',true).length,0)
  git('mv','filter.test.ts','records.test.ts')
  const map=m.store.refreshMap()
  assert.deepEqual([map.reused,map.removed,map.added],[1,1,1])
  assert.deepEqual(m.store.journeys()[0].stale,data.files)
  assert.throws(()=>m.store.saveJourney(data),/tracked/)
})

test('Product Owner remembers archived declines and flags similar proposals',async t=>{
  const root=project(t),calls=[]
  const m=open(t,root,async req=>{
    calls.push(JSON.parse(req.input))
    return 'Title: Show the result count\nImpact: High\nConfidence: Medium\nEffort: Low'
  })
  const start=()=>m.start({...opts,strategy:'idea'})
  const one=await settled(m,start())
  act(m,one,'stop')
  act(m,m.detail(one.id),'archive')
  const two=await settled(m,start())
  assert.match(calls[1].declinedIdeas[0],/result count/)
  assert.match(two.similarWork[0],/result count/)
  assert.equal(two.status,'idea')
})

test('local onboarding suggests only documented profile fields and locates subprojects',async t=>{
  const {metadata}=await import('../dist/setup.js')
  const root=project(t)
  const git=(...args)=>execFileSync('git',args,{cwd:root})
  git('init','-q')
  mkdirSync(join(root,'client'))
  writeFileSync(join(root,'package.json'),JSON.stringify({description:'A sample index',dependencies:{react:'^19.0.0'},scripts:{test:'exit 1'}}))
  writeFileSync(join(root,'README.md'),'Audience: Readers\nPriority: Navigation')
  writeFileSync(join(root,'client','package.json'),'{}')
  writeFileSync(join(root,'client','AGENTS.md'),'Read this first')
  git('add','--','package.json','README.md','client')
  git('-c','user.name=Fixture','-c','user.email=test@example.com','commit','-qm','setup')
  const info=metadata(root)
  assert.deepEqual(info.packages,['client'])
  assert.deepEqual(info.instructions,['client/AGENTS.md'])
  assert.deepEqual(info.stack,['react ^19.0.0'])
  assert.deepEqual(info.scripts,['test'])
  assert.deepEqual(info.draft,{objective:'A sample index',audience:'Readers',priority:'Navigation',measure:'',avoid:''})
  assert.equal(open(t,root).store.get('settings','profile'),undefined)
})

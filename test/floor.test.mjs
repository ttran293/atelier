import test from 'node:test'
import assert from 'node:assert/strict'
import {taskTone,floor,teamFloor,workspaceRows,taskColumns,activity,matches} from '../web/floor.mjs'

const step=(name,stage,time,status='done')=>({name,stage,time,status})
const plan=step('Manager','plan','01')
const dev=step('Developer','execute','02')
const review=step('Reviewer','review','04')
const task={steps:[plan,dev,review],write:true,status:'review changes',queue:[],
  verification:[{checks:[{time:'03',passed:true}]}]}
const names=map=>map.stations.map(s=>s.name)
const current=map=>map.stations.filter(s=>s.state==='current').map(s=>s.name)

test('reviewed work highlights only the approval step',()=>{
  const map=floor(task)
  assert.deepEqual(names(map),['Manager','Developer','Checks','Reviewer','You'])
  assert.deepEqual(current(map),['You'])
  assert.deepEqual(current(floor({...task,status:'applied'})),[])
})
test('live verification shows one check and queues review',()=>{
  const map=floor({...task,status:'running',checking:'Lint',verification:[],steps:[plan,dev],queue:[[dev],[review]]})
  assert.deepEqual(current(map),['Checks'])
  assert.equal(map.stations[2].label,'Lint')
  assert.equal(map.stations[3].state,'queued')
})
test('parallel readers show both active agents',()=>{
  const steps=[plan,...['A','B'].map(n=>({...step(n,'auxiliary','02','running'),batch:'group'}))]
  const map=floor({...task,steps,status:'running',queue:[steps.slice(1),[dev],[review]],verification:[]})
  assert.deepEqual(current(map),['A','B'])
})
test('revisions show the latest result and retain earlier logs',()=>{
  const map=floor({...task,steps:[plan,dev,review,{...dev,time:'05'},{...review,time:'07'}],
    verification:[...task.verification,{checks:[{time:'06',passed:false}]}]})
  assert.deepEqual(names(map),['Manager','Developer','Checks','Reviewer','You'])
  assert.equal(map.stations[2].items.length,2)
  assert.equal(map.stations[2].label,'Checks failed')
})
test('blocked stages keep their error when retry is available',()=>{
  const map=floor({steps:[plan,{...dev,status:'failed'}],write:true,status:'blocked',queue:[[dev],[review]]})
  assert.equal(map.stations[1].state,'issue')
  assert.deepEqual(current(map),[])
  assert.deepEqual(names(floor({steps:[plan],status:'stopped'})),['Manager'])
})

test('workspace groups assignments, verification and human decisions',()=>{
  const team={roles:[{name:'Developer',capacity:2,tasks:['a','b']},{name:'QA',capacity:1,tasks:['c']}],checking:['b']}
  const history=['a','b','c'].map(id=>({id,status:'running'}))
  history.push({id:'d',status:'review changes'},{id:'e',status:'applied'},{id:'f',status:'queued',assigned:['Developer']})
  const map=teamFloor(team,history)
  const tasks=name=>map.find(s=>s.name===name).items.map(h=>h.id)
  assert.deepEqual(tasks('Developer'),['a','f'])
  assert.deepEqual(tasks('Checks'),['b'])
  assert.deepEqual(tasks('QA'),['c'])
  assert.deepEqual(tasks('You'),['d'])
})

test('workspace keeps every open, completed and stopped task across parallel desks',()=>{
  const team={roles:[{name:'Developer',tasks:['a','b']},{name:'QA',tasks:['a']},{name:'Frontend',tasks:[]}],queue:['q2','q1']}
  const history=[{id:'q1',status:'queued',assigned:['Frontend']},{id:'q2',status:'queued',assigned:['Manager']},
    {id:'c',status:'review changes'},{id:'a',status:'running'},{id:'b',status:'running'},{id:'d',status:'stopped'},
    ...Array.from({length:9},(_,i)=>({id:String(i),status:'applied'}))]
  const rows=workspaceRows(team,history)
  assert.deepEqual(rows.current.map(h=>h.id),['a','b','c','q2','q1'])
  assert.deepEqual(rows.current[0].owners,['QA','Developer'])
  assert.deepEqual(rows.current[4].owners,['Frontend'])
  assert.equal(rows.completed.length,9)
  assert.equal(rows.stopped.length,1)
})

test('board groups all assignments once and separates stopped work',()=>{
  const team={roles:[{name:'Developer',tasks:['a','b']},{name:'Reviewer',tasks:['c']}],checking:['b']}
  const history=['running','running','running','queued','blocked','review changes','applied','stopped']
    .map((status,i)=>({status,id:'abcdefgh'[i],assigned:['Developer']}))
  const rows=workspaceRows(team,history)
  assert.deepEqual(taskColumns(rows).map(c=>c.tasks.map(t=>t.id)),[['d'],['a'],['b','c'],['e','f'],['g']])
  assert.deepEqual(rows.stopped.map(t=>t.id),['h'])
})

test('match ticket, role and short title while reporting the actual live activity',()=>{
  const h={ticket:'TST-003',title:'Fix navigation',owners:['Developer'],status:'running',live:{activity:[{name:'Developer',event:'Running a command'}]}}
  for(const query of ['tst-003','navigation','developer'])assert.ok(matches(h,query))
  assert.equal(matches(h,'missing'),false)
  assert.equal(activity(h,'Developer'),'Running a command')
  h.live.checking='Running npm run lint'
  assert.equal(activity(h,'Checks'),h.live.checking)
})

test('removed tasks disappear from all lists, desks and board counts',()=>{
  const rows=workspaceRows({roles:[]},['blocked','review changes','answered','stopped'].map((status,id)=>({id,status,archived:true})))
  assert.equal(rows.stopped.length,0)
  assert.ok(taskColumns(rows).every(c=>!c.tasks.length))
  assert.ok(rows.stations.every(s=>!s.items.length))
})

test('board shows assigned specialists in workflow order and retains live assignments',()=>{
  const agents=[{name:'QA',placement:'review'},{name:'UX',placement:'develop'},{name:'API',placement:'develop'},{name:'Old',placement:'off'}]
  const team={roles:[{name:'Old',tasks:[]}]}
  const map=teamFloor(team,[],agents)
  assert.deepEqual(map.map(s=>s.name),['Product Owner','Manager','UX','API','Developer','Checks','QA','Reviewer','You'])
  assert.equal(map[3].parallel,true)
  team.roles[0].tasks=['still-working']
  assert.ok(teamFloor(team,[],agents).some(s=>s.name==='Old'))
})

test('status colors separate failed checks, approvals, progress and success',()=>{
  for(const [status,tone] of Object.entries({blocked:'error','review changes':'warning','needs-review':'warning',running:'info',answered:'success',applied:'success',queued:'neutral'}))
    assert.equal(taskTone({status}),tone)
  assert.equal(taskTone({status:'needs-review',checks:{passed:1,total:2}}),'error')
})

test('Product Owner ideas wait for a decision in Needs you',()=>{
  const rows=workspaceRows({roles:[]},[{id:'idea',status:'idea'}])
  assert.equal(rows.stations[0].name,'Product Owner')
  assert.deepEqual(rows.current[0].owners,['You'])
  assert.equal(taskColumns(rows)[3].tasks[0].id,'idea')
  assert.equal(taskTone(rows.current[0]),'warning')
})

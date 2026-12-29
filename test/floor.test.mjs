import test from 'node:test'
import assert from 'node:assert/strict'
import {floor} from '../web/floor.mjs'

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

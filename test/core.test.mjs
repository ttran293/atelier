import './isolated-home.mjs'
import test from "node:test";
import assert from "node:assert/strict";
import {spawnSync} from "node:child_process";
import {fileURLToPath} from "node:url";
import {mkdtempSync,rmSync,writeFileSync} from "node:fs";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {workflow,orchestrate,exitCode} from "../dist/core.js";

const role = {provider:"codex", instructions:"Test"};
const flow = workflow.parse({access:"workspace-write",plan:role,execute:role,review:role});
test("revision receives feedback, only execution can edit",async()=>{
  const requests=[];
  const results=["plan","draft",'{"approved":false,"feedback":"fix"}',"final",'{"approved":true,"feedback":"ok","evidence":["Verified fixture"]}'];
  const result=await orchestrate(flow,"goal",async req=>{
    requests.push(req);
    return results.shift();
  },{allowWrite:true});
  assert.equal(result.output,"final");
  assert.equal(result.status,"accepted");
  assert.deepEqual(requests.map(r=>r.write),[false,true,false,true,false]);
  assert.deepEqual(JSON.parse(requests[3].input),{goal:"goal",plan:"plan",previous:"draft",feedback:"fix"});
});
test("persistent rejection stops with failure",async()=>{
  let calls=0;
  const result=await orchestrate(flow,"goal",async()=>{
    calls++;
    return '{"approved":false,"feedback":"incomplete"}';
  },{allowWrite:true});
  assert.equal(calls,5);
  assert.equal(exitCode(result.status),2);
});
test("malformed review never passes",async()=>{
  await assert.rejects(orchestrate(flow,"goal",async()=>"{}",{allowWrite:true}),/approved/);
});
test("plan only never gives write access",async()=>{
  await orchestrate(flow,"goal",async req=>{
    assert.equal(req.stage,"plan");
    assert.equal(req.write,false);
    return "plan";
  },{planOnly:true});
});
test("CLI initializes once, guards writes and runs both demos",t=>{
  const cwd=mkdtempSync(join(tmpdir(),"agentflow-"));
  t.after(()=>rmSync(cwd,{recursive:true,force:true}));
  const cli=fileURLToPath(new URL("../dist/cli.js",import.meta.url));
  const run=(...args)=>spawnSync(process.execPath,[cli,...args],{cwd,encoding:"utf8"});
  assert.equal(run("init").status,0);
  assert.equal(run("init").status,1);
  assert.match(run("run","code","task").stderr,/requires --write/);
  for(const name of ["brief","code"]){
    const result=run("run",name,"task","--demo");
    assert.equal(result.status,0,result.stderr);
    assert.equal(JSON.parse(result.stdout).status,"accepted");
    assert.match(result.stderr,/plan.*execute.*review/s);
  }
});

test("malformed configuration and invalid flags do not echo user data",t=>{
  const cwd=mkdtempSync(join(tmpdir(),"agentflow-"));
  t.after(()=>rmSync(cwd,{recursive:true,force:true}));
  const cli=fileURLToPath(new URL("../dist/cli.js",import.meta.url));
  const run=(...args)=>spawnSync(process.execPath,[cli,...args],{cwd,encoding:"utf8"});
  assert.equal(run("init").status,0);
  writeFileSync(join(cwd,".agentflow","workflows.json"),"sensitive-fixture");
  for(const result of [run("run","brief","test","--demo"),run("--sensitive-fixture")]){
    assert.equal(result.status,1);
    assert.ok(!result.stderr.includes("sensitive-fixture"));
    assert.ok(!result.stderr.includes(cwd));
    assert.equal(result.stdout,"");
  }
});

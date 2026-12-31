import './isolated-home.mjs'
import test from "node:test";
import assert from "node:assert/strict";
import {execFileSync,spawnSync} from "node:child_process";
import {fileURLToPath} from "node:url";
import {mkdtempSync,rmSync,readFileSync,writeFileSync,existsSync} from "node:fs";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {workflow,orchestrate} from "../dist/core.js";

const role={provider:"codex",instructions:"test"};
const flow=workflow.parse({access:"workspace-write",plan:role,execute:role,review:role,maxRevisions:0});
const yes='{"approved":true,"feedback":"ok","evidence":["Verified fixture"]}';
const temp=t=>{
  const cwd=mkdtempSync(join(tmpdir(),"flow-test-"));
  t.after(()=>rmSync(cwd,{recursive:true,force:true}));
  return cwd;
};

test("parallel readers complete before the next batch and writer",async()=>{
  const group=[[{...role,name:"first",model:"example"},{...role,name:"second"}],[{...role,name:"third"}]];
  let release;
  const wait=new Promise(resolve=>{release=resolve});
  const stages=[];
  const result=await orchestrate({...flow,beforeExecute:group},"goal",async req=>{
    stages.push(req.name??req.stage);
    const data=JSON.parse(req.input);
    assert.equal(req.write,req.stage==="execute");
    if(req.name==="first"){assert.equal(req.model,"example");await wait;}
    if(req.name==="second")release();
    if(req.name==="third")assert.equal(data.reports.length,2);
    if(req.write) assert.deepEqual(data.reports.map(r=>r.name),["first","second","third"]);
    return req.stage==="review"?yes:"ok";
  },{allowWrite:true});
  assert.equal(result.status,"accepted");
  assert.deepEqual(stages,["plan","first","second","third","execute","review"]);
});

test("resumed approval shows the saved goal and edited plan sent to execution",async()=>{
  let shown;
  await orchestrate(flow,"saved goal",async req=>{
    assert.notEqual(req.stage,"plan");
    if(req.write){
      assert.equal(shown.goal,"saved goal");
      assert.equal(shown.plan,"edited plan");
      assert.deepEqual(shown,JSON.parse(req.input));
    }
    return req.stage==="review"?yes:"done";
  },{allowWrite:true,savedPlan:"edited plan",approve:async(next,data)=>{
    if(next==="execute") shown=data;
    return true;
  }});
  assert.ok(shown);
});

test("approval refusal and budgets stop before writing",async()=>{
  for(const options of [{maxCalls:1},{maxTokens:10},{interactive:true}]){
    let count=0;
    await assert.rejects(orchestrate({...flow,...options},"goal",async req=>{
      count++; req.usage(11); return "plan";
    },{allowWrite:true,approve:async()=>!options.interactive}),/budget|Stopped/);
    assert.equal(count,1);
  }
  let calls=0;
  await assert.rejects(orchestrate({...flow,maxCalls:2,beforeExecute:[[{...role,name:"a"},{...role,name:"b"}]]},
    "goal",async()=>{calls++;return "ok"},{allowWrite:true}),/budget/);
  assert.equal(calls,1);
});

test("CLI checkpoints support editing, resume, demo separation and dashboard",t=>{
  const cwd=temp(t);
  const cli=fileURLToPath(new URL("../dist/cli.js",import.meta.url));
  const run=(...args)=>spawnSync(process.execPath,[cli,...args],{cwd,encoding:"utf8"});
  assert.equal(run("init").status,0);
  const planned=run("run","code","task","--demo","--plan");
  assert.equal(planned.status,0,planned.stderr);
  const {checkpoint:{id,file}}=JSON.parse(planned.stdout);
  const path=file;
  assert.ok(!path.startsWith(cwd));
  const saved=JSON.parse(readFileSync(path,"utf8"));
  writeFileSync(path,JSON.stringify({...saved,plan:"edited"}));
  assert.equal(run("resume",id,"--write").status,1);
  const result=run("resume",id,"--demo","--max-calls","2");
  assert.equal(result.status,0,result.stderr);
  assert.doesNotMatch(result.stderr,/\[demo\] plan/);
  assert.equal(JSON.parse(result.stdout).plan,"edited");
  assert.match(run("dashboard").stdout,/accepted/);
});

test("isolated runs discard rejections and errors, apply accepted edits and preserve dirty files",async t=>{
  const cwd=temp(t), prev=process.cwd();
  const git=(...args)=>execFileSync("git",args,{cwd,windowsHide:true});
  git("init","-q");
  writeFileSync(join(cwd,"tracked"),"original\n");
  git("add","tracked");
  git("-c","user.name=Test","-c","user.email=test@example.org","commit","-qm","initial");
  process.chdir(cwd);
  try {
    let lastDir;
    const run=(mode)=>orchestrate({...flow,isolated:true},"goal",async req=>{
      lastDir=req.directory;
      assert.notEqual(lastDir,cwd);
      if(req.write){
        writeFileSync(join(lastDir,"tracked"),"edited\n");
        writeFileSync(join(lastDir,"new"),Buffer.from([0,1,2]));
        if(mode==="error")throw Error("provider failed");
      }
      return req.stage==="review"?(mode==="reject"?'{"approved":false,"feedback":"no"}':yes):"ok";
    },{allowWrite:true,approve:async next=>mode!=="cancel"||next!=="apply changes"});
    assert.equal((await run("reject")).status,"needs-review");
    await assert.rejects(run("error"),/provider failed/);
    await assert.rejects(run("cancel"),/Stopped/);
    assert.equal(readFileSync("tracked","utf8"),"original\n");
    assert.equal(existsSync("new"),false);
    assert.equal(existsSync(lastDir),false);
    assert.equal((await run("accept")).status,"accepted");
    assert.equal(readFileSync("tracked","utf8").trim(),"edited");
    assert.deepEqual(readFileSync("new"),Buffer.from([0,1,2]));
    await assert.rejects(run("accept"),/clean/);
  } finally {process.chdir(prev);}
});

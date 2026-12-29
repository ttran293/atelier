import test from "node:test";
import assert from "node:assert/strict";
import { subscriptionOptions } from "../dist/subscription.js";
import { config, orchestrate } from "../dist/core.js";

test("rejects a Codex API override before launching the CLI",()=>{
  assert.throws(()=>subscriptionOptions({Codex_Api_Key:"example"},()=>assert.fail()),/override detected/);
});
test("fails closed for missing or non-ChatGPT authentication",()=>{
  assert.throws(()=>subscriptionOptions({},()=>false),/Could not verify/);
});
test("login check and SDK share filtered environment and force ChatGPT",()=>{
  const env={OPENAI_API_KEY:"example",openai_base_url:"example",PATH:"keep"};
  const options=subscriptionOptions(env,filtered=>{
    assert.deepEqual(filtered,{PATH:"keep"});
    return true;
  });
  assert.deepEqual(options.env,{PATH:"keep"});
  assert.deepEqual(options.config,{forced_login_method:"chatgpt",model_provider:"openai"});
  assert.equal(env.OPENAI_API_KEY,"example");
});
test("legacy text workflow stays read-only even if writes are allowed",async()=>{
  const role={provider:"agents",instructions:"summarize"};
  const {brief}=config.parse({brief:{plan:role,execute:role,review:role}});
  await orchestrate(brief,"goal",async req=>{
    assert.equal(req.provider,"codex");
    assert.equal(req.textOnly,true);
    assert.equal(req.write,false);
    return req.stage==="review"?'{"approved":true,"feedback":"ok","evidence":["Verified fixture"]}':"example";
  },{allowWrite:true});
});
test("quota errors terminate without revisions or fallback",async()=>{
  const role={provider:"codex",instructions:"test"};
  const {code}=config.parse({code:{plan:role,execute:role,review:role}});
  assert.equal(code.access,"workspace-write");
  let count=0;
  await assert.rejects(orchestrate(code,"goal",async()=>{
    count++;
    throw Error("quota exhausted");
  },{allowWrite:true}),/quota exhausted/);
  assert.equal(count,1);
});
test("unrelated secrets and process hooks are excluded at both boundaries",()=>{
  const source={PATH:"system",GITHUB_TOKEN:"fixture",DATABASE_URL:"fixture",
    AWS_SECRET_ACCESS_KEY:"fixture",NODE_OPTIONS:"fixture",UNRELATED:"fixture"};
  const {env}=subscriptionOptions(source,child=>{
    assert.deepEqual(child,{PATH:"system"});
    return true;
  });
  assert.deepEqual(env,{PATH:"system"});
});

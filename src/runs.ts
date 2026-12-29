import {randomUUID} from "node:crypto";
import {mkdirSync,readFileSync,readdirSync,writeFileSync,renameSync} from "node:fs";
import {createInterface} from "node:readline/promises";
import {stripVTControlCharacters} from "node:util";
import {z} from "zod";
import {PublicError,type Progress} from "./core.js";

import {workspace} from "./workspace.js";
import {existsSync} from "node:fs";
const folder = workspace(process.cwd())+"/runs";
const legacy=".agentflow/runs";
const saved = z.object({name:z.string(),goal:z.string(),demo:z.boolean(),plan:z.string().trim().min(1)});
export function resume(id:string) {
  if (!z.uuid().safeParse(id).success) throw new PublicError("Provide a valid plan ID.");
  try {
    return saved.parse(JSON.parse(readFileSync((existsSync(folder+"/"+id+".plan.json")?folder:legacy)+"/"+id+".plan.json","utf8")));
  } catch { throw new PublicError("Saved plan missing or invalid."); }
}

export function monitor(name:string,demo:boolean) {
  mkdirSync(folder,{recursive:true,mode:0o700});
  const ignore = folder+"/.gitignore";
  try { writeFileSync(ignore,"*\n",{flag:"wx"}); }
  catch(error:any) { if(error.code!=="EEXIST") throw error; }
  const id = randomUUID();
  const base = folder+"/"+id;
  let state:Progress = {calls:0,tokens:0,active:[],last:"-"};
  function record(status:string) {
    const row = {id,name,demo,status,updated:new Date().toISOString(),...state};
    writeFileSync(base+".tmp",JSON.stringify(row),{mode:0o600});
    renameSync(base+".tmp",base+".json");
  }
  function progress(next:Progress) {
    state = next;
    record("running");
  }
  async function approve(next:string,context:object) {
    if (!process.stdin.isTTY) throw new PublicError("Interactive approvals require a terminal.");
    record("waiting");
    const rl = createInterface({input:process.stdin,output:process.stderr});
    const controller = new AbortController();
    rl.once("close",()=>controller.abort());
    rl.once("SIGINT",()=>controller.abort());
    try {
      console.error(JSON.stringify(context,null,2));
      const prompt = stripVTControlCharacters("Continue to "+next+"? [y/N] ");
      return (await rl.question(prompt,{signal:controller.signal})).trim().toLowerCase()==="y";
    } catch (error) {
      if (controller.signal.aborted) return false;
      throw error;
    } finally { rl.close(); }
  }
  function save(goal:string,plan:string) {
    const file = base+".plan.json";
    writeFileSync(file,JSON.stringify({name,demo,goal,plan},null,2)+"\n",{mode:0o600,flag:"wx"});
    return {id,file};
  }
  return {record,progress,approve,save,get usage(){return {calls:state.calls,tokens:state.tokens}}};
}

export function dashboard(watch:boolean) {
  function render() {
    if (watch && process.stdout.isTTY) console.clear();
    const rows = [folder,legacy].filter(dir=>existsSync(dir)).flatMap(folder=>readdirSync(folder).filter(f=>/^[a-f0-9-]{36}\.json$/.test(f)).flatMap(file=>{
      try {
        const r = JSON.parse(readFileSync(folder+"/"+file,"utf8"));
        return [{updated:r.updated,workflow:r.name,mode:r.demo?"demo":"live",status:r.status,
          stage:r.active.join(", ")||r.last,calls:r.calls,tokens:r.tokens,id:r.id}];
      } catch { return []; }
    })).sort((a,b)=>String(b.updated).localeCompare(String(a.updated)));
    console.log("Agentflow | 15 most recently updated runs | UTC");
    console.table(rows.slice(0,15));
  }
  render();
  if (watch) setInterval(render,1000);
}

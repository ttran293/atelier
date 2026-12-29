import {spawn,spawnSync} from "node:child_process";
import {existsSync,readFileSync,mkdtempSync,rmSync,lstatSync} from "node:fs";
import {cp} from "node:fs/promises";
import {join} from "node:path";
import {tmpdir} from "node:os";
import {stripVTControlCharacters} from "node:util";
import {PublicError} from "./core.js";

export type Check={name:string;passed:boolean;output:string;time:string;exit:number|null};
export function scripts(root:string){
  try{
    const file=join(root,"package.json");
    if(!lstatSync(file).isFile())return [];
    const {scripts}=JSON.parse(readFileSync(file,"utf8"));
    return ["lint","test","typecheck","build"].filter(k=>typeof scripts?.[k]==="string");
  }catch{return [];}
}

function run(dir:string,name:string,signal:AbortSignal):Promise<Check>{
  signal.throwIfAborted();
  const windows=process.platform==="win32";
  const [program,...args]=name==="diff"?["git","diff","--cached","--check"]:
    windows?[process.env.ComSpec||"cmd.exe","/d","/s","/c","npm.cmd run "+name]:["npm","run",name];
  const env:NodeJS.ProcessEnv={CI:"true",NEXT_TELEMETRY_DISABLED:"1",npm_config_offline:"true"};
  for(const [k,v] of Object.entries(process.env))
    if(/^(path|pathext|systemroot|windir|comspec|home|userprofile|appdata|localappdata|tmp|temp|tmpdir|lang)$/i.test(k))env[k]=v;
  return new Promise(resolve=>{
    const child=spawn(program,args,{cwd:dir,env,windowsHide:true,detached:!windows,stdio:["ignore","pipe","pipe"]});
    let log="",timedOut=false;
    const append=(chunk:Buffer)=>{log=(log+chunk.toString()).slice(-6000);};
    child.stdout.on("data",append);child.stderr.on("data",append);
    const kill=()=>{
      if(!child.pid)return;
      if(windows)spawnSync("taskkill",["/PID",String(child.pid),"/T","/F"],{windowsHide:true});
      else try{process.kill(-child.pid,"SIGKILL");}catch{}
    };
    signal.addEventListener("abort",kill,{once:true});
    const timer=setTimeout(()=>{timedOut=true;kill();},180000);
    child.on("error",()=>{log="Could not launch "+program;});
    child.on("close",exit=>{
      clearTimeout(timer);signal.removeEventListener("abort",kill);
      resolve({name:name==="diff"?"git diff --cached --check":"npm run "+name,exit,passed:exit===0&&!timedOut,
        output:stripVTControlCharacters(log)+(timedOut?"\nTimed out after 3 minutes.":""),time:new Date().toISOString()});
    });
  });
}

// Never include build output, generated files or script edits in the developer patch.
export async function verifyPatch(root:string,base:string,patch:Buffer,selected:string[],signal:AbortSignal,progress:(name:string)=>void){
  const dir=mkdtempSync(join(tmpdir(),"agentflow-check-"));
  try{
    const git=(cwd:string,args:string[],input?:Buffer)=>{
      const r=spawnSync("git",args,{cwd,input,windowsHide:true});
      if(r.status!==0)throw new PublicError("Could not reconstruct the proposed changes for verification.");
    };
    git(root,["clone","--quiet","--no-hardlinks","--",root,dir]);
    git(dir,["checkout","--quiet","--detach",base]);
    git(dir,["apply","--index","-"],patch);
    progress("Checking the diff");
    const results=[await run(dir,"diff",signal)];
    if(selected.length){
      const manifest=join(dir,"package.json");
      if(!scripts(dir).length||!readFileSync(manifest).equals(readFileSync(join(root,"package.json"))))
        throw new PublicError("Verification requires an unchanged package.json. Review script changes separately.");
      const deps=join(root,"node_modules");
      if(existsSync(deps)){
        progress("Copying installed dependencies");
        if(!lstatSync(deps).isDirectory()||existsSync(join(dir,"node_modules")))throw new PublicError("Expected a local node_modules directory.");
        await cp(deps,join(dir,"node_modules"),{recursive:true,verbatimSymlinks:true,filter:()=>{signal.throwIfAborted();return true;}});
      }
      for(const name of selected){
        if(!scripts(root).includes(name))throw new PublicError("Unknown verification script.");
        progress("Running npm run "+name);
        results.push(await run(dir,name,signal));
      }
    }
    signal.throwIfAborted();
    return results;
  }finally{rmSync(dir,{recursive:true,force:true,maxRetries:3});}
}

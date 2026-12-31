import {execFile} from "node:child_process";
import {promisify} from "node:util";
import {existsSync,mkdtempSync,rmSync} from "node:fs";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {cli,subscriptionOptions} from "./subscription.js";
const run=promisify(execFile);

// No model, shell, project scripts or source text in the probe result.
export async function probe(root:string,signal?:AbortSignal){
  try{
    const {env}=subscriptionOptions(process.env,()=>true);
    const script=[
      "const fs=require('node:fs')",
      "const names=fs.readdirSync('.')",
      "const name=['AGENTS.md','package.json','README.md',...names.filter(n=>/\\.(ts|js|py|go|rs)$/.test(n))].find(n=>names.includes(n)&&fs.lstatSync(n).isFile())",
      "if(name){const fd=fs.openSync(name,'r');fs.readSync(fd,Buffer.alloc(1));fs.closeSync(fd)}",
      "console.log(name?'atelier-file':'atelier-directory')"
    ].join(";");
    const {stdout}=await run(process.execPath,[cli,"sandbox","-c",'sandbox_mode="read-only"',"--",process.execPath,"-e",script],
      {cwd:root,env,signal,timeout:12000,windowsHide:true,maxBuffer:64000});
    if(stdout.trim()==="atelier-file")return "File read passed";
    if(stdout.trim()==="atelier-directory")return "Directory only";
  }catch{signal?.throwIfAborted();}
  return "Read probe failed";
}

// A local browser smoke test is separate from permission to drive a project.
export async function browserProbe(){
  const binary=[...["ProgramFiles","ProgramFiles(x86)"].flatMap(key=>process.env[key]?
    ["Google/Chrome/Application/chrome.exe","Microsoft/Edge/Application/msedge.exe"].map(p=>join(process.env[key]!,p)):[]),
    "/usr/bin/chromium","/usr/bin/google-chrome","/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"].find(p=>existsSync(p));
  if(!binary)return "No supported system browser found";
  const dir=mkdtempSync(join(tmpdir(),"atelier-browser-"));
  try{
    const {stdout}=await run(binary,["--headless","--disable-background-networking","--disable-extensions","--disable-sync","--no-first-run","--no-default-browser-check","--user-data-dir="+dir,"--dump-dom","data:text/html,%3Cp%3Eatelier-ok%3C/p%3E"],
      {cwd:dir,timeout:12000,maxBuffer:256000,windowsHide:true});
    if(stdout.includes("<p>atelier-ok</p>"))return "Local headless rendering passed";
  }catch{/* Report failed launches without exposing local paths. */}
  finally{try{rmSync(dir,{recursive:true,force:true,maxRetries:2});}catch{/* Browser may still be closing. */}}
  return "Headless launch failed";
}

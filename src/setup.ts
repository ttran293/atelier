import {z} from "zod";
import {existsSync,lstatSync} from "node:fs";
import {join} from "node:path";
import {head,verify} from "./isolation.js";
import {scripts} from "./checks.js";
import {PublicError} from "./core.js";
import {start} from "./routing.js";

const field=z.string().trim().max(600).default("");
export const profile=z.object({audience:field,objective:field,priority:field,measure:field,avoid:field}).strict();
export type Profile=z.infer<typeof profile>;
export const contract=start.pick({scope:true,checks:true,autopilot:true}).extend({
  objective:z.string().trim().min(1).max(1500),criteria:z.string().trim().min(1).max(4000),
  exclusions:z.string().trim().max(1500).default("")
}).strict();
export type Contract=z.infer<typeof contract>;
export function draftContract(goal:string,proposal:string){
  const criteria=proposal.split(/^\s*(?:#+\s*)?\**acceptance criteria:?\**\s*$/im)[1]?.trim()||"";
  return {objective:(proposal.match(/^Title:[ \t]*(.+)$/im)?.[1]||goal).slice(0,1500),
    criteria:criteria.slice(0,4000),exclusions:""};
}
export function paths(scope:string[]=[]){
  const clean=[...new Set(scope.map(p=>p.trim().replaceAll("\\","/").replace(/\/+$/,"")))];
  for(const p of clean)if(!p||/[:*?\0]/.test(p)||p.split("/").some(k=>!k||[".","..",".git",".agentflow"].includes(k.toLowerCase())))
    throw new PublicError("Use project-relative file or folder paths without wildcards or traversal.");
  return clean;
}
export function inspect(root:string){
  let commit="",issue="";
  try{commit=head(root);verify(root,commit);}
  catch(e){issue=e instanceof PublicError?e.message:"Cannot verify this checkout.";}
  const npm=existsSync(join(root,"package.json"));
  const installed=lstatSync(join(root,"node_modules"),{throwIfNoEntry:false})?.isDirectory();
  return {commit,issue,checked:new Date().toISOString(),scripts:scripts(root),
    dependencies:npm?(installed?"node_modules found":"node_modules missing"):"No npm manifest"};
}

import {execFileSync} from "node:child_process";
import {readFileSync} from "node:fs";
import {probe,browserProbe} from "./probe.js";

function local(root:string,path:string){
  const file=join(root,path);
  try{
    const stat=lstatSync(file);
    if(stat.isFile()&&stat.size<=250000)return readFileSync(file,"utf8");
  }catch{/* Optional project metadata. */}
  return "";
}
export function metadata(root:string){
  const info=inspect(root);
  let git="",tracked:string[]=[];
  try{
    const options={cwd:root,encoding:"utf8" as const,windowsHide:true,timeout:3500,maxBuffer:4000000};
    git=execFileSync("git",["--version"],options).trim();
    tracked=execFileSync("git",["ls-files","-z"],options).split("\0").filter(p=>p&&!/(^|\/)(\.|vendor\/|node_modules\/)|[\x00-\x1f]/.test(p));
  }catch{/* The checkout diagnostic is shown separately. */}
  let manifest;
  try{manifest=JSON.parse(local(root,"package.json"));}catch{/* Not an npm project or unsupported manifest. */}
  const deps={...manifest?.dependencies,...manifest?.devDependencies};
  const stack=["next","react","vue","svelte","typescript","vite","playwright","@playwright/test","vitest","jest"].filter(name=>typeof deps[name]==="string")
    .map(name=>name+" "+(/^[~^<>=.\d* x|-]{1,30}$/.test(deps[name])?deps[name]:""));
  const instructions=tracked.filter(p=>/(^|\/)AGENTS\.md$/i.test(p));
  if(local(root,"AGENTS.md")&&!instructions.includes("AGENTS.md"))instructions.unshift("AGENTS.md");
  const packages=tracked.filter(p=>p.endsWith("/package.json")).map(p=>p.slice(0,-13));
  const locks=["package-lock.json","pnpm-lock.yaml","yarn.lock","bun.lock","bun.lockb"].filter(p=>tracked.includes(p));
  const readme=local(root,"README.md").split(/\r?\n/).map(s=>s.trim());
  const description=typeof manifest?.description==="string"&&manifest.description.trim();
  const summary=readme.find(line=>/^[\p{L}]/u.test(line)&&line.length>=30&&!/^(this is a .*next\.js|first, run|npm |yarn |pnpm |http)/i.test(line));
  const labeled=(pattern:RegExp)=>readme.find(line=>pattern.test(line))?.replace(pattern,"").slice(0,600)||"";
  const draft={objective:labeled(/^(product goal|objective|purpose): +/i)||(description||summary||"").slice(0,600),
    audience:labeled(/^(audience|target users|users): +/i),priority:labeled(/^(current priority|priority): +/i),
    measure:labeled(/^(success measure|success metric): +/i),avoid:labeled(/^(non-goals?|out of scope): +/i)};
  return {...info,git,node:process.version,stack,locks,packages:packages.slice(0,24),packageCount:packages.length,
    instructions:instructions.slice(0,20),draft,source:description?"package.json and README.md":"README.md"};
}
export async function readiness(root:string){
  const info=metadata(root);
  const [access,browser]=await Promise.all([probe(root),browserProbe()]);
  return {...info,access,browser};
}

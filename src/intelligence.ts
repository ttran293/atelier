import {execFileSync} from "node:child_process";
import {z} from "zod";
import {PublicError} from "./core.js";

export const category=z.enum(["Product","Engineering","Design","Decision","Lesson"]);
export type Feature={name:string;files:string[];tests:string[]};
export type MapSnapshot={updated:string;total:number;features:Feature[];added:number;removed:number;reused:number;complete:boolean};
export function scan(root:string,previous?:MapSnapshot):MapSnapshot{
  let paths:string[];
  try{
    paths=execFileSync("git",["ls-files","-z","--"],{cwd:root,encoding:"utf8",timeout:3500,maxBuffer:4000000,windowsHide:true}).split("\0");
  }catch{throw new PublicError("Cannot read the tracked files. Check Git access and repository size.");}
  const current=new Set(paths);
  const groups=new Map<string,Feature>();
  const old=new Set<string>();
  let removed=0,added=0,complete=true;
  if(previous?.complete)for(const f of previous.features){
    const keep=(p:string)=>{old.add(p);if(current.has(p))return true;removed++;return false;};
    const files=f.files.filter(keep),tests=f.tests.filter(keep);
    if(files.length||tests.length)groups.set(f.name.toLowerCase(),{name:f.name,files,tests});
  }
  for(const path of paths){
    if(old.has(path))continue;
    if(path.length>180||/(^|\/)(\.|node_modules\/|vendor\/|dist\/|build\/)|[\x00-\x1f]/.test(path)||
      !/\.(?:[cm]?[jt]sx?|vue|svelte|css|py|rb|go|rs|java|kt|swift|php|cs|html)$/i.test(path))continue;
    const parts=path.split("/");
    const file=parts.pop()!;
    const stem=file.replace(/\.[^.]+$/,"").replace(/[._-](test|spec)$/i,"").replace(/^use[-_]/,"");
    if(/(?:^|\.)(config|min|generated|d)$/.test(stem))continue;
    const key=/^(index|route|page|local|styles?|__init__)$/.test(stem)?parts.at(-1)||"Home":stem;
    const name=key.replace(/([a-z])([A-Z])/g,"$1 $2").replace(/[-_.]+/g," ").trim().toLowerCase();
    if(!name)continue;
    const entry=groups.get(name)??{name:name[0].toUpperCase()+name.slice(1),files:[],tests:[]};
    const list=/(^|[./_-])(tests?|spec|__tests__)[./_-]/i.test(path)?entry.tests:entry.files;
    added++;if(list.length<12)list.push(path);else complete=false;
    groups.set(name,entry);
  }
  return {updated:new Date().toISOString(),total:groups.size,added,removed,reused:old.size-removed,complete:complete&&groups.size<=300,features:[...groups.values()].slice(0,300)};
}

export function score(goal:string,text:string){
  const words=new Set(goal.toLowerCase().match(/[\p{L}\d]{3,}/gu));
  return [...words].filter(w=>text.toLowerCase().includes(w)).length;
}
export function related(features:Feature[],goal:string,owner:boolean){
  return features.map(f=>({f,n:score(goal,f.name)*4+score(goal,f.files.join(" "))}))
    .filter(({n})=>owner||n>0).sort((a,b)=>b.n-a.n).slice(0,owner?18:5)
    .map(({f})=>({name:f.name,files:f.files.slice(0,owner?1:3),tests:f.tests.slice(0,2)}));
}
export function ratings(output:string){
  const get=(field:string)=>new RegExp("^"+field+":\\s*(high|medium|low)\\b","im").exec(output)?.[1].toLowerCase();
  return {impact:get("Impact"),effort:get("Effort"),confidence:get("Confidence")};
}

export const journey=z.object({
  id:z.uuid().optional(),name:z.string().trim().min(1).max(100),
  steps:z.string().trim().min(1).max(800),criteria:z.string().trim().min(1).max(600),
  files:z.array(z.string().max(180)).min(1).max(12),
  tickets:z.array(z.string().max(40)).max(8)
}).strict();
export type Journey=z.infer<typeof journey>&{id:string;versions:string[];updated:string};
export function similar(title:string,other:string){
  const terms=(s:string)=>new Set((s.toLowerCase().match(/[\p{L}\d]+/gu)??[]).filter(w=>!["a","an","the","of","on","to","for","and","in","add","show"].includes(w)));
  const a=terms(title),b=terms(other);
  const hits=[...a].filter(w=>b.has(w)).length;
  return title.trim().toLowerCase()===other.trim().toLowerCase()||hits>=2&&2*hits/(a.size+b.size)>=0.72;
}

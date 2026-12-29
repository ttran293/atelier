import {lstatSync,mkdirSync,readFileSync,writeFileSync} from "node:fs";
import {dirname,join} from "node:path";
import {z} from "zod";
import {PublicError} from "./core.js";

export const editResult=z.object({
  summary:z.string(),
  edits:z.array(z.object({path:z.string(),before:z.string(),after:z.string()}).strict())
}).strict();

export const editInstructions=[
  "You are the Developer. Return a structured edit proposal only. Agentflow owns all writes and verification.",
  "Do not attempt to write, invoke apply_patch, start services or run tests. A read-only environment is expected.",
  "Use relative paths with forward slashes. Each before must be an exact unique substring of the supplied current source, including indentation. Include enough adjacent text to disambiguate.",
  "Give only changed fragments, without markdown. Edits apply in order. Use empty before only to create a new file. Never create secrets, binary files or links.",
  "Return a brief summary. If the requested work is impossible, explain why and return no edits."
].join(" ");

function safePath(path:string){
  return path.split("/").every(part=>part.length>0&&!/[\\:<>|"?*\x00-\x1f]|[. ]$/.test(part)
    &&!/^\.|^(node_modules|con|prn|aux|nul|com\d|lpt\d)(\.|$)/i.test(part));
}

function target(dir:string,path:string){
  if(!safePath(path))throw new PublicError("Unsafe or hidden edit path.");
  let file=dir;
  for(const part of path.split("/")){
    file=join(file,part);
    if(lstatSync(file,{throwIfNoEntry:false})?.isSymbolicLink())throw new PublicError("Refusing a linked path.");
  }
  return file;
}
function source(file:string,limit:number){
  const stat=lstatSync(file,{throwIfNoEntry:false});
  if(!stat)return;
  if(!stat.isFile()||stat.nlink!==1||stat.size>limit)throw new PublicError("Expected a regular text file within the size limit.");
  const raw=readFileSync(file),text=raw.toString();
  if(raw.includes(0)||!raw.equals(Buffer.from(text)))throw new PublicError("Expected UTF-8 source.");
  return text;
}

// Validate the complete set in memory before changing anything in the disposable checkout.
export function applyEdits(dir:string,scope:string[],raw:string){
  const result=editResult.safeParse(JSON.parse(raw));
  if(!result.success||!result.data.summary.trim()||result.data.edits.length>80||raw.length>2000000)
    throw new PublicError("Invalid or oversized developer proposal.");
  const {edits,summary}=result.data;
  if(!edits.length)throw new PublicError("Developer returned no edits. "+summary.slice(0,500));
  const updates=new Map<string,{text:string;create:boolean}>();
  for(const {path,before,after} of edits){
    if(scope.length&&!scope.some(p=>path===p||path.startsWith(p+"/")))
      throw new PublicError("Change outside allowed paths: "+path);
    const file=target(dir,path);
    const prior=updates.get(file);
    const text=prior?.text??source(file,4000000);
    if(before===after||after.includes("\0"))throw new PublicError("Invalid replacement in "+path);
    if(text===undefined){
      if(before!=="")throw new PublicError("Missing original file: "+path);
      updates.set(file,{text:after,create:true});
    }else{
      const newline=text.includes("\r\n")?"\r\n":"\n";
      const normalize=(s:string)=>s.replace(/\r?\n/g,newline);
      const from=normalize(before),i=text.indexOf(from);
      if(!from||i<0||text.indexOf(from,i+1)!==-1)
        throw new PublicError("Expected one exact match in "+path+". No edits saved.");
      const next=text.slice(0,i)+normalize(after)+text.slice(i+from.length);
      if(next.length>4000000||next===text)throw new PublicError("Invalid replacement in "+path);
      updates.set(file,{text:next,create:prior?.create??false});
    }
  }
  for(const [file,update] of updates){
    if(update.create)mkdirSync(dirname(file),{recursive:true});
    writeFileSync(file,update.text,{flag:update.create?"wx":"w"});
  }
  return summary;
}

// Supply small, explicitly selected tracked sources once instead of paying for a
// new tool round trip for every lookup. Larger tasks can still inspect the clone.
export function scopedContext(dir:string,scope:string[],stage:string,docs:string,patch:string){
  const files:{path:string;text:string}[]=[];
  let remaining=48000;
  if(scope.length<=6&&stage!=="plan"){
    for(const path of scope){
      if(!/\.(css|scss|html|md|jsx?|tsx?|mjs|cjs|vue|svelte|py|rs|go|java|rb|cs|sql)$/i.test(path))continue;
      try{
        const text=source(target(dir,path),remaining);
        if(text!==undefined){files.push({path,text});remaining-=Buffer.byteLength(text);}
      }catch{/* Unsupported files are never inlined. */}
    }
  }
  const instructions=new Set(["AGENTS.md"]);
  for(const path of scope.slice(0,6)){
    const parts=path.split("/");
    for(let i=1;i<parts.length;i++)instructions.add(parts.slice(0,i).join("/")+"/AGENTS.md");
  }
  const projectInstructions=[];
  let budget=16000;
  for(const path of instructions){
    try{
      const text=source(target(dir,path),budget);
      if(text){projectInstructions.push({path,text});budget-=Buffer.byteLength(text);}
    }catch{/* Never follow links to find instructions. */}
  }
  let guide;
  if(stage!=="plan"&&scope.some(p=>p.endsWith(".css"))){
    try{guide=source(target(docs,"app/getting-started/css.md"),18000);}catch{}
  }
  const diff=patch&&stage!=="plan"?Buffer.from(patch,"base64").toString():undefined;
  return {projectInstructions,sources:files.length?files:undefined,installedNextCssGuide:guide,
    currentDiff:diff&&diff.length<=14000?diff:undefined};
}

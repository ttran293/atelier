import {lstatSync,readFileSync,writeFileSync} from "node:fs";
import {join} from "node:path";
import {PublicError} from "./core.js";

// Accept a single, contiguous replacement for an explicitly scoped text file.
// Paths come only from the user's scope, never from generated output.
export function proposal(scope:string[]|undefined,answer:string){
  if(scope?.length!==1||!scope[0].split("/").every(p=>/^[a-zA-Z0-9_@-][a-zA-Z0-9_.@-]*$/.test(p)))return;
  const blocks=answer.replaceAll("\r\n","\n").split("```");
  if(blocks.length!==3||!blocks[1].startsWith("diff\n"))return;
  const rows=blocks[1].slice(5).replace(/\n$/,"").split("\n");
  const at=rows.findIndex(l=>l.startsWith("+"));
  if(at<1||rows.length>200||rows.slice(0,at).some(l=>!l.startsWith("-")||l.startsWith("---"))||
    rows.slice(at).some(l=>!l.startsWith("+")||l.startsWith("+++")))return;
  const before=rows.slice(0,at).map(l=>l.slice(1)),after=rows.slice(at).map(l=>l.slice(1));
  if(!before.join("").trim()||before.join("\n")===after.join("\n"))return;
  return {path:scope[0],before,after};
}

export function prepare(dir:string,edit:NonNullable<ReturnType<typeof proposal>>){
  let file=dir;
  for(const part of edit.path.split("/")){
    file=join(file,part);
    if(lstatSync(file).isSymbolicLink())throw new PublicError("Cannot use a proposal through a link.");
  }
  const stat=lstatSync(file);
  if(!stat.isFile()||stat.size>4000000)throw new PublicError("Select one text file under 4 MB.");
  const raw=readFileSync(file),text=raw.toString(),newline=text.includes("\r\n")?"\r\n":"\n";
  if(!Buffer.from(text).equals(raw)||raw.includes(0))throw new PublicError("Expected a UTF-8 text file.");
  const lines=text.split(newline);
  const hits=lines.flatMap((line,i)=>line===edit.before[0]&&edit.before.every((x,j)=>lines[i+j]===x)?[i]:[]);
  if(hits.length!==1)throw new PublicError("The proposed replacement must match exactly once.");
  lines.splice(hits[0],edit.before.length,...edit.after);
  writeFileSync(file,lines.join(newline));
}

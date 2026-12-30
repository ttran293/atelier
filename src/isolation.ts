import {spawnSync} from "node:child_process";
import {mkdtempSync, rmSync} from "node:fs";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {PublicError} from "./core.js";

function git(cwd:string,args:string[],input?:Buffer) {
  const result = spawnSync("git",args,{cwd,input,windowsHide:true,maxBuffer:64*1024*1024});
  if (result.status !== 0) throw new PublicError("Git operation failed. Check the repository and patch conflicts.");
  return result.stdout;
}
export const head=(root:string)=>git(root,["rev-parse","HEAD"]).toString().trim();

function verifyBase(root:string,original:string) {
  if (Object.keys(process.env).some(key=>/^GIT_(DIR|WORK_TREE|INDEX_FILE|COMMON_DIR)$/i.test(key)))
    throw new PublicError("Unset Git directory and index overrides for isolation.");
  if (git(root,["rev-parse","--show-prefix"]).toString().trim() || head(root) !== original)
    throw new PublicError("The repository root or base commit changed.");
}
export function verify(root:string,original:string) {
  verifyBase(root,original);
  const changes=git(root,["status","--porcelain","--untracked-files=all","--",".",":(exclude).agentflow"]).toString();
  if(changes)throw new PublicError("Isolation requires a clean, unchanged Git repository root. Commit or stash local changes first. "+changes.split("\n").slice(0,3).join(" ").trim());
}
export function alreadyPresent(root:string,original:string,patch:Buffer) {
  const current=head(root);
  verifyBase(root,current);
  if(current!==original){
    verify(root,current);
    git(root,["merge-base","--is-ancestor",original,current]);
  }
  return patch.length>0 && git(root,["diff","--binary","--no-ext-diff","--no-textconv",original,
    "--",".",":(exclude).agentflow"]).equals(patch);
}
export function apply(root:string,original:string,patch:Buffer) {
  verify(root,original);
  if(!patch.length) return;
  git(root,["apply","--check","-"],patch);
  git(root,["apply","-"],patch);
}

export function applyAndCommit(root:string,original:string,patch:Buffer,message:string){
  verify(root,original);
  if(!patch.length||git(root,["diff","--cached","--name-only",original]).length)
    throw new PublicError("Commit requires a reviewed patch and an empty staging area.");
  git(root,["symbolic-ref","--quiet","HEAD"]);
  git(root,["var","GIT_AUTHOR_IDENT"]);
  git(root,["var","GIT_COMMITTER_IDENT"]);
  git(root,["apply","--index","--check","-"],patch);
  git(root,["apply","--index","-"],patch);
  try{
    verifyBase(root,original);
    const staged=git(root,["diff","--cached","--binary","--no-ext-diff","--no-textconv",original]);
    if(!staged.equals(patch))throw new PublicError("Staged patch changed.");
    git(root,["commit","-m",message]);
    return head(root);
  }catch{
    throw new PublicError("Patch applied but commit could not be confirmed. Inspect Git status and staged changes before continuing.");
  }
}

// Recreate a working directory from the approved base and the last complete stage.
export async function snapshot<T>(root:string,original:string,previous:Buffer,run:(directory:string)=>Promise<T>,reviewOnly=false,scope:string[]=[]) {
  const present=reviewOnly && alreadyPresent(root,original,previous);
  if(!present)verify(root,original);
  const dir = mkdtempSync(join(tmpdir(),"agentflow-run-"));
  try {
    git(root,["clone","--quiet","--no-hardlinks","--",root,dir]);
    if(present && head(dir)!==original)git(dir,["checkout","--quiet","--detach",original]);
    if (head(dir) !== original) throw new PublicError("Repository changed during setup.");
    if(previous.length) git(dir,["apply","-"],previous);
    const result = await run(dir);
    git(dir,["add","-A"]);
    const files=git(dir,["diff","--cached","--no-renames","--name-only","-z",original]).toString().split("\0").filter(Boolean);
    for(const file of files){
      if(/^\.(agentflow|git)(\/|$)/i.test(file)||scope.length&&!scope.some(p=>file===p||file.startsWith(p+"/")))
        throw new PublicError("Change outside allowed paths: "+file+". The patch was discarded.");
    }
    const patch = git(dir,["diff","--cached","--binary","--no-ext-diff","--no-textconv",original]);
    return {result,patch,files};
  } finally {
    rmSync(dir,{recursive:true,force:true,maxRetries:3});
  }
}

export async function isolated<T extends {status:string}>(run:(directory:string)=>Promise<T>) {
  const root=process.cwd(), original=head(root);
  const {result,patch}=await snapshot(root,original,Buffer.alloc(0),run);
  if(result.status==="accepted") apply(root,original,patch);
  return result;
}

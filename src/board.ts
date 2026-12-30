// Only count hunk content. Headers, renamed files and binary data are not line edits.
export function diffStats(patch:string){
  let files=0,added=0,removed=0,binary=false,hunk=false;
  for(const line of patch.split("\n")){
    if(line.startsWith("diff --git ")){files++;hunk=false;}
    else if(line.startsWith("@@ "))hunk=true;
    else if(line==="GIT binary patch")binary=true;
    else if(hunk&&line.startsWith("+"))added++;
    else if(hunk&&line.startsWith("-"))removed++;
  }
  return {files,added,removed,binary};
}

export function shortTitle(goal:string){
  const cleaned=goal.replace(/^@[\w-]+\s*/,"").replace(/^(?:please |can you |could you |i want (?:you )?to )+/i,"")
    .split(/[.!?](?:\s|$)|\n/)[0].trim()||goal.trim();
  const title=cleaned.charAt(0).toUpperCase()+cleaned.slice(1);
  return title.length>64?title.slice(0,64).replace(/\s+\S*$/,"")+"…":title;
}

import {DatabaseSync} from "node:sqlite";
import {existsSync,mkdirSync,readFileSync,readdirSync,realpathSync,writeFileSync,renameSync,statSync} from "node:fs";
import {join,relative,resolve,isAbsolute} from "node:path";
import {createHash,randomUUID} from "node:crypto";
import {config,PublicError} from "./core.js";
import {workspace,defaults as standard} from "./workspace.js";
import {head} from "./isolation.js";
import {defaults,type Specialist} from "./routing.js";

import {scan,score,type category,type Journey} from "./intelligence.js";
export type Note={persistent?:boolean;category?:typeof category.options[number];feature?:string;id:string;text:string;source:string;version:string;updated:string;pin:boolean};
export class Store {
  db:DatabaseSync;
  readonly dir:string;
  constructor(readonly root:string){
    this.dir=workspace(root);
    mkdirSync(this.dir,{recursive:true,mode:0o700});
    this.db=new DatabaseSync(join(this.dir,"agentflow.db"));
    this.db.exec("PRAGMA journal_mode=WAL; CREATE TABLE IF NOT EXISTS records(kind TEXT,key TEXT,value TEXT,PRIMARY KEY(kind,key))");
    if(!this.get("internal","imported")){
      const file=join(root,".agentflow","state","agentflow.db");
      this.db.exec("BEGIN IMMEDIATE");
      try{
        if(existsSync(file)){
          const old=new DatabaseSync(file,{readOnly:true});
          try{
            const put=this.db.prepare("INSERT OR IGNORE INTO records VALUES(?,?,?)");
            for(const row of old.prepare("SELECT kind,key,value FROM records").iterate())
              put.run(row.kind,row.key,row.value);
          }finally{old.close();}
        }
        this.put("internal","imported",true);
        this.db.exec("COMMIT");
      }catch(e){this.db.exec("ROLLBACK");this.db.close();throw e;}
    }
    if(!existsSync(this.file))writeFileSync(this.file,JSON.stringify(standard,null,2)+"\n",{flag:"wx",mode:0o600});
  }
  put(kind:string,key:string,value:unknown){
    this.db.prepare("INSERT OR REPLACE INTO records VALUES(?,?,?)").run(kind,key,JSON.stringify(value));
  }
  remove(kind:string,key:string){this.db.prepare("DELETE FROM records WHERE kind=? AND key=?").run(kind,key);}
  list<T>(kind:string):T[]{
    return this.db.prepare("SELECT value FROM records WHERE kind=? ORDER BY rowid DESC").all(kind).map(r=>JSON.parse(String(r.value)));
  }
  get<T>(kind:string,key:string):T|undefined{
    const row=this.db.prepare("SELECT value FROM records WHERE kind=? AND key=?").get(kind,key);
    return row?JSON.parse(String(row.value)):undefined;
  }
  agents(){return (this.get<Specialist[]>("settings","agents")??defaults).filter(a=>!/^product[_-]?owner$/i.test(a.name));}
  terminalRuns(){
    return [join(this.dir,"runs"),join(this.root,".agentflow","runs")].filter(dir=>existsSync(dir)).flatMap(dir=>readdirSync(dir).filter(f=>/^[a-f0-9-]{36}\.json$/.test(f)).flatMap(file=>{
      try{
        const {id,name,demo,updated,status,calls,tokens}=JSON.parse(readFileSync(join(dir,file),"utf8"));
        return [{id,name,demo,updated,status,calls,tokens}];
      }catch{return [];}
    })).sort((a,b)=>String(b.updated).localeCompare(String(a.updated)));
  }
  version(source:string){
    try{
      if(!source)return head(this.root);
      const file=realpathSync(resolve(this.root,source)), path=relative(this.root,file);
      if(isAbsolute(path)||path.startsWith("..")||/(^|[\\/])\./.test(path)||statSync(file).size>2000000)return "";
      return createHash("sha256").update(readFileSync(file)).digest("hex");
    }catch{return "";}
  }
  remember(text:string,source:string,pin:boolean,id=randomUUID() as string,category?:Note["category"],feature?:string,persistent=false){
    const version=this.version(source);
    if(source&&!version)throw new PublicError("Choose a project file under 2 MB outside hidden folders.");
    this.put("memory",id,{id,text,source,version,pin,category,feature,persistent:persistent&&!source,updated:new Date().toISOString()});
  }
  notes(){return this.list<Note>("memory").map(n=>({...n,stale:!n.persistent&&n.version!==this.version(n.source)}));}
  featureMap(){return this.get<ReturnType<typeof scan>>("settings","features");}
  refreshMap(){
    const map=scan(this.root,this.featureMap());
    this.put("settings","features",map);
    return map;
  }
  saveJourney(data:Omit<Journey,"id"|"versions"|"updated">&{id?:string}){
    const known=new Set(this.refreshMap().features.flatMap(f=>[...f.files,...f.tests]));
    if(data.files.some(p=>!known.has(p)))throw new PublicError("Select tracked files from the feature map.");
    const tickets=new Set(this.list<{ticket:string}>("summary").map(t=>t.ticket));
    if(data.tickets.some(t=>!tickets.has(t)))throw new PublicError("Choose ticket IDs from this project.");
    const versions=data.files.map(p=>this.version(p));
    if(versions.some(v=>!v))throw new PublicError("A linked source is missing or larger than 2 MB.");
    const id=data.id??randomUUID();
    this.put("journey",id,{...data,id,versions,updated:new Date().toISOString()});
  }
  journeys(){
    const known=new Set(this.featureMap()?.features.flatMap(f=>[...f.files,...f.tests]));
    return this.list<Journey>("journey").map(({versions,...j})=>({...j,
      stale:j.files.filter((p,i)=>!known.has(p)||versions[i]!==this.version(p))}));
  }
  matchJourneys(goal:string,owner:boolean){
    return this.journeys().filter(j=>!j.stale.length).map(j=>({j,n:4*score(goal,j.name)+score(goal,j.steps+" "+j.files.join(" "))}))
      .filter(x=>owner||x.n).sort((a,b)=>b.n-a.n).slice(0,2)
      .map(({j,n})=>({name:j.name,steps:j.steps,criteria:j.criteria,files:j.files,tickets:j.tickets,reason:n?"Matches the request or project priority":"Recent verified journey"}));
  }
  recall(goal:string,owner=false,linked:string[]=[]){
    return this.notes().filter(n=>!n.stale).map(n=>({n,score:(n.pin?1000:0)+(linked.includes(n.source)?100:0)+score(goal,n.text)+
      (n.feature?4*score(goal,n.feature):0)+(owner&&["Product","Design","Lesson","Decision"].includes(n.category??"")?2:0)}))
      .filter(x=>x.score).sort((a,b)=>b.score-a.score).slice(0,4)
      .map(({n})=>({source:[n.category,n.feature,n.source||"Project note"].filter(Boolean).join(" · "),reason:n.pin?"Pinned":linked.includes(n.source)?"Linked journey":score(goal,n.text+" "+(n.feature??""))?"Request match":"Product context",text:n.text.slice(0,1200)}));
  }
  get local(){return join(this.dir,"workflows.json");}
  get file(){
    const legacy=join(this.root,".agentflow","workflows.json");
    return existsSync(this.local)||!existsSync(legacy)?this.local:legacy;
  }
  flows(){return config.parse(JSON.parse(readFileSync(this.file,"utf8")));}
  saveFlows(raw:string,expected:string){
    const parsed=config.parse(JSON.parse(raw));
    if(!Object.keys(parsed).length)throw new PublicError("Keep at least one workflow.");
    if(readFileSync(this.file,"utf8")!==expected)throw new PublicError("Workflows changed on disk. Reload before saving.");
    const temp=this.local+"."+randomUUID();
    writeFileSync(temp,raw.trim()+"\n",{flag:"wx",mode:0o600});
    renameSync(temp,this.local);
  }
}

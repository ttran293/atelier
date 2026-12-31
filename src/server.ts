import {createServer,type ServerResponse} from "node:http";
import {existsSync,readFileSync,realpathSync,watch,type FSWatcher} from "node:fs";
import {basename,dirname,join} from "node:path";
import {randomUUID} from "node:crypto";
import {z} from "zod";
import {config,PublicError,type Provider} from "./core.js";
import {teamSettings} from "./team.js";
import {command,Manager} from "./manager.js";
import {scripts} from "./checks.js";
import {Store} from "./store.js";
import {profile,contract,metadata,readiness} from "./setup.js";
import {category,journey} from "./intelligence.js";
import {specialist,start} from "./routing.js";

const action=z.discriminatedUnion("type",[
  z.object({type:z.literal("journey"),journey}),
  z.object({type:z.literal("removeJourney"),id:z.uuid()}),
  z.object({type:z.literal("project"),path:z.string().trim().min(1)}),
  z.object({type:z.literal("start"),options:start}),
  z.object({type:z.literal("preview"),options:start}),
  z.object({type:z.literal("command"),command}),
  z.object({type:z.literal("team"),settings:teamSettings}),
  z.object({type:z.literal("agents"),agents:z.array(specialist).max(32)}),
  z.object({type:z.literal("flows"),raw:z.string(),expected:z.string()}),
  z.object({type:z.literal("map")}),
  z.object({type:z.literal("inspect")}),
  z.object({type:z.literal("profile"),profile}),
  z.object({type:z.literal("forecast"),id:z.uuid(),contract}),
  z.object({type:z.literal("note"),category:category.optional(),persistent:z.boolean().optional(),feature:z.string().trim().max(180).optional(),text:z.string().trim().min(1).max(6000),source:z.string().trim(),pin:z.boolean(),id:z.uuid().optional()}),
  z.object({type:z.literal("forget"),id:z.uuid()})
]);

export function serve(root=process.cwd(),provider?:Provider) {
  const clients=new Set<ServerResponse>(), projects=new Map<string,Manager>(), watchers:FSWatcher[]=[];
  const change=()=>{for(const client of clients)client.write("data: refresh\n\n");};
  let date=new Date().toDateString();
  const clock=setInterval(()=>{
    const next=new Date().toDateString();
    if(date!==next){date=next;change();}
  },60000).unref();
  function register(path:string,id:string=randomUUID()){
    const dir=realpathSync(path);
    for(const [key,m] of projects)if(m.store.root===dir)return key;
    if(!existsSync(join(dir,".git"))&&!existsSync(join(dir,".agentflow","workflows.json")))throw new PublicError("Select a Git repository root.");
    const s=new Store(dir);
    s.flows();
    const manager=new Manager(s,change,provider);
    projects.set(id,manager);
    const watcher=watch(dirname(s.file),(_event,file)=>{if(file==="workflows.json")change();});
    watcher.on("error",()=>watcher.close());watchers.push(watcher);
    return id;
  }
  register(root,"home");
  const home=projects.get("home")!.store;
  for(const {path,id} of home.list<{path:string;id:string}>("project")){
    try{register(path,id);}catch{/* Offline projects can be added again. */}
  }
  const assets=new Map([["/","index.html"],["/main.js","main.js"],["/style.css","style.css"]]);
  const server=createServer(async(req,res)=>{
    const host="127.0.0.1:"+req.socket.localPort;
    res.setHeader("Cache-Control","no-store");
    res.setHeader("Content-Security-Policy","default-src 'self'; img-src 'self' data:; frame-ancestors 'none'; object-src 'none'; base-uri 'none'");
    res.setHeader("X-Content-Type-Options","nosniff");
    res.setHeader("Cross-Origin-Resource-Policy","same-origin");
    const json=(code:number,data:unknown)=>{res.writeHead(code,{"Content-Type":"application/json"});res.end(JSON.stringify(data));};
    try{
      if(req.headers.host!==host)return json(403,{error:"Invalid host."});
      const url=new URL(req.url??"/","http://"+host);
      const file=assets.get(url.pathname);
      if(req.method==="GET"&&file){
        const body=readFileSync(new URL((file==="main.js"?"./":"../web/")+file,import.meta.url));
        res.setHeader("Content-Type",file.endsWith(".js")?"text/javascript":file.endsWith(".css")?"text/css":"text/html; charset=utf-8");
        return res.end(body);
      }
      if(req.method==="GET"&&url.pathname==="/events"&&
         (!req.headers.origin||req.headers.origin==="http://"+host)&&
         (!req.headers["sec-fetch-site"]||req.headers["sec-fetch-site"]==="same-origin")){
        res.writeHead(200,{"Content-Type":"text/event-stream","Connection":"keep-alive"});
        clients.add(res);res.on("close",()=>clients.delete(res));res.write("data: ready\n\n");return;
      }
      if(url.pathname!=="/api"||req.headers["x-agentflow"]!=="1")return json(403,{error:"Invalid request."});
      const key=url.searchParams.get("project")||"home",manager=projects.get(key);
      if(!manager)throw new PublicError("Project unavailable.");
      const s=manager.store;
      if(req.method==="POST"){
        if(req.headers.origin!=="http://"+host||req.headers["content-type"]!=="application/json")
          return json(403,{error:"Invalid origin."});
        const chunks:Buffer[]=[];let size=0;
        for await(const chunk of req){
          size+=chunk.length;
          if(size>12000000)return json(413,{error:"Request too large."});
          chunks.push(chunk);
        }
        const a=action.parse(JSON.parse(Buffer.concat(chunks).toString()));
        switch(a.type){
          case "project":{
            const id=register(a.path);
            const project=projects.get(id)!.store;
            if(!project.get("settings","health")){
              project.put("settings","health",metadata(project.root));
              try{project.refreshMap();}catch{/* Setup remains available without Git indexing. */}
            }
            if(id!=="home")home.put("project",id,{id,path:projects.get(id)!.store.root});
            change();return json(200,{project:id});
          }
          case "preview":return json(200,manager.preview(a.options));
          case "start":return json(200,{id:manager.start(a.options)});
          case "command":manager.act(a.command);break;
          case "team":manager.configure(a.settings);break;
          case "agents":{
            const names=a.agents.map(x=>x.name.toLowerCase());
            if(new Set(names).size!==names.length||names.some(n=>["manager","team","reviewer","developer","assistant","analyst","checks","you","productowner","product-owner","product_owner"].includes(n)))
              throw new PublicError("Use unique specialist names outside the built-in team.");
            s.put("settings","agents",a.agents);break;
          }
          case "flows":s.saveFlows(a.raw,a.expected);break;
          case "forecast":return json(200,manager.forecast(a.id,a.contract));
          case "profile":s.put("settings","profile",a.profile);break;
          case "inspect":s.put("settings","health",await readiness(s.root));break;
          case "journey":s.saveJourney(a.journey);break;
          case "removeJourney":s.remove("journey",a.id);break;
          case "map":s.refreshMap();break;
          case "note":s.remember(a.text,a.source,a.pin,a.id,a.category,a.feature,a.persistent);break;
          case "forget":s.remove("memory",a.id);break;
        }
        change();return json(200,{ok:true});
      }
      if(req.method!=="GET")return json(405,{error:"Method not allowed."});
      const id=url.searchParams.get("task");
      return json(200,{projects:[...projects].map(([id,m])=>({id,name:basename(m.store.root),path:m.store.root,active:m.active.size})),
        team:manager.team(),scripts:scripts(s.root),agents:s.agents(),flows:s.flows(),raw:readFileSync(s.file,"utf8"),profile:s.get("settings","profile"),health:s.get("settings","health"),journeys:s.journeys(),featureMap:s.featureMap(),notes:s.notes(),history:manager.summaries(),terminal:s.terminalRuns(),
        task:id?manager.detail(id):null});
    }catch(e){
      return json(400,{error:e instanceof PublicError?e.message:e instanceof z.ZodError?
        "Check "+e.issues[0].path.join(".")+" — "+e.issues[0].message:"Check the project path and JSON configuration."});
    }
  });
  server.once("close",()=>{
    clearInterval(clock);
    for(const w of watchers)w.close();
    for(const m of projects.values())if(!m.active.size)m.store.db.close();
  });
  return server;
}

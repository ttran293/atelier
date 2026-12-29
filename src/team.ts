import {z} from "zod";


export const priority=z.enum(["high","normal","low"]);
export const teamSettings=z.object({
  dailyTokens:z.number().int().positive().optional(),
  capacity:z.record(z.string().min(1).max(80),z.number().int().min(1).max(8))
}).strict();
export type TeamSettings=z.infer<typeof teamSettings>;
export function slots(team:TeamSettings,name:string){
  return Object.hasOwn(team.capacity,name)?team.capacity[name]:name==="Developer"?2:1;
}
export function overlaps(a:string[]=[],b:string[]=[]){
  const paths=(list:string[])=>list.map(p=>p.toLowerCase()+"/");
  const right=paths(b);
  return !a.length||!b.length||paths(a).some(p=>right.some(q=>q.startsWith(p)||p.startsWith(q)));
}
export function day(time:string){
  const d=new Date(time);
  return [d.getFullYear(),d.getMonth()+1,d.getDate()].join("-");
}
export const success=["accepted","applied","answered","planned"];
export const rank=(p?:string)=>p==="high"?0:p==="low"?2:1;

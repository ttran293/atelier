import {z} from "zod";
import {PublicError} from "./core.js";

export const attachments=z.array(z.object({
  name:z.string().trim().min(1).max(180),
  caption:z.string().max(500).optional(),
  type:z.enum(["image/png","image/jpeg","image/webp","text/plain"]),
  data:z.string().min(1).max(5600000)
}).strict()).max(6);
export type Attachment=z.infer<typeof attachments>[number];

export function validateFiles(files:Attachment[]){
  let size=0;
  if(files.length>6)throw new PublicError("Attach up to six files per task.");
  for(const f of files){
    const b=Buffer.from(f.data,"base64");
    size+=b.length;
    if(!b.length||b.toString("base64")!==f.data||b.length>4000000||size>8000000)
      throw new PublicError("Use valid files up to 4 MB each and 8 MB total.");
    const valid=f.type==="image/png"?b.subarray(0,8).toString("hex")==="89504e470d0a1a0a":
      f.type==="image/jpeg"?b[0]===255&&b[1]===216&&b[2]===255:
      f.type==="image/webp"?b.toString("ascii",0,4)==="RIFF"&&b.toString("ascii",8,12)==="WEBP":
      b.length<=32000&&!b.includes(0)&&Buffer.from(b.toString()).equals(b);
    if(!valid)throw new PublicError("Use PNG, JPEG, WebP or UTF-8 text up to 32 KB.");
  }
}

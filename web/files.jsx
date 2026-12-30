import React,{useState,useRef} from 'react'
import {Paperclip,X} from 'lucide-react'

function read(file){
  return new Promise((resolve,reject)=>{
    const reader=new FileReader()
    reader.onerror=()=>reject(Error('Could not read file.'))
    reader.onload=()=>resolve(reader.result.split(',')[1])
    reader.readAsDataURL(file)
  })
}
export function Gallery({files=[],change}){
  const [zoom,show]=useState(null)
  const dialog=useRef(null)
  return files.length?<div className="gallery">
    {files.map((f,i)=><div className="attachment" key={i}>
      <button type="button" title={f.name} onClick={()=>{show(f);dialog.current.showModal()}}>
        {f.type.startsWith('image/')&&<img alt="" src={'data:'+f.type+';base64,'+f.data}/>}
        <span>{f.name}</span>
      </button>
      {change?<><button aria-label={'Remove '+f.name} onClick={()=>change(files.filter((_,j)=>i!==j))}><X/></button>
        <input placeholder="Caption (optional)" maxLength={500} aria-label={'Caption for '+f.name} value={f.caption||''} onChange={e=>change(files.map((item,j)=>i===j?{...item,caption:e.target.value}:item))}/></>:<small>{f.caption}</small>}
    </div>)}
    <dialog ref={dialog} onClose={()=>show(null)}>
      <button className="right" onClick={()=>dialog.current.close()}>Close</button>
      {zoom&&(zoom.type.startsWith('image/')?<img alt={zoom.name} src={'data:'+zoom.type+';base64,'+zoom.data}/>:<pre>{new TextDecoder().decode(Uint8Array.from(atob(zoom.data),c=>c.charCodeAt(0)))}</pre>)}
      <p>{zoom?.caption||zoom?.name}</p>
    </dialog>
  </div>:null
}

export function Attach({files=[],change,children,pending,existing=[],tools}){
  const picker=useRef(null),[error,warn]=useState(''),[loading,setLoading]=useState(false)
  async function add(list){
    if(!list.length||loading)return
    warn('');setLoading(true);pending(true)
    try{
      if(existing.length+files.length+list.length>6)throw Error('Up to six attachments per task.')
      let size=[...files,...existing].reduce((n,f)=>n+atob(f.data).length,0)
      const items=[]
      for(const file of list){
        const type=/^image\/(png|jpeg|webp)$/.test(file.type)?file.type:/\.(txt|md|json|csv|log|css|ts|tsx|jsx|js|html)$/i.test(file.name)?'text/plain':''
        if(!type)throw Error('Choose PNG, JPEG, WebP or a text file.')
        size+=file.size
        if(!file.size||file.size>4000000||size>8000000)throw Error('Use nonempty files up to 4 MB each and 8 MB total.')
        if(type==='text/plain'&&file.size>32000)throw Error('Text files must be under 32 KB.')
        if(type!=='text/plain'){const bitmap=await createImageBitmap(file);bitmap.close()}
        items.push({name:file.name.slice(0,180),type,data:await read(file)})
      }
      change([...files,...items])
    }catch(e){warn(e.message)}
    finally{setLoading(false);pending(false)}
  }
  return <div className="drop" onPaste={e=>{if(e.clipboardData.files.length){e.preventDefault();add([...e.clipboardData.files])}}}
    onDragOver={e=>e.preventDefault()} onDrop={e=>{e.preventDefault();add([...e.dataTransfer.files])}}>
    {children}
    <Gallery files={files} change={change}/>
    <input hidden type="file" ref={picker} multiple accept="image/png,image/jpeg,image/webp,.txt,.md,.csv,.json,.log,.css,.ts,.tsx,.jsx,.js,.html" onChange={e=>{add([...e.target.files]);e.target.value=''}}/>
    <div className="wrap attachTools"><button disabled={loading} className="link attach" onClick={()=>picker.current.click()}><Paperclip/>{loading?'Reading…':'Attach'} {!tools&&<small>or paste a screenshot</small>}</button>{tools}</div>
    {!!files.length&&<small>Live agents receive these files. Remove any secrets first.</small>}
    {error&&<p role="alert" className="alert">{error}</p>}
  </div>
}

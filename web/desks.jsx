import React from 'react'

// Draw in shared desk coordinates so the equipment and chair line up across roles.
const ink='#343c3a',paper='#fffdf6'
function Screen({x,y,angle=0,code=false}){
  return <g transform={`translate(${x} ${y}) rotate(${angle})`}>
    <rect x="-7" y="6" width="14" height="6" rx="1" fill="#999b8e"/>
    <rect x="-17" y="-10" width="34" height="21" rx="2" fill={ink}/>
    <rect x="-15" y="-8" width="30" height="16" rx="1" stroke="none" fill="#526560"/>
    {code?<path stroke="#bfe2cf" strokeWidth="1.5" d="M-12 -5h9m-6 3h14M-9 1h6m2 0h6m-17 3h9"/>:
      <path fill="#cee3d6" stroke="none" d="M-12 -5h6v10h-6zM-3 -5h6v6h-6zM6 -5h6v8H6z"/>}
  </g>
}
function Note({x,y,angle=0}){
  return <g transform={`translate(${x} ${y}) rotate(${angle})`}>
    <rect width="16" height="21" fill={paper}/>
    <path d="M3 5h9M3 9h10m-10 4h7" stroke="#77817a"/>
  </g>
}
function Operator({kind}){
  const [shirt,hair]=({plan:['#7695a5','#935435'],execute:['#558778','#343537'],review:['#a28da5','#544134'],out:['#327666','#694938']})[kind]||['#a59a78','#564a40']
  return <g>
    <rect x="36" y="47" width="32" height="25" rx="8" fill="#8b918a"/>
    <path d="M40 60Q32 56 31 44L37 42 43 49H61L68 42 74 45Q71 57 65 60Z" fill={shirt}/>
    <path d="M31 45q-2-6 2-7l6 1-2 6zM68 43l2-5q5-2 5 4l-2 4z" fill="#e7af88"/>
    <circle cx="52" cy="50" r="11" fill={hair}/>
    <path d="M45 45q4-5 10-3" stroke="#fff" opacity=".26" strokeWidth="2" fill="none"/>
    {kind==='execute'&&<path d="M41 54v-6a11 11 0 0 1 22 0v6M40 49v5m24-5v5" stroke="#202827" strokeWidth="3" fill="none"/>}
    {kind==='plan'&&<circle cx="54" cy="56" r="5" fill={hair}/>}
    <rect x="38" y="60" width="28" height="9" rx="4" fill={shirt}/>
  </g>
}
function Rack(){
  return <g>
    <path d="M25 17H16Q10 17 10 24V44Q10 52 24 52M77 35h10q6 0 6 7v8q0 6-16 6" fill="none" strokeWidth="2"/>
    <rect x="21" y="10" width="62" height="53" rx="3" fill="#959e96"/>
    {[15,30,45].map(y=><g key={y} transform={'translate(26 '+y+')'}>
      <rect width="52" height="12" rx="1" fill="#465452"/>
      <path stroke="#abb8ae" d="M5 3v6m4-6v6m4-6v6m4-6v6m4-6v6m4-6v6"/>
      <circle cx="39" cy="6" r="2" fill="#a9e8bd"/><circle cx="46" cy="6" r="2" fill="#eed09c"/>
    </g>)}
  </g>
}
export function Desk({kind,active}){
  return <svg className="workstation" aria-hidden="true" viewBox="0 0 104 78" stroke={ink} strokeWidth="1.35" strokeLinejoin="round" strokeLinecap="round">
    {kind==='checks'?<Rack/>:<>
      <rect x="7" y="10" width="90" height="44" rx="3" fill="#baa389"/>
      <rect x="7" y="7" width="90" height="44" rx="3" fill="#ecdcc2"/>
      <path d="M10 15h20m46 31h13M12 41h7M75 12h15" stroke="#cfbca1"/>
      {kind==='execute'?<><Screen x={33} y={18} angle={-6} code/><Screen x={71} y={18} angle={6} code/></>:
      kind==='product'?<><Note x={14} y={13} angle={-6}/><rect x="36" y="10" width="33" height="19" rx="2" fill={paper}/>
        <path d="M41 15h22M41 20h12" stroke="#9e9684"/><path fill="#f5ce73" d="M54 18h11v9H54z"/><path fill="#9ccfc3" d="M40 18h10v9H40z"/></>:
      kind==='review'?<><Screen x={35} y={18} code/><Note x={64} y={10} angle={7}/><circle cx="75" cy="24" r="7" fill="#d5ece8" fillOpacity=".75"/><path d="M80 29l7 7" strokeWidth="3"/></>:
      kind==='out'?<><Note x={20} y={14} angle={-9}/><Note x={39} y={11} angle={4}/><path stroke="#a77530" strokeWidth="3" d="M61 28l5-15"/></>:
      <><Screen x={52} y={17}/><Note x={13} y={15} angle={-8}/></>}
      {kind!=='out'&&<><rect x="35" y="32" width="30" height="9" rx="1" fill={paper}/><path d="M38 35h24M38 38h24" stroke="#999f99" strokeDasharray="1 2"/><rect x="69" y="34" width="6" height="9" rx="3" fill={paper}/></>}
      {kind!=='execute'&&kind!=='review'&&!active&&<g><circle cx="88" cy="21" r="3" fill="none"/><circle cx="82" cy="21" r="6" fill={paper}/><circle cx="82" cy="21" r="3.5" fill="#75523b" stroke="none"/></g>}
      <Operator kind={kind}/>
    </>}
    {active&&<g transform="translate(72 11) rotate(-8)">
      <path d="M0 0h10l3 3h14v18H0Z" fill="#db9b45"/>
      <path d="M3 4h21v13H3Z" fill={paper}/>
      <path d="M0 8h28l-2 14H-1Z" fill="#ffca62"/>
      <path d="M4 12h8" stroke={paper} strokeWidth="2"/>
    </g>}
  </svg>
}

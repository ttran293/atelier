import {useState} from 'react'

export function usePreference(key,initial){
  const [value,set]=useState(()=>{
    try{return localStorage.getItem('agentflow.'+key)??initial}
    catch{return initial}
  })
  return [value,next=>{
    set(next)
    try{localStorage.setItem('agentflow.'+key,next)}catch{/* Session only */}
  }]
}

import React from 'react'
import Markdown from 'react-markdown'
import gfm from 'remark-gfm'

const components={
  a({href,children}){
    if(/^https?:\/\//i.test(href||''))return <a href={href} rel="noopener noreferrer" target="_blank">{children}</a>
    // Repository references are labels, never dashboard navigation targets.
    return <code className="reference" title={href}>{children}</code>
  },
  img({alt}){return alt?<span>{alt}</span>:null},
  table({children}){return <div className="table-scroll"><table>{children}</table></div>},
  h1:({children})=><h3>{children}</h3>,
  h2:({children})=><h3>{children}</h3>
}
export function Message({children}){
  const body=String(children??'')
  const text=body.includes('```')?body:body.replace(/(^|\n)([.#][\w-]+[^\n{}]*\{\r?\n\s+[\w-]+:\s[^\n]+;[\s\S]*\})\s*$/, '$1\n```css\n$2\n```')
  return <div className="prose"><Markdown skipHtml remarkPlugins={[gfm]} components={components}>{text}</Markdown></div>
}

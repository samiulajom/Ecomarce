import { Fragment } from 'react'
import { mediaUrl } from '../model'

function formattedLine(line:string) {
 return line.split(/(\*\*[^*]+\*\*|_[^_]+_|\[[^\]]+\]\([^)]+\))/g).map((part,index)=>{
  if(part.startsWith('**')&&part.endsWith('**')&&part.length>4)return <strong key={index}>{part.slice(2,-2)}</strong>
  if(part.startsWith('_')&&part.endsWith('_')&&part.length>2)return <em key={index}>{part.slice(1,-1)}</em>
  const link=part.match(/^\[([^\]]+)\]\(([^)]+)\)$/)
  const href=link&&mediaUrl(link[2])
  return href?<a key={index} href={href}>{link![1]}</a>:part
 })
}

export function ProductDescription({value,formatted}:{value:string;formatted:boolean}) {
 if(!formatted)return <p className="product-description-plain">{value}</p>
 const blocks=value.trim().split(/\n\s*\n/)
 return <div className="product-description">{blocks.map((block,index)=>{
  const lines=block.split('\n')
  if(lines.every(line=>line.startsWith('- ')))return <ul key={index}>{lines.map((line,at)=><li key={at}>{formattedLine(line.slice(2))}</li>)}</ul>
  if(lines.length===1&&block.startsWith('## '))return <h3 key={index}>{formattedLine(block.slice(3))}</h3>
  return <p key={index}>{lines.map((line,at)=><Fragment key={at}>{at>0&&<br/>}{formattedLine(line)}</Fragment>)}</p>
 })}</div>
}


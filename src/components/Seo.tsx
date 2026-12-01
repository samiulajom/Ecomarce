import { useEffect } from 'react'
import { useLocation } from 'react-router-dom'
import { origin } from '../model'
export function Seo({title,description='Shop honey, dates, nuts, spices and everyday Bangladeshi pantry essentials at DeshiHaat.',image='/images/pantry.jpg',schema,noIndex=false,noFollow=false}:{title:string;description?:string;image?:string;schema?:object;noIndex?:boolean;noFollow?:boolean}) {
 const {pathname}=useLocation()
 useEffect(()=>{
  document.head.querySelectorAll('[data-static-seo]').forEach(node=>node.remove())
  const canonical=origin+pathname
  const pageTitle=title==='DeshiHaat'?'DeshiHaat | The goodness of home':title+' | DeshiHaat'
  document.title=pageTitle
  const nodes:HTMLElement[]=[]
  const meta=(key:string,content:string,attr='name')=>{
   const selector='meta['+attr+'="'+key+'"]'
   const previous=document.head.querySelector<HTMLMetaElement>(selector)
   if(previous){previous.content=content;return}
   const node=document.createElement('meta');node.setAttribute(attr,key);node.content=content;document.head.append(node);nodes.push(node)
  }
  meta('description',description);meta('robots',(noIndex?'noindex':'index')+', '+(noFollow?'nofollow':'follow'))
  meta('og:title',pageTitle,'property');meta('og:description',description,'property');meta('og:url',canonical,'property');meta('og:image',new URL(image,origin).href,'property')
  const link=document.createElement('link');link.rel='canonical';link.href=canonical;document.head.append(link);nodes.push(link)
  const entries=[{'@type':'Organization',name:'DeshiHaat',url:origin},...(pathname==='/'?[]:[{'@type':'BreadcrumbList',itemListElement:[{'@type':'ListItem',position:1,name:'Home',item:origin},{'@type':'ListItem',position:2,name:title,item:canonical}]}]),...(schema?[schema]:[])]
  const ld=document.createElement('script');ld.type='application/ld+json';ld.textContent=JSON.stringify({'@context':'https://schema.org','@graph':entries});document.head.append(ld);nodes.push(ld)
  return ()=>nodes.forEach(node=>node.remove())
 },[title,description,image,pathname,schema,noIndex,noFollow])
 return null
}


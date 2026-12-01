import { readFile,writeFile,mkdir } from 'node:fs/promises'
import { loadEnv } from 'vite'
import { products,categories } from '../src/catalog.ts'
import { plainProductDescription } from '../src/model.ts'

const env={...loadEnv('production',process.cwd(),'VITE_'),...process.env}
const origin=(env.VITE_SITE_URL??'').replace(/\/$/,'')
const api=env.VITE_SUPABASE_URL?.trim().replace(/\/$/,'')
const key=env.VITE_SUPABASE_ANON_KEY?.trim()
const escape=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))
const routes=[['/','DeshiHaat | The goodness of home'],['/shop','Shop'],['/categories','Categories'],['/offers','Offers'],['/best-sellers','Best Sellers'],['/new-arrivals','New Arrivals'],['/about','About DeshiHaat'],['/contact','Contact']]
async function catalog(table,fields,fallback,optionalField){
 if(!api||!key)return fallback
 const rows=[]
 for(let offset=0;;offset+=500){
  const url=new URL(api+'/rest/v1/'+table);url.searchParams.set('select',optionalField?fields+','+optionalField:fields);url.searchParams.set('order','id');url.searchParams.set('limit','500');url.searchParams.set('offset',String(offset))
  if(table==='categories')url.searchParams.set('active','eq.true')
  const res=await fetch(url,{headers:{apikey:key},signal:AbortSignal.timeout(10000)})
  if(!res.ok){
   const error=await res.json().catch(()=>null)
   if(optionalField&&['42703','PGRST204'].includes(error?.code)&&error.message?.includes(optionalField))
    return catalog(table,fields,fallback)
   throw new Error('Unable to generate sitemap from '+table+' (HTTP '+res.status+').')
  }
  const page=await res.json()
  rows.push(...page)
  if(page.length<500)return rows
 }
}
if(origin){
 const [p,c]=await Promise.all([catalog('catalog_products','slug,name,sku,description,seo_title,seo_description,short_description,image,price,sale_price,stock,variants,rating,review_count',products,'description_format'),catalog('categories','slug,name,description,seo_title,seo_description,image',categories)])
 for(const item of p){if(item.description_format==='formatted')item.description=plainProductDescription(item.description)}
 routes.push(...c.map(x=>['/category/'+x.slug,x.seo_title||x.name,x.seo_description||x.description,x.image]),...p.map(x=>['/product/'+x.slug,x.seo_title||x.name,x.seo_description||x.short_description,x.image,x]))
}
const index=await readFile('dist/index.html','utf8')
const defaultDescription='Shop honey, dates, nuts, spices and everyday Bangladeshi pantry essentials at DeshiHaat.'
for(const [route,title,desc=defaultDescription,image='/images/pantry.jpg',product] of routes){
 if(!origin)break
 const href=origin+route
 let imageUrl=origin+'/images/pantry.jpg'
 try {
  const url=new URL(image||'/images/pantry.jpg',origin)
  if(['https:','http:'].includes(url.protocol))imageUrl=url.href
 }catch{ /* Keep the storefront image if the catalog URL is invalid. */ }
 const pageTitle=route==='/'?title:title+' | DeshiHaat'
 const head='<link rel="canonical" href="'+escape(href)+'" data-static-seo><meta property="og:title" content="'+escape(pageTitle)+'" data-static-seo><meta property="og:description" content="'+escape(desc)+'" data-static-seo><meta property="og:url" content="'+escape(href)+'" data-static-seo><meta property="og:image" content="'+escape(imageUrl)+'" data-static-seo>'
 const graph=[{'@type':'Organization',name:'DeshiHaat',url:origin}]
 if(route!=='/')graph.push({'@type':'BreadcrumbList',itemListElement:[{'@type':'ListItem',position:1,name:'Home',item:origin},{'@type':'ListItem',position:2,name:title,item:href}]})
 if(product){
  const price=product.variants?.length?Math.min(...product.variants.map(v=>v.price)):product.sale_price??product.price
  graph.push({'@type':'Product',name:product.name,sku:product.sku,description:product.description||desc,image:[imageUrl],
   offers:{'@type':'Offer',priceCurrency:'BDT',price,availability:'https://schema.org/'+(product.stock?'InStock':'OutOfStock'),url:href},
   ...(product.review_count>0?{aggregateRating:{'@type':'AggregateRating',ratingValue:product.rating,reviewCount:product.review_count}}:{})})
 }
 const schema='<script type="application/ld+json" data-static-seo>'+JSON.stringify({'@context':'https://schema.org','@graph':graph}).replaceAll('<','\u003c')+'</script>'
 const html=index.replace(/<title>.*?<\/title>/,()=>'<title>'+escape(pageTitle)+'</title>').replace(/<meta name="description" content="[^"]*"\s*\/>/,()=>'<meta name="description" content="'+escape(desc)+'">').replace('</head>',head+schema+'</head>')
 const dir=new URL('../dist'+route.replace(/\/$/,'')+'/',import.meta.url)
 await mkdir(dir,{recursive:true});await writeFile(new URL('index.html',dir),html)
}
const robots=origin&&api&&key?'User-agent: *\nAllow: /\nDisallow: /admin\nDisallow: /checkout\nDisallow: /account\nSitemap: '+origin+'/sitemap.xml\n':'User-agent: *\nDisallow: /\n'
await writeFile('dist/robots.txt',robots)
if(origin)await writeFile('dist/sitemap.xml','<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">'+routes.map(([route])=>'<url><loc>'+escape(origin+route)+'</loc></url>').join('')+'</urlset>\n')


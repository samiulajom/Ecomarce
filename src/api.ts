import { createClient } from '@supabase/supabase-js'
import { useQuery } from '@tanstack/react-query'
import * as demo from './catalog'
import { categoryIds, discountOf, normalize, priceOf, searchMatch } from './model'
import type { Banner, Brand, Category, Product, Zone } from './model'

const url=import.meta.env.VITE_SUPABASE_URL?.trim()
const key=import.meta.env.VITE_SUPABASE_ANON_KEY?.trim()
export const supabase = url && key ? createClient(url,key) : null
export function backend() {
 if (!supabase) throw new Error('Connect a Supabase project to use this feature.')
 return supabase
}
export async function result<T>(request:{data?:unknown;error:{message:string}|null}|PromiseLike<{data?:unknown;error:{message:string}|null}>):Promise<T> {
 const {data,error}=await request
 if(error) throw new Error(error.message)
 return data as T
}
type SchemaError={message:string;code?:string}
export function missingColumn(error:SchemaError|null,column:string) {
 return !!error&&['42703','PGRST204'].includes(error.code??'')&&error.message.includes(column)
}
function missingFunction(error:SchemaError|null,name:string) {
 return !!error&&['PGRST202','42883'].includes(error.code??'')&&error.message.includes(name)
}
export const message = (error:unknown) => error instanceof Error ? error.message : 'Something went wrong. Please try again.'
export async function uploadImage(file:File,bucket='catalog',owner='catalog') {
 if (!['image/jpeg','image/png','image/webp','image/avif'].includes(file.type) || file.size>5*1024*1024) throw new Error('Select a JPEG, PNG, AVIF or WebP image up to 5 MB.')
 const path=owner+'/'+crypto.randomUUID()+'.'+file.type.split('/')[1]
 const b=backend().storage.from(bucket)
 await result(b.upload(path,file,{cacheControl:'31536000',contentType:file.type}))
 return bucket==='catalog' ? b.getPublicUrl(path).data.publicUrl : path
}
export async function uploadProductMedia(file:File) {
 const extension=file.name.split('.').at(-1)?.toLowerCase()
 if(extension==='glb'||file.type==='video/mp4'||file.type==='video/webm'){
  if(!file.size||file.size>50*1024*1024)throw new Error('Choose a video or GLB model up to 50 MB.')
  const type=extension==='glb'?'model/gltf-binary':file.type
  const path='catalog/'+crypto.randomUUID()+'.'+(extension==='glb'?'glb':file.type.split('/')[1])
  const bucket=backend().storage.from('catalog')
  await result(bucket.upload(path,file,{cacheControl:'31536000',contentType:type}))
  return {url:bucket.getPublicUrl(path).data.publicUrl,type:extension==='glb'?'model' as const:'video' as const,alt:''}
 }
 return {url:await uploadImage(file),type:'image' as const,alt:''}
}
export function useCategories() {
 return useQuery({queryKey:['categories'],queryFn:()=>supabase?result<Category[]>(supabase.from('categories').select('*').eq('active',true).order('sort_order').order('name')):demo.categories})
}
export function useBrands() {
 return useQuery({queryKey:['brands'],queryFn:()=>supabase?result<Brand[]>(supabase.from('brands').select('id,name,slug').eq('active',true).order('name')):demo.brands})
}
export function useBanners() {
 const now=new Date().toISOString()
 return useQuery({queryKey:['banners'],queryFn:()=>supabase?result<Banner[]>(supabase.from('banners').select('*').eq('active',true).or('starts_at.is.null,starts_at.lte.'+now).or('ends_at.is.null,ends_at.gt.'+now).order('sort_order')):demo.banners,refetchInterval:60000})
}
export function useZones() {
 return useQuery({queryKey:['delivery-zones'],queryFn:()=>supabase?result<Zone[]>(supabase.from('delivery_zones').select('*').eq('active',true)):demo.zones})
}
type Settings={announcement:string;payments:string[];flash_ends_at?:string}
export function useSettings() {
 return useQuery({queryKey:['storefront-settings'],queryFn:()=>supabase?result<Settings|null>(supabase.from('storefront_settings').select('*').maybeSingle()):{announcement:'Free delivery in Dhaka on orders over ৳2,000',payments:['cod']} as Settings})
}
export const sortOptions=[
 ['newest','Newest'],['popular','Popular'],['selling','Best selling'],['price-up','Price low to high'],['price-down','Price high to low'],['rating','Highest rated'],['discount','Biggest discount']
] as const
const sortFields:Record<string,[string,boolean,(a:Product,b:Product)=>number]> = {
 newest:['created_at',false,(a,b)=>b.created_at.localeCompare(a.created_at)],
 popular:['review_count',false,(a,b)=>b.review_count-a.review_count],
 selling:['sold',false,(a,b)=>b.sold-a.sold],
 'price-up':['current_price',true,(a,b)=>priceOf(a)-priceOf(b)],
 'price-down':['current_price',false,(a,b)=>priceOf(b)-priceOf(a)],
 rating:['rating',false,(a,b)=>b.rating-a.rating],
 discount:['discount',false,(a,b)=>discountOf(b)-discountOf(a)]
}
type Listing = {q?:string; category?:string; brand?:string; min?:number; max?:number; rating?:number; discount?:number; stock?:string; sort?:string; page?:number; limit?:number; feature?:'flash_sale'|'featured'|'best_seller'|'new_arrival'; deals?:boolean}
export function useProducts(filters:Listing={}, enabled=true) {
 const categories=useCategories()
 return useQuery({queryKey:['products',filters], enabled:enabled&&(!filters.category||categories.isSuccess),queryFn:()=>getProducts(filters,categories.data??[])})
}
async function getProducts(f:Listing,categories:Category[]) {
 const size=f.limit??12, start=((f.page??1)-1)*size
 const [sort,ascending,compare]=sortFields[f.sort??'newest']??sortFields.newest
 const ids=f.category?[...categoryIds(categories,f.category)]:[]
 if (!supabase) {
  const found=demo.products.filter(p=>
   (!f.q||searchMatch(p,f.q,demo.categories,demo.brands))&&(!ids.length||ids.includes(p.category_id??'')||p.collection_ids?.some(id=>ids.includes(id)))&&
   (!f.brand||p.brand_id===f.brand)&&(!f.feature||p[f.feature])&&(!f.deals||discountOf(p)>0)&&
   (f.min==null||priceOf(p)>=f.min)&&(f.max==null||priceOf(p)<=f.max)&&(!f.rating||p.rating>=f.rating)&&
   (!f.discount||discountOf(p)>=f.discount)&&(!f.stock||(p.stock>0)===(f.stock==='in'))
  ).sort((a,b)=>compare(a,b)||a.id.localeCompare(b.id))
  return {items:found.slice(start,start+size),count:found.length}
 }
 const words=f.q?normalize(f.q).slice(0,100).match(/[\p{L}\p{N}\p{M}]+/gu)??[]:[]
 if(f.q&&!words.length)return {items:[],count:0}
 const db=supabase
 function list(collectionFilter:'smart'|'manual'|'legacy') {
  // The public view is a stable read surface. Optional product fields depend on the database version.
  let query=db.from('catalog_products').select('*',{count:'exact'})
  for(const word of words.slice(0,8))query=query.ilike('search_text','%'+word+'%')
  if(ids.length){
   if(collectionFilter==='smart')query=query.overlaps('effective_collection_ids',ids)
   else if(collectionFilter==='manual')query=query.or('category_id.in.('+ids.join(',')+'),collection_ids.ov.{'+ids.join(',')+'}')
   else query=query.in('category_id',ids)
  }
  if (f.brand) query=query.eq('brand_id',f.brand)
  if (f.feature) query=query.eq(f.feature,true)
  if (f.deals) query=query.gt('discount',0)
  if (f.min!=null) query=query.gte('current_price',f.min)
  if (f.max!=null) query=query.lte('current_price',f.max)
  if (f.rating) query=query.gte('rating',f.rating)
  if (f.discount) query=query.gte('discount',f.discount)
  if (f.stock==='in') query=query.gt('stock',0)
  if (f.stock==='out') query=query.eq('stock',0)
  return query.order(sort,{ascending}).order('id').range(start,start+size-1)
 }
 let response=await list('smart')
 if(ids.length&&missingColumn(response.error,'effective_collection_ids'))response=await list('manual')
 if(ids.length&&missingColumn(response.error,'collection_ids'))response=await list('legacy')
 const {data,count,error}=response
 if (error) throw new Error(error.message)
 return {items:(data??[]) as Product[],count:count??0}
}
export function useProduct(slug:string) {
 return useQuery({queryKey:['product',slug],queryFn:async()=>{
  if(!supabase)return demo.products.find(p=>p.slug===slug)??null
  const response=await supabase.rpc('product_by_slug',{product_slug:slug}).maybeSingle()
  return result<Product|null>(missingFunction(response.error,'product_by_slug')
   ?supabase.from('catalog_products').select('*').eq('slug',slug).maybeSingle():response)
 },enabled:!!slug})
}
export function useProductIds(ids:string[]) {
 const unique=[...new Set(ids)].sort()
 return useQuery({queryKey:['products','ids',unique],queryFn:async()=>{
  if(!supabase)return demo.products.filter(p=>unique.includes(p.id))
  const response=await supabase.rpc('products_by_ids',{product_ids:unique})
  return result<Product[]>(missingFunction(response.error,'products_by_ids')
   ?supabase.from('catalog_products').select('*').in('id',unique):response)
 },enabled:unique.length>0})
}
export type Review = { id:string; product_id:string; name:string; rating:number; comment:string; images:string[]; created_at:string }
export function useReviews(pid?:string) {
 return useQuery({queryKey:['reviews',pid??'home'],queryFn:async()=>{
  if (!supabase) return pid?demo.demoReviews.filter(review=>review.product_id===pid):demo.demoReviews.slice(0,3)
  let query=supabase.from('catalog_reviews').select('*').order('created_at',{ascending:false}).limit(pid?30:3)
  if(pid) query=query.eq('product_id',pid)
  const reviews=await result<Review[]>(query)
  return Promise.all(reviews.map(async review=>({...review,images:(await Promise.all(review.images.map(async path=>(await backend().storage.from('review-images').createSignedUrl(path,900)).data?.signedUrl))).filter((s):s is string=>!!s)})))
 }})
}


export function usePairings(pid:string) {
 return useQuery({
  queryKey:['products','pairings',pid],queryFn:()=>supabase
   ?result<Product[]>(supabase.rpc('purchased_with',{pid,take_count:4}))
   :demo.products.filter(p=>p.id!==pid&&p.featured&&p.stock>0).slice(0,4)
 })
}


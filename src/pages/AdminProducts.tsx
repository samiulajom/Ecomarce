import { useState } from 'react'
import ProductEditor,{ type ProductRow,productStatuses } from './ProductEditor'
import { useQuery,useQueryClient } from '@tanstack/react-query'
import { Plus,Search } from 'lucide-react'
import { toast } from 'sonner'
import { backend,message,missingColumn,result } from '../api'
import { ErrorText } from '../components/Catalog'
import { useDebounce } from '../components/Layout'
import { Button } from '../components/ui/button'
import { money,photo,type ProductStatus } from '../model'

export type Row=Record<string,unknown>&{id:string}
export type Choice={id:string;name:string;collection_mode?:'manual'|'all'|'any'}
const pageSize=20
const searchable=(s:string)=>s.trim().slice(0,100).replace(/[^\p{L}\p{N}\p{M} -]/gu,'')
export const getChoices=(table:string)=>result<Choice[]>(backend().from(table).select('id,name').order('name').limit(1000))
export default function AdminProducts(){
 const [edit,setEdit]=useState<ProductRow|null|undefined>(undefined),[q,setQ]=useState(''),[category,setCategory]=useState(''),[status,setStatus]=useState(''),[sort,setSort]=useState('created_at'),[page,setPage]=useState(0)
 const [selected,setSelected]=useState<string[]>([]),[busy,setBusy]=useState(false)
 const client=useQueryClient(),text=useDebounce(searchable(q))
 const categories=useQuery({queryKey:['admin','category-choices'],queryFn:async()=>{
  const response=await backend().from('categories').select('id,name,collection_mode').order('name').limit(1000)
  return missingColumn(response.error,'collection_mode')?getChoices('categories'):result<Choice[]>(response)
 }})
 const brands=useQuery({queryKey:['admin','brand-choices'],queryFn:()=>getChoices('brands')})
 const schema=useQuery({queryKey:['admin','product-editor-schema'],queryFn:async()=>{
  const response=await backend().from('products').select('option_values').limit(0)
  if(missingColumn(response.error,'option_values'))return false
  await result(response)
  return true
 }})
 const modern=schema.data===true
 const query=useQuery({queryKey:['admin','products',text,category,status,sort,page,modern],queryFn:async()=>{
  let request=backend().from('products').select('*,inventory(variant_id,stock,low_stock_threshold),product_images(url,sort_order),product_variants(*)',{count:'exact'})
  if(text)request=request.or((modern?['name','sku','barcode','vendor','product_type']:['name','sku']).map(key=>key+'.ilike.%'+text+'%').join(','))
  if(category)request=request.eq('category_id',category)
  if(status)request=modern?request.eq('status',status):request.eq('active',status==='active')
  const {data,count,error}=await request.order(sort,{ascending:sort!=='created_at'}).order('id').range(page*pageSize,page*pageSize+pageSize-1)
  if(error)throw new Error(error.message)
  return {rows:(data??[]) as ProductRow[],count:count??0}
 }})
 async function refresh(){await client.invalidateQueries({predicate:q=>['admin','products','product','quote'].includes(String(q.queryKey[0]))});setSelected([])}
 async function bulk(status:ProductStatus){
  setBusy(true)
  try{await result(backend().from('products').update(modern?{status}:{active:status==='active'}).in('id',selected));await refresh();toast.success('Products updated')}catch(e){toast.error(message(e))}finally{setBusy(false)}
 }
 async function remove(row:ProductRow){
  if(!window.confirm('Delete '+row.name+'? Products with order history can be archived.'))return
  setBusy(true)
  try{await result(backend().from('products').delete().eq('id',row.id));await refresh();toast.success('Product deleted')}catch(e){toast.error(message(e))}finally{setBusy(false)}
 }
 if(edit!==undefined)return <ProductEditor key={edit?.id??'new'} item={edit} modern={modern} categories={categories.data??[]} brands={brands.data??[]} onClose={()=>setEdit(undefined)} onSaved={async()=>{await refresh();setEdit(undefined)}}/>
 const rows=query.data?.rows??[]
 function filter(update:()=>void){update();setPage(0);setSelected([])}
 return <>
  <div className="admin-tools"><label className="grow">Search products<div className="input-icon"><Search size={17}/><input value={q} onChange={e=>filter(()=>setQ(e.target.value))} placeholder="Product name or SKU"/></div></label><label>Category<select value={category} onChange={e=>filter(()=>setCategory(e.target.value))}><option value="">All</option>{categories.data?.map(c=><option key={c.id} value={c.id}>{c.name}</option>)}</select></label>
   <label>Status<select value={status} onChange={e=>filter(()=>setStatus(e.target.value))}><option value="">All</option>{Object.entries(productStatuses).filter(([value])=>modern||value==='active'||value==='archived').map(([value,label])=><option value={value} key={value}>{label}</option>)}</select></label><label>Sort<select value={sort} onChange={e=>filter(()=>setSort(e.target.value))}><option value="created_at">Newest</option><option value="name">Name</option><option value="price">Price</option></select></label><Button className="primary" disabled={!schema.isSuccess} onClick={()=>setEdit(null)}><Plus size={18}/> Add product</Button></div>
  {schema.error&&<ErrorText>{message(schema.error)}</ErrorText>}
  {!!selected.length&&<div className="button-row bulk"><strong>{selected.length} selected</strong><Button className="outline" disabled={busy} onClick={()=>void bulk('active')}>Activate</Button><Button className="outline" disabled={busy} onClick={()=>void bulk('archived')}>Archive</Button></div>}
  {query.error&&<ErrorText>{message(query.error)}</ErrorText>}
  <div className="table-wrap panel"><table><thead><tr><th><input aria-label="Select this page" type="checkbox" checked={rows.length>0&&rows.every(row=>selected.includes(row.id))} onChange={e=>setSelected(e.target.checked?rows.map(row=>row.id):[])}/></th><th>Product</th><th>SKU</th><th>Price</th><th>Status</th><th>Actions</th></tr></thead><tbody>
   {rows.map(p=><tr key={p.id}><td><input aria-label={'Select '+p.name} type="checkbox" checked={selected.includes(p.id)} onChange={e=>setSelected(e.target.checked?[...selected,p.id]:selected.filter(id=>id!==p.id))}/></td><td><span className="table-product"><img src={photo(p.image)} alt="" loading="lazy"/>{p.name}</span></td><td>{p.sku}</td><td>{money(p.price)}</td><td>{productStatuses[p.status??(p.active?'active':'archived')]}</td><td><div className="button-row"><Button className="outline" disabled={!schema.isSuccess} onClick={()=>setEdit(p)}>Edit</Button><Button className="plain" disabled={busy} onClick={()=>void remove(p)}>Delete</Button></div></td></tr>)}
   {!rows.length&&<tr><td colSpan={6}>{query.isPending?'Loading products…':'No matching products.'}</td></tr>}</tbody></table></div>
  <Pager page={page} setPage={n=>{setPage(n);setSelected([])}} count={query.data?.count??0} size={pageSize}/>
 </>
}
export function Pager({page,setPage,count,size=20}:{page:number;setPage:(n:number)=>void;count:number;size?:number}){
 const last=Math.max(1,Math.ceil(count/size))
 return last>1||page>0?<div className="pagination"><Button className="outline" disabled={!page} onClick={()=>setPage(page-1)}>Previous</Button><span>Page {page+1} of {last}</span><Button className="outline" disabled={page+1>=last} onClick={()=>setPage(page+1)}>Next</Button></div>:null
}


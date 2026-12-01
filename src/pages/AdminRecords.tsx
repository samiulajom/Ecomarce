import { useState,type FormEvent } from 'react'
import { useQuery,useQueryClient } from '@tanstack/react-query'
import { Plus,Search } from 'lucide-react'
import { toast } from 'sonner'
import { backend,message,missingColumn,result,uploadImage } from '../api'
import { ErrorText,Rating } from '../components/Catalog'
import CollectionSettings from '../components/CollectionSettings'
import { useDebounce } from '../components/Layout'
import { Button } from '../components/ui/button'
import { Modal } from '../components/ui/dialog'
import { money,safeLink,slugify,statuses,type Address } from '../model'
import { useStore } from '../session'
import { Timeline } from './Checkout'
import { getChoices,Pager,type Choice,type Row } from './AdminProducts'
import AdminDraftOrders from './AdminDraftOrders'

type Field={key:string;label:string;kind?:'number'|'date'|'textarea'|'flag'|'choice'|'image'|'list'|'many';required?:boolean;options?:string[];source?:string;default?:unknown}
type Config={table:string;title:string;fields:Field[];columns:[string,string][];search:string[];id?:'text';readonly?:boolean;order?:string}
const f=(key:string,label:string,kind?:Field['kind'],required=false):Field=>({key,label,kind,required})
const active:Field={...f('active','Active','flag'),default:true}
const seo=[f('seo_title','SEO title'),f('seo_description','SEO description','textarea')]
const settingsFields=[f('announcement','Announcement'),{...f('payments','Payment methods','list'),default:['cod']},f('flash_ends_at','Flash sale ends','date')]
const configs:Record<string,Config>={
 categories:{table:'categories',title:'collection',fields:[f('name','Name',undefined,true),f('slug','Slug'),f('description','Description','textarea'),f('image','Image','image'),{...f('parent_id','Parent collection','choice'),source:'categories'},f('sort_order','Sort order','number'),active,...seo],columns:[['name','Name'],['slug','Slug'],['collection_mode','Type'],['sort_order','Sort order'],['active','Active']],search:['name','slug'],order:'sort_order'},
 brands:{table:'brands',title:'brand',fields:[f('name','Name',undefined,true),f('slug','Slug'),f('image','Image','image'),active],columns:[['name','Name'],['slug','Slug'],['active','Active']],search:['name','slug']},
 coupons:{table:'coupons',title:'coupon',fields:[f('code','Code',undefined,true),{...f('kind','Discount type','choice',true),options:['percent','fixed','delivery']},f('amount','Amount (BDT or % as applicable)','number'),f('minimum','Minimum order (BDT)','number'),f('max_discount','Maximum discount (BDT)','number'),f('expires_at','Expiry','date'),f('usage_limit','Usage limit','number'),f('per_user_limit','Per-user limit','number'),{...f('product_ids','Eligible products','many'),source:'products'},{...f('category_ids','Eligible categories','many'),source:'categories'},active],columns:[['code','Code'],['kind','Type'],['amount','Amount'],['minimum','Minimum'],['expires_at','Expires'],['active','Active']],search:['code']},
 banners:{table:'banners',title:'banner',fields:[f('title','Title',undefined,true),f('subtitle','Subtitle','textarea',true),f('cta','CTA text',undefined,true),{...f('url','Destination URL',undefined,true),default:'/shop'},f('desktop_image','Desktop image','image',true),f('mobile_image','Mobile image','image'),f('starts_at','Starts','date'),f('ends_at','Ends','date'),f('sort_order','Sort order','number'),active],columns:[['title','Title'],['cta','CTA'],['sort_order','Sort order'],['active','Active']],search:['title'],order:'sort_order'},
 delivery:{table:'delivery_zones',title:'delivery zone',id:'text',fields:[f('label','Name',undefined,true),f('fee','Fee (BDT)','number',true),f('estimate','Delivery estimate',undefined,true),f('free_threshold','Free delivery threshold (BDT)','number'),active],columns:[['label','Name'],['fee','Fee'],['estimate','Estimate'],['free_threshold','Free delivery threshold'],['active','Active']],search:['label']},
 notifications:{table:'notifications',title:'notification',fields:[{...f('user_id','Customer','choice',true),source:'admin_customers'},f('title','Title',undefined,true),f('body','Message','textarea',true)],columns:[['title','Title'],['body','Message'],['created_at','Sent'],['read_at','Read']],search:['title','body']},
 settings:{table:'site_settings',title:'settings',id:'text',fields:settingsFields,columns:[],search:[]}
}
const simpleSearch=(s:string)=>s.trim().slice(0,100).replace(/[^\p{L}\p{N}\p{M} @.+-]/gu,'')
function display(value:unknown,key:string) {
 if(key==='collection_mode')return value==='all'?'Smart · all':value==='any'?'Smart · any':'Manual'
 if(value===null||value===undefined||value==='')return '—'
 if(typeof value==='boolean')return value?'Yes':'No'
 if(/_at$/.test(key)&&typeof value==='string')return new Intl.DateTimeFormat('en-BD',{dateStyle:'medium',timeZone:'Asia/Dhaka'}).format(new Date(value))
 if(typeof value==='number'&&['spending','total','fee','minimum','free_threshold'].includes(key))return money(value)
 return typeof value==='object'?JSON.stringify(value):String(value)
}
function useRows(table:string,key:unknown[],queryBuilder:(t:ReturnType<ReturnType<typeof backend>['from']>)=>PromiseLike<{data:unknown;count:number|null;error:{message:string}|null}>) {
 return useQuery({queryKey:['admin',table,...key],queryFn:async()=>{
  const {data,count,error}=await queryBuilder(backend().from(table))
  if(error)throw new Error(error.message)
  return {rows:(data??[]) as Row[],count:count??0}
 }})
}
export default function AdminRecords({section}:{section:string}){
 if(section==='orders')return <Orders/>
 if(section==='customers')return <Customers/>
 if(section==='reviews')return <Moderation/>
 if(section==='inventory')return <Inventory/>
 if(section==='settings')return <StoreSettings/>
 const config=configs[section==='collections'?'categories':section]
 return config?<Crud config={config}/>:null
}
function Grid({columns,rows,loading,action}:{columns:[string,string][];rows:Row[];loading:boolean;action?:(row:Row)=>React.ReactNode}){
 return <div className="table-wrap panel"><table><thead><tr>{columns.map(([key,label])=><th key={key}>{label}</th>)}{action&&<th>Actions</th>}</tr></thead><tbody>
  {rows.map(row=><tr key={row.id}>{columns.map(([key])=><td key={key}>{display(row[key],key)}</td>)}{action&&<td>{action(row)}</td>}</tr>)}
  {!rows.length&&<tr><td colSpan={columns.length+(action?1:0)}>{loading?'Loading…':'No matching records.'}</td></tr>}
 </tbody></table></div>
}
function SearchField({q,setQ,placeholder='Search records'}:{q:string;setQ:(v:string)=>void;placeholder?:string}){
 return <label className="grow">Search<div className="input-icon"><Search size={17}/><input value={q} onChange={e=>setQ(e.target.value)} placeholder={placeholder}/></div></label>
}
async function invalidate(client:ReturnType<typeof useQueryClient>){
 await client.invalidateQueries({predicate:q=>!['cart','wishlist','role','staff'].includes(String(q.queryKey[0]))})
}
function Crud({config:c}:{config:Config}){
 const [q,setQ]=useState(''),[page,setPage]=useState(0),[edit,setEdit]=useState<Row|null|undefined>(undefined),[busy,setBusy]=useState(false)
 const client=useQueryClient(),search=useDebounce(simpleSearch(q))
 const query=useRows(c.table,[search,page],table=>{
  let request=table.select('*',{count:'exact'})
  if(search&&c.search.length)request=request.or(c.search.map(key=>key+'.ilike.%'+search+'%').join(','))
  return request.order(c.order??'created_at',{ascending:!!c.order}).order('id').range(page*20,page*20+19)
 })
 const sources=useQuery({queryKey:['admin','choices',c.table],queryFn:async()=>{
  const tables=new Set(c.fields.flatMap(field=>field.source?[field.source]:[]))
  if(c.table==='categories')tables.add('products')
  return Object.fromEntries(await Promise.all([...tables].map(async source=>[source,await getChoices(source)])))
 }})
 async function remove(row:Row){
  if(!window.confirm('Delete this '+c.title+'?'))return
  setBusy(true)
  try{await result(backend().from(c.table).delete().eq('id',row.id));await invalidate(client);toast.success('Record deleted')}catch(e){toast.error(message(e))}finally{setBusy(false)}
 }
 async function save(values:Record<string,unknown>){
  if(c.table==='categories'&&edit&&values.parent_id===edit.id)throw new Error('Select a different parent collection.')
  if('slug' in values&&!values.slug)values.slug=slugify(String(values.name??''))
  if(c.table==='banners'&&safeLink(String(values.url))!==values.url)throw new Error('Enter an internal path such as /shop.')
  if(c.table==='coupons'){values.code=String(values.code).toUpperCase();values.amount??=0;values.minimum??=0}
  if(c.table==='categories'||c.table==='banners')values.sort_order??=0
  const table=backend().from(c.table)
  const write=(payload:Record<string,unknown>)=>edit?table.update(payload).eq('id',edit.id):table.insert(payload)
  const response=await write(values)
  if(c.table==='categories'&&['collection_mode','collection_rules','manual_product_ids'].some(column=>missingColumn(response.error,column))){
   const {collection_mode,collection_rules,manual_product_ids,...legacy}=values
   if(collection_mode!=='manual'||(manual_product_ids as string[]).length)
    throw new Error('Apply the collections database migration to save rules or add products here.')
   await result(write(legacy))
  } else await result(response)
  setEdit(undefined);await invalidate(client);toast.success('Record saved')
 }
 return <><div className="admin-tools"><SearchField q={q} setQ={v=>{setQ(v);setPage(0)}}/>{!c.id&&<Button className="primary" onClick={()=>setEdit(null)}><Plus size={18}/> Add {c.title}</Button>}</div>
  {query.error&&<ErrorText>{message(query.error)}</ErrorText>}
  <Grid columns={c.columns} rows={query.data?.rows??[]} loading={query.isPending} action={row=><div className="button-row"><Button className="outline" onClick={()=>setEdit(row)}>Edit</Button>{!c.id&&<Button className="plain" disabled={busy} onClick={()=>void remove(row)}>Delete</Button>}</div>}/>
  <Pager page={page} setPage={setPage} count={query.data?.count??0}/>
  {edit!==undefined&&<Modal title={edit?'Edit '+c.title:'Add '+c.title} onClose={()=>setEdit(undefined)}><RecordForm key={edit?.id??'new'} fields={c.fields} row={edit} choices={sources.data??{}} onSave={save}
   collection={c.table==='categories'}/></Modal>}
 </>
}
function RecordForm({fields,row,choices,onSave,collection=false}:{fields:Field[];row:Record<string,unknown>|null;choices:Record<string,Choice[]>;onSave:(data:Record<string,unknown>)=>Promise<void>;collection?:boolean}){
 const [busy,setBusy]=useState(false),[error,setError]=useState('')
 const [parent,setParent]=useState(String(row?.parent_id??''))
 async function submit(e:FormEvent<HTMLFormElement>){
  e.preventDefault();const data=new FormData(e.currentTarget);setBusy(true);setError('')
  try{
   const values:Record<string,unknown>={}
   for(const field of fields){
    const {key,kind}=field, value=String(data.get(key)??'').trim()
    if(kind==='many')values[key]=data.getAll(key)
    else if(kind==='image'){
     const file=data.get(key+'_file')
     values[key]=file instanceof File&&file.size?await uploadImage(file):value||null
     if(field.required&&!values[key])throw new Error('An image is required.')
    }else if(kind==='flag')values[key]=data.has(key)
    else if(kind==='number')values[key]=value?Number(value):null
    else if(kind==='date')values[key]=value?new Date(value).toISOString():null
    else if(kind==='list')values[key]=value.split(',').map(s=>s.trim()).filter(Boolean)
    else values[key]=value||null
   }
   if(collection){
    values.collection_mode=data.get('collection_mode')
    values.collection_rules=JSON.parse(String(data.get('collection_rules')))
    values.manual_product_ids=JSON.parse(String(data.get('manual_product_ids')))
   }
   await onSave(values)
  }catch(e){setError(message(e))}finally{setBusy(false)}
 }
 function input(field:Field){
  const {key,label,kind,required,source,options}=field
  const value=row?.[key]??field.default??''
  const text=String(value)
  const candidates=source?choices[source]??[]:options?.map(name=>({id:name,name}))??[]
  if(kind==='flag')return <label key={key} className="inline-icon"><input name={key} type="checkbox" defaultChecked={!!value}/>{label}</label>
  if(kind==='image')return <div key={key} className="form-image"><label>{label} URL<input name={key} defaultValue={text}/></label><label>Upload {label.toLowerCase()}<input name={key+'_file'} type="file" accept="image/jpeg,image/png,image/webp,image/avif"/></label></div>
  if(key==='parent_id')return <label key={key}>{label}<select name={key} value={parent} onChange={e=>setParent(e.target.value)}>
   <option value="">No parent collection</option>
   {parent&&!candidates.some(item=>item.id===parent)&&<option value={parent}>Current parent collection</option>}
   {candidates.filter(item=>item.id!==row?.id).map(item=><option key={item.id} value={item.id}>{item.name}</option>)}
  </select></label>
  const localDate=kind==='date'&&text?new Date(Date.parse(text)-new Date(text).getTimezoneOffset()*60000).toISOString().slice(0,16):''
  return <label key={key}>{label}
   {kind==='textarea'?<textarea name={key} required={required} defaultValue={text}/>:kind==='choice'||kind==='many'?
    <select name={key} required={required} multiple={kind==='many'} defaultValue={kind==='many'?(Array.isArray(value)?value:[]):text}>
     {kind==='choice'&&<option value="">Select {label.toLowerCase()}</option>}{candidates.filter(c=>key!=='parent_id'||c.id!==row?.id).map(c=><option key={c.id} value={c.id}>{c.name||c.id}</option>)}
    </select>:<input name={key} required={required} type={kind==='number'?'number':kind==='date'?'datetime-local':'text'} min={kind==='number'&&key!=='stock'?'0':undefined} step={kind==='number'?['sort_order','usage_limit','per_user_limit','stock','low_stock_threshold'].includes(key)?'1':'.01':undefined} defaultValue={kind==='date'?localDate:text}/>}
  </label>
 }
 return <form onSubmit={submit} className="form-stack">{fields.map(input)}
  {collection&&<CollectionSettings row={row as Row|null} categories={choices.categories??[]} products={choices.products??[]}/>}
  {error&&<ErrorText>{error}</ErrorText>}<Button className="primary" type="submit" disabled={busy}>{busy?'Saving…':'Save'}</Button></form>
}
function StoreSettings(){
 const store=useStore(),client=useQueryClient()
 const query=useQuery({queryKey:['admin','settings'],queryFn:()=>result<{value:Record<string,unknown>}>(backend().from('site_settings').select('value').eq('id','storefront').single())})
 const inbox=useRows('contact_messages',[],t=>t.select('id,name,email,message,created_at',{count:'exact'}).order('created_at',{ascending:false}).limit(30))
 const subscribers=useRows('newsletter_subscribers',[],t=>t.select('id,email,created_at',{count:'exact'}).order('created_at',{ascending:false}).limit(30))
 return <div className="admin-stack">
  <section className="panel"><h2>Storefront</h2>
   {query.error&&<ErrorText>{message(query.error)}</ErrorText>}
   {query.data&&(store.admin?<RecordForm fields={settingsFields} row={query.data.value} choices={{}} onSave={async values=>{
    const methods=values.payments as string[]
    if(!methods.length||methods.some(m=>!['cod','bkash','nagad','sslcommerz'].includes(m)))throw new Error('Enter one or more of cod, bkash, nagad, sslcommerz, separated by commas.')
    await result(backend().from('site_settings').update({value:{...query.data.value,...values}}).eq('id','storefront'));await invalidate(client);toast.success('Settings saved')
   }}/>:<p>{String(query.data.value.announcement??'')}</p>)}
  </section>
  <section><h2>Contact inbox</h2>{inbox.error&&<ErrorText>{message(inbox.error)}</ErrorText>}<Grid columns={[[ 'name','Name'],['email','Email'],['message','Message'],['created_at','Received']]} rows={inbox.data?.rows??[]} loading={inbox.isPending}/></section>
  <section><h2>Newsletter subscribers {subscribers.data?'('+subscribers.data.count+')':''}</h2>{subscribers.error&&<ErrorText>{message(subscribers.error)}</ErrorText>}<Grid columns={[[ 'email','Email'],['created_at','Subscribed']]} rows={subscribers.data?.rows??[]} loading={subscribers.isPending}/></section>
 </div>
}


const transitions:Record<string,string[]>={Pending:['Confirmed','Cancelled'],Confirmed:['Processing','Cancelled'],Processing:['Packed','Cancelled'],Packed:['Shipped','Cancelled'],Shipped:['Out for Delivery','Returned'],'Out for Delivery':['Delivered','Returned'],Delivered:['Returned'],Cancelled:['Refunded'],Returned:['Refunded']}
type ManagedOrder=Row&{number:string;status:string;total:number;tax:number;address:Address;payment_method:string;delivery_zone:string;tracking_code:string;order_items:{id:string;name:string;sku:string;quantity:number;price:number;shipping_details:{requires_shipping?:boolean;weight_kg?:number;package?:string;origin_country?:string;hs_code?:string}}[];order_status_history:{status:string;created_at:string}[];payments:{status:string;provider:string;external_id?:string;risk_review?:boolean}[]|{status:string;provider:string;external_id?:string;risk_review?:boolean}}
function Orders(){
 const [view,setView]=useState('orders'),[id,setId]=useState(''),[startNew,setStartNew]=useState(false)
 return <><div className="button-row admin-order-tabs" aria-label="Order views">
  <Button className={view==='orders'?'primary':'outline'} aria-pressed={view==='orders'} onClick={()=>setView('orders')}>Orders</Button>
  <Button className={view==='drafts'?'primary':'outline'} aria-pressed={view==='drafts'} onClick={()=>{setStartNew(false);setView('drafts')}}>Draft orders</Button>
  {view==='orders'&&<Button className="outline" onClick={()=>{setStartNew(true);setView('drafts')}}><Plus size={17}/> Create order</Button>}
 </div>
 {view==='drafts'?<AdminDraftOrders startNew={startNew} onOpenOrder={id=>{setView('orders');setId(id)}}/>:<OrderList onOpenOrder={setId}/>}
 {id&&<Modal title="Order details" onClose={()=>setId('')}><OrderDetails id={id}/></Modal>}
 </>
}
function OrderList({onOpenOrder}:{onOpenOrder:(id:string)=>void}){
 const [q,setQ]=useState(''),[status,setStatus]=useState(''),[page,setPage]=useState(0)
 const search=useDebounce(simpleSearch(q))
 const query=useRows('orders',[search,status,page],async table=>{
  function list(includeSource:boolean){
   let request=table.select('id,number,status,total,created_at,payment_method'+(includeSource?',source':''),{count:'exact'})
   if(search)request=request.or('number.ilike.%'+search+'%,address->>name.ilike.%'+search+'%,address->>email.ilike.%'+search+'%')
   if(status)request=request.eq('status',status)
   return request.order('created_at',{ascending:false}).order('id').range(page*20,page*20+19)
  }
  const response=await list(true)
  return missingColumn(response.error,'source')?list(false):response
 })
 return <><div className="admin-tools"><SearchField q={q} setQ={s=>{setQ(s);setPage(0)}} placeholder="Order number, name or email"/><label>Status<select value={status} onChange={e=>{setStatus(e.target.value);setPage(0)}}><option value="">All statuses</option>{statuses.map(s=><option key={s}>{s}</option>)}</select></label></div>
  {query.error&&<ErrorText>{message(query.error)}</ErrorText>}
  <Grid columns={[[ 'number','Order'],['status','Status'],['total','Total'],['created_at','Placed'],['payment_method','Payment'],['source','Source']]} rows={query.data?.rows??[]} loading={query.isPending} action={row=><Button className="outline" onClick={()=>onOpenOrder(row.id)}>View order</Button>}/>
  <Pager page={page} setPage={setPage} count={query.data?.count??0}/>
 </>
}
function OrderDetails({id}:{id:string}){
 const store=useStore(),client=useQueryClient(),[busy,setBusy]=useState(false),[next,setNext]=useState('')
 const query=useQuery({queryKey:['admin','order',id],queryFn:async()=>{
  const order=(includeShipping:boolean)=>backend().from('orders').select(
   'id,number,status,total,address,delivery_zone,payment_method,tracking_code,'+(includeShipping?'tax,':'')+
   'order_items(id,name,sku,quantity,price'+(includeShipping?',shipping_details':'')+'),order_status_history(status,created_at),payments(status,provider,external_id,risk_review)'
  ).eq('id',id).single()
  const response=await order(true)
  return result<ManagedOrder>(missingColumn(response.error,'tax')||missingColumn(response.error,'shipping_details')?order(false):response)
 }})
 if(query.error)return <ErrorText>{message(query.error)}</ErrorText>
 const order=query.data
 if(!order)return <p>Loading order…</p>
 const payment=Array.isArray(order.payments)?order.payments[0]:order.payments
 const options=(transitions[order.status]??[]).filter(s=>s==='Refunded'?store.admin&&payment?.status==='paid'&&order.total>0:s==='Confirmed'?order.payment_method==='cod'||payment?.status==='paid'&&!payment.risk_review:true)
 async function submit(e:FormEvent<HTMLFormElement>){
  e.preventDefault()
  if(next==='Refunded'&&!window.confirm('Has the payment already been refunded through the payment provider or your cash reconciliation process?'))return
  setBusy(true)
  try{await result(backend().rpc('transition_order',{oid:id,next_state:next}));setNext('');await invalidate(client);toast.success('Order status updated')}catch(e){toast.error(message(e))}finally{setBusy(false)}
 }
 return <div className="order-detail">
  <h3>{order.number} · {order.status}</h3><p><strong>{money(order.total)}</strong> · {order.delivery_zone==='digital'?'No shipping required':order.delivery_zone}</p>{order.tax>0&&<p>VAT {money(order.tax)}</p>}
  <h4>{order.delivery_zone==='digital'?'Customer and billing':'Customer and shipping'}</h4><p>{order.address.name} · {order.address.phone} · {order.address.email}</p><p>{order.address.full_address}, {order.address.area}, {order.address.upazila}, {order.address.district}, {order.address.division} {order.address.postal_code}</p>
  <h4>Payment</h4><p>{order.payment_method} · {payment?.status??'pending'}{payment?.external_id?' · '+payment.external_id:''}</p>
  {payment?.risk_review&&<p className="notice">The gateway flagged this payment for review.</p>}
  {payment?.risk_review&&store.admin&&order.status==='Pending'&&<Button className="outline" disabled={busy} onClick={async()=>{
   if(!window.confirm('Have you cleared this payment for fulfillment in the merchant portal?'))return
   setBusy(true)
   try{await result(backend().rpc('approve_payment_review',{oid:id}));await invalidate(client);toast.success('Payment review cleared')}catch(e){toast.error(message(e))}finally{setBusy(false)}
  }}>Approve payment review</Button>}
  <h4>Products</h4>{order.order_items.map(i=>{
   const shipping=i.shipping_details??{}
   const fulfillment=shipping.requires_shipping===false?['No shipping required']:[
    shipping.weight_kg!=null?shipping.weight_kg+' kg per item':'',shipping.package,shipping.origin_country,shipping.hs_code?'HS '+shipping.hs_code:''
   ].filter(Boolean)
   return <div key={i.id}><p className="checkout-item">{i.name}{i.sku?' · '+i.sku:''} × {i.quantity}<strong>{money(i.price*i.quantity)}</strong></p>
    {!!fulfillment.length&&<small className="muted">{fulfillment.join(' · ')}</small>}</div>
  })}
  {!!options.length&&<form className="button-row align-end" onSubmit={submit}><label>Next status<select value={next} onChange={e=>setNext(e.target.value)} required><option value="">Select status</option>{options.map(s=><option key={s}>{s}</option>)}</select></label><Button type="submit" className="primary" disabled={busy}>Update status</Button></form>}
  <Timeline history={[...order.order_status_history].sort((a,b)=>a.created_at.localeCompare(b.created_at))}/>
 </div>
}
function Customers(){
 const store=useStore(),client=useQueryClient(),[q,setQ]=useState(''),[page,setPage]=useState(0),[busy,setBusy]=useState(false)
 const search=useDebounce(simpleSearch(q))
 const query=useRows('admin_customers',[search,page],table=>{
  let req=table.select('*',{count:'exact'})
  if(search)req=req.or(['name','email','phone'].map(key=>key+'.ilike.%'+search+'%').join(','))
  return req.order('created_at',{ascending:false}).order('id').range(page*20,page*20+19)
 })
 async function change(row:Row){
  setBusy(true)
  try{await result(backend().rpc('set_customer_active',{pid:row.id,enabled:!row.active}));await invalidate(client);toast.success('Customer updated')}catch(e){toast.error(message(e))}finally{setBusy(false)}
 }
 return <><div className="admin-tools"><SearchField q={q} setQ={s=>{setQ(s);setPage(0)}} placeholder="Name, email or phone"/></div>
  {query.error&&<ErrorText>{message(query.error)}</ErrorText>}
  <Grid columns={[[ 'name','Name'],['email','Email'],['phone','Phone'],['orders','Orders'],['spending','Total spending'],['created_at','Registered'],['active','Active']]} rows={query.data?.rows??[]} loading={query.isPending} action={store.admin?row=><Button className="outline" disabled={busy} onClick={()=>void change(row)}>{row.active?'Deactivate':'Activate'}</Button>:undefined}/>
  <Pager page={page} setPage={setPage} count={query.data?.count??0}/>
 </>
}
function Moderation(){
 const client=useQueryClient(),[state,setState]=useState('Pending'),[page,setPage]=useState(0),[selected,setSelected]=useState<Row|null>(null),[busy,setBusy]=useState(false)
 const query=useRows('reviews',[state,page],table=>{
  let request=table.select('id,name,rating,comment,status,created_at,images',{count:'exact'})
  if(state)request=request.eq('status',state)
  return request.order('created_at',{ascending:false}).order('id').range(page*20,page*20+19)
 })
 const images=useQuery({queryKey:['admin','review-images',selected?.id,selected?.images],enabled:!!selected,queryFn:async()=>{
  const paths=(selected?.images??[]) as string[]
  return Promise.all(paths.map(async p=>(await result<{signedUrl:string}>(backend().storage.from('review-images').createSignedUrl(p,600))).signedUrl))
 }})
 async function moderate(status:string){
  if(!selected)return
  setBusy(true)
  try{await result(backend().from('reviews').update({status}).eq('id',selected.id));setSelected(null);await invalidate(client);toast.success('Review '+status.toLowerCase())}catch(e){toast.error(message(e))}finally{setBusy(false)}
 }
 return <><div className="admin-tools"><label>Status<select value={state} onChange={e=>{setPage(0);setState(e.target.value)}}><option value="">All statuses</option>{['Pending','Approved','Rejected'].map(s=><option key={s}>{s}</option>)}</select></label></div>
  {query.error&&<ErrorText>{message(query.error)}</ErrorText>}
  <Grid columns={[[ 'name','Buyer'],['rating','Rating'],['comment','Review'],['status','Status'],['created_at','Submitted']]} rows={query.data?.rows??[]} loading={query.isPending} action={row=><Button className="outline" onClick={()=>setSelected(row)}>Moderate</Button>}/>
  <Pager page={page} setPage={setPage} count={query.data?.count??0}/>
  {selected&&<Modal title="Moderate review" onClose={()=>setSelected(null)}><Rating value={Number(selected.rating)}/><p>{String(selected.comment)}</p>
   {images.error&&<ErrorText>{message(images.error)}</ErrorText>}<div className="review-photos">{images.data?.map(url=><a href={url} key={url} target="_blank" rel="noreferrer"><img src={url} alt="Review attachment"/></a>)}</div>
   <div className="button-row">{['Approved','Rejected','Pending'].filter(s=>s!==selected.status).map(s=><Button key={s} className={s==='Approved'?'primary':'outline'} disabled={busy} onClick={()=>void moderate(s)}>{s==='Pending'?'Return to pending':s==='Approved'?'Approve':'Reject'}</Button>)}</div>
  </Modal>}
 </>
}
function Inventory(){
 const client=useQueryClient(),[state,setState]=useState(''),[page,setPage]=useState(0),[selected,setSelected]=useState<Row|null>(null)
 const query=useRows('admin_inventory',[state,page],table=>{
  let request=table.select('*',{count:'exact'})
  if(state)request=request.eq('stock_status',state)
  return request.order('stock').order('id').range(page*20,page*20+19)
 })
 const history=useRows('inventory_transactions',[selected?.id??''],table=>{
  const request=table.select('id,reason,change,created_at',{count:'exact'})
  return (selected?request.eq('inventory_id',selected.id):request).order('created_at',{ascending:false}).limit(30)
 })
 return <><div className="admin-tools"><label>Stock status<select value={state} onChange={e=>{setState(e.target.value);setPage(0)}}><option value="">All stock</option>{['Low','Out','Backorder','Untracked','Available'].map(s=><option key={s}>{s}</option>)}</select></label></div>
  {query.error&&<ErrorText>{message(query.error)}</ErrorText>}
  <Grid columns={[[ 'name','Product'],['variant','Variant'],['sku','SKU'],['stock','Available'],['reserved_stock','Reserved'],['low_stock_threshold','Low stock threshold'],['stock_status','Status']]} rows={query.data?.rows??[]} loading={query.isPending} action={row=><Button className="outline" onClick={()=>setSelected(row)}>Adjust stock</Button>}/>
  <Pager page={page} setPage={setPage} count={query.data?.count??0}/>
  {selected&&<Modal title="Inventory adjustment" onClose={()=>setSelected(null)}><p>{String(selected.name)} · {String(selected.sku)}</p>
   <RecordForm fields={[f('stock','Available stock','number',true),f('low_stock_threshold','Low-stock threshold','number',true)]} row={selected} choices={{}} onSave={async values=>{
    if(Object.values(values).some(v=>!Number.isInteger(v)))throw new Error('Stock and threshold must be whole numbers.')
    const rows=await result<Row[]>(backend().from('inventory').update({...values,updated_at:new Date().toISOString()}).eq('id',selected.id).eq('stock',selected.stock).eq('low_stock_threshold',selected.low_stock_threshold).select('id'))
    if(!rows.length)throw new Error('Stock changed. Reopen this item to get the current totals.')
    setSelected(null);await invalidate(client);toast.success('Stock updated')
   }}/>
   <h3>Inventory history</h3>{history.error&&<ErrorText>{message(history.error)}</ErrorText>}
   <Grid columns={[[ 'reason','Reason'],['change','Change'],['created_at','Date']]} rows={history.data?.rows??[]} loading={history.isPending}/>
  </Modal>}
 </>
}


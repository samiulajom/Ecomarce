import { useState } from 'react'
import { useQuery,useQueryClient } from '@tanstack/react-query'
import { Plus,Search } from 'lucide-react'
import { toast } from 'sonner'
import { backend,message,result,useZones } from '../api'
import { addressSchema,digitalZone,regions,type Totals } from '../checkout'
import { ErrorText } from '../components/Catalog'
import { useDebounce } from '../components/Layout'
import { Button } from '../components/ui/button'
import { lineKey,money,type Address,type Line,type Variant } from '../model'
import { Pager } from './AdminProducts'
import { Summary } from './Cart'

type DraftLine=Line&{name:string;sku:string;price:number;requires_shipping:boolean}
type Draft={id:string;lines:DraftLine[];address:Partial<Address>;customer_id:string|null;zone_id:string|null;coupon_code:string;note:string;updated_at:string}
type Pick={id:string;name:string;sku:string;price:number;stock:number;requires_shipping:boolean;variants:Variant[]}
type Customer={id:string;name:string;email:string;phone:string}
type DraftQuote=Totals&{items:{product_id:string;variant_id:string|null;price:number;name:string}[]}
const safeSearch=(value:string)=>value.trim().slice(0,100).replace(/[^\p{L}\p{N}\p{M} @.+-]/gu,'')
const dateFormat=new Intl.DateTimeFormat('en-BD',{dateStyle:'medium',timeStyle:'short',timeZone:'Asia/Dhaka'})

export default function AdminDraftOrders({onOpenOrder,startNew=false}:{onOpenOrder:(id:string)=>void;startNew?:boolean}) {
 const client=useQueryClient()
 const [editing,setEditing]=useState<Draft|null|undefined>(startNew?null:undefined),[page,setPage]=useState(0),[busy,setBusy]=useState('')
 const drafts=useQuery({queryKey:['admin','draft-orders',page],queryFn:async()=>{
  const {data,error,count}=await backend().from('draft_orders').select('id,lines,address,zone_id,customer_id,coupon_code,note,updated_at',{count:'exact'})
   .is('order_id',null).order('updated_at',{ascending:false}).order('id').range(page*20,page*20+19)
  if(error){
   if(['PGRST205','42P01'].includes(error.code)&&error.message.includes('draft_orders'))
    throw new Error('Apply the collections and draft orders database migration to create draft orders.')
   throw new Error(error.message)
  }
  return {rows:(data??[]) as Draft[],count:count??0}
 }})
 async function remove(draft:Draft) {
  if(!window.confirm('Delete this draft order?'))return
  setBusy(draft.id)
  try{
   const rows=await result<{id:string}[]>(backend().from('draft_orders').delete().eq('id',draft.id).eq('updated_at',draft.updated_at).select('id'))
   if(!rows.length)throw new Error('The draft changed. Refresh the list and try again.')
   await client.invalidateQueries({queryKey:['admin','draft-orders']})
   toast.success('Draft deleted')
  }catch(e){toast.error(message(e))}finally{setBusy('')}
 }
 if(editing!==undefined&&drafts.isSuccess)return <DraftEditor draft={editing} onClose={()=>setEditing(undefined)} onOpenOrder={id=>{setEditing(undefined);onOpenOrder(id)}}/>
 const rows=drafts.data?.rows??[]
 return <>
  <div className="admin-tools"><Button className="primary" disabled={!drafts.isSuccess} onClick={()=>setEditing(null)}><Plus size={18}/> Create draft order</Button></div>
  {drafts.error&&<ErrorText>{message(drafts.error)}</ErrorText>}
  <div className="table-wrap panel"><table>
   <thead><tr><th>Customer</th><th>Items</th><th>Updated</th><th>Actions</th></tr></thead>
   <tbody>{rows.map(row=><tr key={row.id}><td>{row.address.name||row.address.email||'Guest'}</td><td>{row.lines.reduce((total,line)=>total+line.quantity,0)}</td>
    <td>{dateFormat.format(new Date(row.updated_at))}</td><td><div className="button-row">
     <Button className="outline" onClick={()=>setEditing(row)}>Edit draft</Button>
     <Button className="plain" disabled={busy===row.id} onClick={()=>void remove(row)}>Delete</Button>
    </div></td></tr>)}
    {!rows.length&&<tr><td colSpan={4}>{drafts.isPending?'Loading drafts…':'No open draft orders.'}</td></tr>}</tbody>
  </table></div>
  <Pager page={page} setPage={setPage} count={drafts.data?.count??0}/>
 </>
}

function DraftEditor({draft:initial,onClose,onOpenOrder}:{draft:Draft|null;onClose:()=>void;onOpenOrder:(id:string)=>void}) {
 const [draft,setDraft]=useState(initial)
 const [lines,setLines]=useState(initial?.lines??[]),[address,setAddress]=useState<Partial<Address>>(initial?.address??{})
 const [customerId,setCustomerId]=useState(initial?.customer_id??''),[delivery,setDelivery]=useState(initial?.zone_id??'')
 const [coupon,setCoupon]=useState(initial?.coupon_code??''),[note,setNote]=useState(initial?.note??'')
 const [query,setQuery]=useState(''),[customerQuery,setCustomerQuery]=useState('')
 const [busy,setBusy]=useState(false),[error,setError]=useState('')
 const [payment,setPayment]=useState('cod')
 const client=useQueryClient(),zones=useZones()
 const productSearch=useDebounce(query.trim().slice(0,100)),customerSearch=useDebounce(safeSearch(customerQuery))
 const products=useQuery({queryKey:['admin','draft-catalog',productSearch],queryFn:()=>result<Pick[]>(backend().rpc('search_draft_order_catalog',{search_term:productSearch}))})
 const customers=useQuery({queryKey:['admin','draft-customers',customerSearch],enabled:!!customerSearch,
  queryFn:()=>result<Customer[]>(backend().from('admin_customers').select('id,name,email,phone').eq('active',true)
   .or(['name','email','phone'].map(key=>key+'.ilike.%'+customerSearch+'%').join(',')).order('name').limit(12))})
 const digitalOnly=lines.length>0&&lines.every(line=>line.requires_shipping===false)
 const deliveryOptions=digitalOnly?[digitalZone]:zones.data?.filter(zone=>address.district==='Dhaka'?['dhaka','express'].includes(zone.id):!!address.district&&zone.id==='outside')??[]
 const zone=deliveryOptions.find(row=>row.id===delivery)??deliveryOptions[0]
 const quote=useQuery({queryKey:['admin','draft-quote',lines,zone?.id,coupon,customerId,address.phone],enabled:!!zone&&lines.length>0,retry:false,
  queryFn:()=>result<DraftQuote>(backend().rpc('quote_draft_order',{draft_lines:lines,draft_zone:zone!.id,draft_coupon:coupon,buyer_id:customerId||null,phone:address.phone??null}))})
 function add(item:Pick,variant?:Variant) {
  const line={product_id:item.id,variant_id:variant?.id??'',quantity:1,name:item.name+(variant?' · '+variant.name:''),sku:variant?.sku??item.sku,
   price:variant?.price??item.price,requires_shipping:item.requires_shipping}
  if(lines.some(row=>lineKey(row)===lineKey(line)))return
  setLines(rows=>[...rows,line])
 }
 function updateAddress(key:keyof Address,value:string){setAddress(row=>({...row,[key]:value,...(key==='division'?{district:''}:{})}))}
 function chooseCustomer(customer:Customer){
  setCustomerId(customer.id)
  setAddress(row=>({...row,name:customer.name,email:customer.email,phone:customer.phone||row.phone||''}))
  setCustomerQuery('')
 }
 async function save(complete:boolean) {
  setError('')
  let draftAddress=address
  if(complete){
   const validated=addressSchema.safeParse({...address,postal_code:address.postal_code??''})
   if(!validated.success){setError('Enter a complete contact and delivery address.');return}
   if(!quote.data||!zone){setError('Add available products and select a delivery method.');return}
   draftAddress=validated.data
  }
  if(lines.some(line=>!Number.isInteger(line.quantity)||line.quantity<1||line.quantity>99)){setError('Enter a quantity from 1 to 99 for each line.');return}
  setBusy(true)
  try {
   const saved=await result<Draft>(backend().rpc('save_draft_order',{
    draft_id:draft?.id??null,draft_lines:lines,draft_address:draftAddress,draft_zone:zone?.id??null,
    buyer_id:customerId||null,draft_coupon:coupon,draft_note:note,expected_updated_at:draft?.updated_at??null
   }))
   setDraft(saved)
   if(complete){
    const placed=await result<{id:string;number:string}>(backend().rpc('complete_draft_order',{draft_id:saved.id,payment_method:payment,
     expected_updated_at:saved.updated_at,expected_total:quote.data?.total}))
    await client.invalidateQueries({predicate:q=>['admin','products','product','quote'].includes(String(q.queryKey[0]))})
    toast.success('Order '+placed.number+' created');onOpenOrder(placed.id)
   }else{
    await client.invalidateQueries({queryKey:['admin','draft-orders']})
    toast.success('Draft saved');onClose()
   }
  }catch(e){setError(message(e));if(complete&&zone&&lines.length)void quote.refetch()}finally{setBusy(false)}
 }
 const fields=[['name','Full name','text'],['email','Email','email'],['phone','Mobile phone','tel'],['upazila','Upazila / thana','text'],
  ['area','Area','text'],['full_address','Full address','text'],['postal_code','Postal code','text']] as const
 const priceFor=(line:DraftLine)=>quote.data?.items.find(item=>item.product_id===line.product_id&&(item.variant_id??'')===line.variant_id)?.price??line.price
 return <div className="draft-editor">
  <div className="product-editor-heading"><h2>{initial?'Edit draft order':'New draft order'}</h2><Button className="outline" disabled={busy} onClick={onClose}>Back to drafts</Button></div>
  <div className="draft-editor-grid">
   <div className="form-stack">
    <section className="panel form-stack">
     <h3>Products</h3>
     <label>Search products<div className="input-icon"><Search size={17}/><input type="search" value={query} onChange={e=>setQuery(e.target.value)} placeholder="Name, SKU or barcode"/></div></label>
     {products.error&&<ErrorText>{message(products.error)}</ErrorText>}
     <div className="draft-picker">{products.data?.map(item=>item.variants.length?<details key={item.id}><summary>{item.name}</summary>
      {item.variants.map(variant=><Button key={variant.id} className="plain" disabled={lines.length>=50||lines.some(line=>line.variant_id===variant.id)}
       onClick={()=>add(item,variant)}>Add {variant.name} · {money(variant.price)} · {variant.stock} sellable</Button>)}
     </details>:<Button key={item.id} className="plain" disabled={lines.length>=50||lines.some(line=>line.product_id===item.id)}
      onClick={()=>add(item)}>Add {item.name} · {money(item.price)} · {item.stock} sellable</Button>)}</div>
     {products.isSuccess&&!products.data.length&&<p className="muted">No products found.</p>}
     {lines.map(line=><div className="draft-line" key={lineKey(line)}>
      <span><strong>{line.name}</strong><small className="unit-price muted">{money(priceFor(line))} each</small></span>
      <label>Quantity<input type="number" min={1} max={99} value={line.quantity||''} onChange={e=>setLines(rows=>rows.map(row=>lineKey(row)===lineKey(line)?{...row,quantity:Number(e.target.value)}:row))}/></label>
      <strong>{money(priceFor(line)*line.quantity)}</strong>
      <Button className="plain" onClick={()=>setLines(rows=>rows.filter(row=>lineKey(row)!==lineKey(line)))}>Remove</Button>
     </div>)}
    </section>
    <section className="panel form-stack">
     <h3>Customer and address</h3>
     <label>Find existing customer<input type="search" value={customerQuery} onChange={e=>setCustomerQuery(e.target.value)} placeholder="Name, email or phone"/></label>
     {customers.error&&<ErrorText>{message(customers.error)}</ErrorText>}
     {customerSearch&&<div className="draft-picker">{customers.data?.map(customer=><Button key={customer.id} className="plain" onClick={()=>chooseCustomer(customer)}>{customer.name} · {customer.email}</Button>)}
      {customers.isSuccess&&!customers.data.length&&<p className="muted">No customer found.</p>}</div>}
     {customerId&&<div className="button-row"><small>Linked to a customer account</small><Button className="plain" onClick={()=>setCustomerId('')}>Use guest checkout</Button></div>}
     <div className="admin-form-grid">
      {fields.slice(0,3).map(([key,label,type])=><label key={key}>{label}<input type={type} value={address[key]??''} onChange={e=>updateAddress(key,e.target.value)}/></label>)}
      <label>Division<select aria-label="Division" value={address.division??''} onChange={e=>updateAddress('division',e.target.value)}>
       <option value="">Choose division</option>{Object.keys(regions).map(region=><option key={region}>{region}</option>)}</select></label>
      <label>District<select aria-label="District" value={address.district??''} onChange={e=>updateAddress('district',e.target.value)}>
       <option value="">Choose district</option>{(regions[address.division??'']??[]).map(district=><option key={district}>{district}</option>)}</select></label>
      {fields.slice(3).map(([key,label,type])=><label key={key}>{label}<input type={type} value={address[key]??''} onChange={e=>updateAddress(key,e.target.value)}/></label>)}
     </div>
    </section>
   </div>
   <aside className="panel form-stack">
    <h3>Order summary</h3>
    <label>Delivery method<select aria-label="Delivery method" value={zone?.id??''} onChange={e=>setDelivery(e.target.value)}>
     {!zone&&<option value="">Choose a district first</option>}{deliveryOptions.map(option=><option key={option.id} value={option.id}>{option.label}</option>)}
    </select></label>
    <label>Coupon code<input value={coupon} maxLength={32} onChange={e=>setCoupon(e.target.value.trim().toUpperCase())}/></label>
    <label>Staff note<textarea rows={3} value={note} maxLength={2000} onChange={e=>setNote(e.target.value)}/></label>
    <Summary subtotal={lines.reduce((sum,line)=>sum+line.quantity*line.price,0)} totals={quote.data}/>
    {quote.error&&<ErrorText>{message(quote.error)}</ErrorText>}
    <label>Payment<select aria-label="Payment" value={payment} onChange={e=>setPayment(e.target.value)}><option value="cod">Cash on delivery</option><option value="manual">Mark as paid externally</option></select></label>
    {error&&<ErrorText>{error}</ErrorText>}
    <div className="button-row">
     <Button className="outline" disabled={busy} onClick={()=>void save(false)}>Save draft</Button>
     <Button className="primary" disabled={busy||!quote.data||quote.isFetching} onClick={()=>void save(true)}>Create order</Button>
    </div>
   </aside>
  </div>
 </div>
}

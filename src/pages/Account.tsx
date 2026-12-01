import { useState,type FormEvent } from 'react'
import { Link,Navigate,useLocation,useParams } from 'react-router-dom'
import { useQuery,useQueryClient } from '@tanstack/react-query'
import { Bell,Heart,KeyRound,LogOut,MapPin,Package,Star,UserRound } from 'lucide-react'
import { toast } from 'sonner'
import { backend,message,missingColumn,result } from '../api'
import { addressSchema,regions } from '../checkout'
import { Empty,ErrorText,Rating } from '../components/Catalog'
import { Seo } from '../components/Seo'
import { Button } from '../components/ui/button'
import { money,type Address,type Order } from '../model'
import { useStore } from '../session'
import { Timeline } from './Checkout'

const tabs=[['Profile','',UserRound],['Orders','orders',Package],['Wishlist','wishlist',Heart],['Addresses','addresses',MapPin],['Reviews','reviews',Star],['Notifications','notifications',Bell],['Password','password',KeyRound]] as const
const date=(iso:string)=>new Intl.DateTimeFormat('en-BD',{dateStyle:'medium',timeZone:'Asia/Dhaka'}).format(new Date(iso))
type Profile={name:string;email:string;phone:string}
type AddressRow={id:string;details:Address}
type CustomerReview={id:string;rating:number;comment:string;status:string;products?:{name:string;slug:string}|null}
type Notification={id:string;title:string;body:string;created_at:string;read_at:string|null}
type OrderDetail=Order&{tracking_code:string;subtotal:number;shipping:number;discount:number;tax:number;order_items:{id:string;name:string;sku:string;quantity:number;price:number;product_id?:string}[];order_status_history:{status:string;created_at:string}[];payments:{status:string}[]|{status:string}}

export default function Account(){
 const store=useStore(),{pathname}=useLocation(),{section}=useParams()
 if(store.loading)return <div className="container page"><div className="skeleton section-skeleton"/></div>
 if(!store.session)return <Navigate to={'/login?next='+encodeURIComponent(pathname)} replace/>
 if(section==='wishlist')return <Navigate to="/wishlist" replace/>
 const uid=store.session.user.id,title=tabs.find(tab=>tab[1]===(section??''))?.[0]??'Orders'
 return <div className="container page"><Seo title={title+' · My account'} noIndex/><h1>My account</h1><div className="account-grid">
  <nav className="panel account-nav" aria-label="My account">{tabs.map(([name,slug,Icon])=><Link key={name} to={slug==='wishlist'?'/wishlist':'/account'+(slug?'/'+slug:'')} className={(section??'')===slug?'active':''}><Icon size={18}/>{name}</Link>)}{store.staff&&<Link to="/admin">Admin dashboard</Link>}<button className="button plain" onClick={async()=>{try{await result(backend().auth.signOut())}catch(error){toast.error(message(error))}}}><LogOut size={17}/> Sign out</button></nav>
  <section className="panel"><h2>{title}</h2>
   {section==='orders'?<Orders uid={uid}/>:section==='addresses'?<Addresses uid={uid}/>:section==='reviews'?<CustomerReviews uid={uid}/>:section==='notifications'?<Notifications uid={uid}/>:section==='password'?<Password/>:!section?<ProfileForm uid={uid}/>:<Empty title="Page unavailable" text="Open your profile or orders from the account menu." link="/account" label="My account"/>}
  </section>
 </div></div>
}
function ProfileForm({uid}:{uid:string}){
 const client=useQueryClient()
 const query=useQuery({queryKey:['account','profile',uid],queryFn:()=>result<Profile>(backend().from('profiles').select('name,email,phone').eq('id',uid).single())})
 const [busy,setBusy]=useState(false)
 async function submit(event:FormEvent<HTMLFormElement>){
  event.preventDefault();const data=new FormData(event.currentTarget);setBusy(true)
  try{
   const name=String(data.get('name')).trim(),phone=String(data.get('phone')).trim()
   if(name.length<2||phone&&!/^(\+?88)?01[3-9]\d{8}$/.test(phone))throw new Error('Enter a name and a valid Bangladeshi mobile number.')
   await result(backend().from('profiles').update({name,phone}).eq('id',uid))
   await query.refetch();void client.invalidateQueries({queryKey:['checkout-profile',uid]});toast.success('Profile saved')
  }catch(error){toast.error(message(error))}finally{setBusy(false)}
 }
 if(query.error)return <ErrorText>{message(query.error)}</ErrorText>
 if(!query.data)return <p>Loading profile…</p>
 return <form className="form-stack" onSubmit={submit}><label>Full name<input name="name" defaultValue={query.data.name} minLength={2} maxLength={100} required/></label><label>Email address<input value={query.data.email} readOnly/></label><label>Phone<input name="phone" type="tel" autoComplete="tel" defaultValue={query.data.phone} maxLength={14}/></label><Button type="submit" className="primary" disabled={busy}>Save profile</Button></form>
}
function Orders({uid}:{uid:string}){
 const {orderId}=useParams()
 const [page,setPage]=useState(0)
 const orders=useQuery({queryKey:['account','orders',uid,page],enabled:!orderId,queryFn:()=>result<Order[]>(backend().from('orders').select('id,number,status,total,created_at').eq('user_id',uid).order('created_at',{ascending:false}).range(page*20,page*20+19))})
 const detail=useQuery({queryKey:['account','order',uid,orderId],enabled:!!orderId,queryFn:async()=>{
  const order=(includeTax:boolean)=>backend().from('orders').select(
   'id,number,status,total,created_at,address,payment_method,delivery_zone,tracking_code,subtotal,discount,shipping,'+(includeTax?'tax,':'')+
   'order_items(id,name,sku,quantity,price,product_id),order_status_history(status,created_at),payments(status)'
  ).eq('user_id',uid).eq('id',orderId!).maybeSingle()
  const response=await order(true)
  return result<OrderDetail|null>(missingColumn(response.error,'tax')?order(false):response)
 }})
 if(orderId){
  if(detail.error)return <ErrorText>{message(detail.error)}</ErrorText>
  if(detail.isPending)return <p>Loading order…</p>
  const o=detail.data
  if(!o)return <p>Order unavailable.</p>
  const payment=Array.isArray(o.payments)?o.payments[0]?.status:o.payments?.status
  return <div className="order-detail"><Link to="/account/orders">All orders</Link><h3>{o.number} · {o.status}</h3><p>{date(o.created_at)} · {money(o.total)}</p><div>{o.order_items.map(item=><p className="checkout-item" key={item.id}>{item.name} × {item.quantity}<strong>{money(item.price*item.quantity)}</strong></p>)}</div>{o.tax>0&&<p>VAT {money(o.tax)}</p>}{o.delivery_zone==='digital'?<p>No shipping required</p>:<p>Delivery to {o.address.name}, {o.address.full_address}, {o.address.district}</p>}<p>Payment {payment??'pending'}</p><p>Tracking code <code>{o.tracking_code}</code></p><Link className="button outline" to={'/track-order?order='+o.number}>Track order</Link><Timeline history={[...o.order_status_history].sort((a,b)=>a.created_at.localeCompare(b.created_at))}/></div>
 }
 if(orders.error)return <ErrorText>{message(orders.error)}</ErrorText>
 if(orders.isPending)return <p>Loading orders…</p>
 return <>{!orders.data?.length?<p>No orders on this page.</p>:orders.data.map(o=><Link className="account-row" key={o.id} to={'/account/orders/'+o.id}><span><strong>{o.number}</strong><small>{date(o.created_at)}</small></span><span>{o.status}</span><strong>{money(o.total)}</strong></Link>)}{(page>0||orders.data?.length===20)&&<div className="pagination"><Button className="outline" disabled={!page} onClick={()=>setPage(page-1)}>Previous</Button><Button className="outline" disabled={orders.data?.length!==20} onClick={()=>setPage(page+1)}>Next</Button></div>}</>
}
function Addresses({uid}:{uid:string}){
 const client=useQueryClient()
 const profile=useQuery({queryKey:['account','profile',uid],queryFn:()=>result<Profile>(backend().from('profiles').select('name,email,phone').eq('id',uid).single())})
 const query=useQuery({queryKey:['account','addresses',uid],queryFn:()=>result<AddressRow[]>(backend().from('addresses').select('id,details').eq('user_id',uid).order('created_at',{ascending:false}))})
 const [edit,setEdit]=useState<AddressRow|null>(null),[show,setShow]=useState(false),[division,setDivision]=useState(''),[busy,setBusy]=useState(false)
 const columns=[['name','Name'],['phone','Phone'],['email','Email'],['upazila','Upazila / thana'],['area','Area'],['full_address','Full address'],['postal_code','Postal code']] as const
 async function refresh(){await query.refetch();void client.invalidateQueries({queryKey:['checkout-addresses',uid]})}
 async function submit(e:FormEvent<HTMLFormElement>){
  e.preventDefault()
  const parsed=addressSchema.safeParse(Object.fromEntries(new FormData(e.currentTarget)))
  if(!parsed.success){toast.error(parsed.error.issues[0].message);return}
  setBusy(true)
  try{const table=backend().from('addresses');await result(edit?table.update({details:parsed.data}).eq('id',edit.id).eq('user_id',uid):table.insert({user_id:uid,details:parsed.data}));setShow(false);await refresh();toast.success('Address saved')}catch(error){toast.error(message(error))}finally{setBusy(false)}
 }
 async function remove(id:string){
  setBusy(true)
  try{await result(backend().from('addresses').delete().eq('id',id).eq('user_id',uid));await refresh();toast.success('Address removed')}catch(error){toast.error(message(error))}finally{setBusy(false)}
 }
 const details=edit?.details
 return <>
  {query.error&&<ErrorText>{message(query.error)}</ErrorText>}
  {query.data?.map(a=><article key={a.id} className="account-row"><span><strong>{a.details.name}</strong><small>{a.details.full_address}, {a.details.area}, {a.details.district}</small></span><span className="button-row"><Button className="outline" disabled={busy} onClick={()=>{setEdit(a);setDivision(a.details.division);setShow(true)}}>Edit</Button><Button className="plain" disabled={busy} onClick={()=>void remove(a.id)}>Remove</Button></span></article>)}
  {!show?<Button className="primary" onClick={()=>{setEdit(null);setDivision('');setShow(true)}}>Add address</Button>:<form key={edit?.id??'new'} className="form-stack" onSubmit={submit}>
   {columns.map(([key,name])=><label key={key}>{name}<input name={key} required={key!=='postal_code'} type={key==='email'?'email':key==='phone'?'tel':'text'} defaultValue={details?.[key]??(key==='name'||key==='phone'||key==='email'?profile.data?.[key]:'')??''}/></label>)}
   <div className="two-cols"><label>Division<select name="division" required value={division} onChange={e=>setDivision(e.target.value)}><option value="">Select division</option>{Object.keys(regions).map(r=><option key={r}>{r}</option>)}</select></label><label>District<select key={division} name="district" required defaultValue={details?.division===division?details?.district:''}><option value="">Select district</option>{regions[division]?.map(r=><option key={r}>{r}</option>)}</select></label></div>
   <div className="button-row"><Button className="primary" type="submit" disabled={busy}>Save address</Button><Button className="outline" disabled={busy} onClick={()=>setShow(false)}>Cancel</Button></div>
  </form>}
 </>
}
function CustomerReviews({uid}:{uid:string}){
 const query=useQuery({queryKey:['account','reviews',uid],queryFn:()=>result<CustomerReview[]>(backend().from('reviews').select('id,rating,comment,status').eq('user_id',uid).order('created_at',{ascending:false}).limit(100))})
 if(query.error)return <ErrorText>{message(query.error)}</ErrorText>
 if(query.isPending)return <p>Loading reviews…</p>
 return query.data?.length?<div className="review-grid">{query.data.map(r=><article key={r.id}><Rating value={r.rating}/><p>{r.comment}</p><strong>{r.status}</strong></article>)}</div>:<p>Reviews can be submitted from a product page after delivery.</p>
}
function Notifications({uid}:{uid:string}){
 const query=useQuery({queryKey:['account','notifications',uid],queryFn:()=>result<Notification[]>(backend().from('notifications').select('*').eq('user_id',uid).order('created_at',{ascending:false}).limit(100))})
 if(query.error)return <ErrorText>{message(query.error)}</ErrorText>
 if(query.isPending)return <p>Loading notifications…</p>
 return <>{query.data?.length?query.data.map(n=><article className={'account-row '+(!n.read_at?'unread':'')} key={n.id}><span><strong>{n.title}</strong><small>{n.body}</small></span><span>{date(n.created_at)}</span></article>):<p>You have no notifications.</p>}{query.data?.some(n=>!n.read_at)&&<Button className="outline" onClick={async()=>{try{await result(backend().rpc('mark_notifications_read'));await query.refetch()}catch(error){toast.error(message(error))}}}>Mark all read</Button>}</>
}
function Password(){
 const [busy,setBusy]=useState(false)
 async function submit(e:FormEvent<HTMLFormElement>){
  e.preventDefault();const form=e.currentTarget,data=new FormData(form),password=String(data.get('password'));setBusy(true)
  try{if(password!==data.get('confirm'))throw new Error('The passwords do not match.');await result(backend().auth.updateUser({password}));form.reset();toast.success('Password updated')}catch(error){toast.error(message(error))}finally{setBusy(false)}
 }
 return <form className="form-stack" onSubmit={submit}><label>New password<input required type="password" minLength={8} maxLength={128} name="password" autoComplete="new-password"/></label><label>Confirm password<input required type="password" minLength={8} maxLength={128} name="confirm" autoComplete="new-password"/></label><Button type="submit" className="primary" disabled={busy}>Change password</Button></form>
}


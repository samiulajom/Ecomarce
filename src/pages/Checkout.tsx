import { useRef,useState } from 'react'
import { Link,useSearchParams } from 'react-router-dom'
import { useForm,useWatch } from 'react-hook-form'
import { useQuery,useQueryClient } from '@tanstack/react-query'
import { Check,ChevronRight,CreditCard,PackageCheck,Truck } from 'lucide-react'
import { backend,message,result,supabase,useSettings,useZones } from '../api'
import { addressSchema,digitalZone,payments,regions,useCartProducts,useQuote,type Receipt } from '../checkout'
import { Empty,ErrorText } from '../components/Catalog'
import { Seo } from '../components/Seo'
import { Button } from '../components/ui/button'
import { localGet,localSet,money,unitPrice,type Address } from '../model'
import { useStore } from '../session'
import { Summary } from './Cart'

const steps=['Customer','Address','Delivery','Payment','Confirmation']
const customerFields=['name','phone','email'] as const
const addressFields=['division','district','upazila','area','full_address','postal_code'] as const
const labels:Record<keyof Address,string>={name:'Full name',phone:'Mobile phone',email:'Email',division:'Division',district:'District',upazila:'Upazila / thana',area:'Area',full_address:'Full address',postal_code:'Postal code (optional)'}
const autoComplete:Partial<Record<keyof Address,string>>={name:'name',phone:'tel',email:'email',full_address:'street-address',postal_code:'postal-code'}
type Tracking={number:string;status:string;created_at:string;payment_method:string;payment_status:string;total:number;history:{status:string;created_at:string}[]}
const dateFormat=new Intl.DateTimeFormat('en-BD',{dateStyle:'medium',timeStyle:'short',timeZone:'Asia/Dhaka'})
const receiptRead=():Receipt|null=>{try{return JSON.parse(sessionStorage.getItem('dh-receipt')??'null')}catch{return null}}
function saveReceipt(receipt:Receipt){sessionStorage.setItem('dh-receipt',JSON.stringify(receipt));sessionStorage.setItem('dh-track-'+receipt.number,receipt.tracking_code)}
async function requestKey(payload:unknown){
 const digest=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(JSON.stringify(payload)))
 const hash=Array.from(new Uint8Array(digest),n=>n.toString(16).padStart(2,'0')).join('')
 const existing=sessionStorage.getItem('dh-checkout-'+hash)
 if(existing)return existing
 const key=crypto.randomUUID()
 sessionStorage.setItem('dh-checkout-'+hash,key)
 return key
}
export default function Checkout() {
 const store=useStore(),client=useQueryClient()
 const uid=store.session?.user.id
 const [step,setStep]=useState(0),[delivery,setDelivery]=useState(''),[method,setMethod]=useState('cod')
 const [receipt,setReceipt]=useState<Receipt|null>(null),[busy,setBusy]=useState(false),[error,setError]=useState('')
 const submitting=useRef(false)
 const [coupon,setCoupon]=useState(()=>localGet('coupon',''))
 const zones=useZones(),settings=useSettings()
 const profile=useQuery({queryKey:['checkout-profile',uid],enabled:!!uid,queryFn:()=>result<{name:string;phone:string;email:string}>(backend().from('profiles').select('name,phone,email').eq('id',uid!).single())})
 const savedAddresses=useQuery({queryKey:['checkout-addresses',uid],enabled:!!uid,queryFn:()=>result<{id:string;details:Address}[]>(backend().from('addresses').select('id,details').eq('user_id',uid!).order('created_at',{ascending:false}))})
 const form=useForm<Address>({defaultValues:{name:'',phone:'',email:store.session?.user.email??'',division:'',district:'',upazila:'',area:'',full_address:'',postal_code:''}})
 const [division,district,phone]=useWatch({control:form.control,name:['division','district','phone']})
 const {products,entries,digitalOnly,subtotal}=useCartProducts(store.lines)
 const eligible=digitalOnly?[digitalZone]:zones.data?.filter(z=>district==='Dhaka'?['dhaka','express'].includes(z.id):z.id==='outside')??[]
 const zone=eligible.find(z=>z.id===delivery)??eligible[0]
 const quote=useQuote(store.lines,products.data,district?zone:undefined,coupon,phone)
 const available=settings.data?.payments?.filter(m=>m in payments)??[]
 const freeOrder=quote.data?.total===0
 const selected=freeOrder?'free':available.includes(method)?method:available[0]
 const paymentLabel=freeOrder?'No payment required':selected?payments[selected]:''
 const pending=store.loading||store.cartLoading||store.lines.length>0&&products.isPending

 function validate(only?:readonly (keyof Address)[]) {
  form.clearErrors()
  const fields=only??[...customerFields,...addressFields]
  const validated=addressSchema.safeParse(form.getValues())
  if(validated.success)return validated.data
  let invalid=false
  validated.error.issues.forEach(issue=>{
   const field=issue.path[0] as keyof Address
   if(fields.includes(field)){invalid=true;form.setError(field,{message:issue.message})}
  })
  if(invalid)return null
  return form.getValues()
 }
 async function payment(r:Receipt) {
  const {url}=await result<{url:string}>(backend().functions.invoke('payments/start',{body:{number:r.number,tracking_code:r.tracking_code}}))
  window.location.assign(url)
 }
 async function submit(){
  setError('')
  if(step===0&&!validate(customerFields))return
  if(step===1&&!validate(addressFields))return
  if(step===2&&!zone){setError('Select an available delivery method.');return}
  if(step<4){setStep(step+1);return}
  if(submitting.current)return
  if(!supabase){setError('Connect Supabase to place an order. Your cart is saved on this device.');return}
  const address=validate()
  if(!address){setError('Check your contact and delivery details.');return}
  if(!zone||!quote.data||!selected){setError('An available delivery method, payment method and order total are required.');return}
  submitting.current=true;setBusy(true)
  try{
   const body={lines:store.lines,address,zone_id:zone.id,method:selected,coupon_code:coupon}
   const request_key=await requestKey([uid??null,body])
   const next=await result<Receipt>(backend().rpc('place_order',{...body,request_key}))
   saveReceipt(next);setReceipt(next);localSet('coupon','')
   await store.refreshCart()
   void client.invalidateQueries({predicate:query=>['products','product','quote'].includes(String(query.queryKey[0]))})
   void client.invalidateQueries({queryKey:['account']})
   if(next.method!=='cod'&&next.method!=='free')await payment(next)
  }catch(e){setError(message(e))}finally{submitting.current=false;setBusy(false)}
 }
 function field(name:keyof Address) {
  const problem=form.formState.errors[name]?.message
  const registration=form.register(name)
  const inputProps={id:'checkout-'+name,'aria-invalid':!!problem,'aria-describedby':problem?'checkout-error-'+name:undefined,...registration}
  let control
  if(name==='division'||name==='district'){
   const items=name==='division'?Object.keys(regions):regions[division]??[]
   control=<select {...inputProps} onChange={e=>{void registration.onChange(e);if(name==='division')form.setValue('district','')}}><option value="">Select {name}</option>{items.map(item=><option key={item}>{item}</option>)}</select>
  }else if(name==='full_address')control=<textarea {...inputProps} autoComplete="street-address"/>
  else control=<input {...inputProps} type={name==='email'?'email':name==='phone'?'tel':'text'} inputMode={name==='postal_code'?'numeric':undefined} autoComplete={autoComplete[name]}/>
  return <div className="checkout-field" key={name}><label htmlFor={inputProps.id}>{labels[name]}</label>{control}{problem&&<small id={"checkout-error-"+name} className="error">{problem}</small>}</div>
 }
 return <div className="container page"><Seo title="Checkout" noIndex/><div className="crumb"><Link to="/cart">Cart</Link><ChevronRight size={14}/> Checkout</div><h1>Checkout</h1>
  {receipt?<div className="panel receipt"><PackageCheck size={39}/><h2>{['cod','free'].includes(receipt.method)?'Order placed':'Order awaiting payment'}</h2><p>Order <strong>{receipt.number}</strong> · {money(receipt.total)}</p><p>Keep this tracking code for your records.</p><code>{receipt.tracking_code}</code>{error&&<ErrorText>{error}</ErrorText>}<div className="button-row"><Link className="button primary" to={'/track-order?order='+receipt.number}>Track order</Link>{!['cod','free'].includes(receipt.method)&&<Button className="outline" disabled={busy} onClick={async()=>{setBusy(true);try{await payment(receipt)}catch(e){setError(message(e))}finally{setBusy(false)}}}>Continue to payment</Button>}<Link className="button outline" to="/shop">Continue shopping</Link></div></div>
  :pending?<div className="skeleton section-skeleton"/>
  :!store.lines.length?<Empty title="Your cart is empty" text="Add a product before checking out."/>
  :<><ol className="stepper">{steps.map((name,i)=><li key={name} className={i===step?'active':i<step?'complete':''} aria-current={i===step?'step':undefined}><span>{i<step?<Check size={15}/>:i+1}</span>{name}</li>)}</ol>
   {!supabase&&<p className="notice">Store preview. Checkout requires a connected Supabase project.</p>}
   {store.syncError&&<ErrorText>{store.syncError}</ErrorText>}
   <div className="checkout-grid">
    <form className="panel form-stack" noValidate onSubmit={e=>{e.preventDefault();void submit()}}>
     <h2>{['Customer information',digitalOnly?'Billing address':'Shipping address','Delivery method','Payment method','Confirm order'][step]}</h2>
     {step===0&&<>{profile.data&&<Button className="outline" onClick={()=>{const p=profile.data!;form.setValue('name',p.name);form.setValue('email',p.email);form.setValue('phone',p.phone)}}>Use my profile</Button>}{customerFields.map(field)}</>}
     {step===1&&<>{!!savedAddresses.data?.length&&<label>Use a saved address<select defaultValue="" onChange={e=>{const a=savedAddresses.data?.find(row=>row.id===e.target.value)?.details;if(a)form.reset(a)}}><option value="">Choose a saved address</option>{savedAddresses.data.map(a=><option value={a.id} key={a.id}>{a.details.area}, {a.details.district}</option>)}</select></label>}{addressFields.map(field)}</>}
     {step===2&&(digitalOnly?<p>{digitalZone.label}</p>:<>{eligible.map(z=><label className="radio-card" key={z.id}><input type="radio" name="delivery" checked={z.id===zone?.id} onChange={()=>setDelivery(z.id)}/><Truck size={21}/><span>{z.label}<small>{z.estimate}</small></span><strong>{money(z.fee)}</strong></label>)}{!eligible.length&&<ErrorText>No delivery options are available for this address.</ErrorText>}</>)}
     {step===3&&(freeOrder?<p>{paymentLabel}</p>:<>{available.map(m=><label className="radio-card" key={m}><input type="radio" name="payment" checked={selected===m} onChange={()=>setMethod(m)}/><CreditCard size={21}/><span>{payments[m]}<small>{m==='cod'?(digitalOnly?'Payment arranged by the store.':'Pay when your order arrives.'):'Continue to secure hosted checkout.'}</small></span></label>)}{!available.length&&<ErrorText>Payment methods are currently unavailable.</ErrorText>}</>)}
     {step===4&&<div className="confirmation-details"><p><strong>{form.getValues('name')}</strong> · {phone}</p><p>{form.getValues('full_address')}, {form.getValues('area')}, {district}</p><p>{zone?.label} · {paymentLabel}</p></div>}
     {error&&<ErrorText>{error}</ErrorText>}
     <div className="button-row">{step>0&&<Button className="outline" disabled={busy} onClick={()=>{setError('');setStep(step-1)}}>Back</Button>}<Button type="submit" className="primary" disabled={busy||step===4&&(!quote.data||!selected||!!store.syncError)}>{busy?'Placing order…':step===4?'Place order':'Continue'}</Button></div>
    </form>
    <aside className="panel"><h2>Your order</h2>{entries.map(({line,product,variant,price})=><p className="checkout-item" key={line.product_id+line.variant_id}><span>{product?.name??'Unavailable item'}{variant?' · '+variant.name:''}{unitPrice(price,variant?.unit_pricing??product?.unit_pricing)&&<small className="muted unit-price">{unitPrice(price,variant?.unit_pricing??product?.unit_pricing)}</small>}</span><strong>× {line.quantity}</strong></p>)}<Summary totals={quote.data} subtotal={subtotal}/>
    {quote.error&&<ErrorText>{message(quote.error)}</ErrorText>}
    {coupon&&<Button className="plain" onClick={()=>{setCoupon('');localSet('coupon','')}}>Remove coupon {coupon}</Button>}</aside>
   </div></>}
 </div>
}
export function Timeline({history}:{history:{status:string;created_at:string}[]}) {
 return <ol className="timeline">{history.map((item,i)=><li key={item.status+item.created_at+i}><strong>{item.status}</strong><span>{dateFormat.format(new Date(item.created_at))}</span></li>)}</ol>
}
export function TrackOrder() {
 const [params,setParams]=useSearchParams()
 const number=params.get('order')??''
 const [draft,setDraft]=useState(number),[code,setCode]=useState(()=>number?sessionStorage.getItem('dh-track-'+number)??'':'')
 const [submitted,setSubmitted]=useState(()=>number?sessionStorage.getItem('dh-track-'+number)??'':'')
 const {session}=useStore()
 const query=useQuery({queryKey:['tracking',number,submitted,session?.user.id],enabled:!!number&&!!(submitted||session),retry:false,
  queryFn:()=>result<Tracking|null>(backend().rpc('track_order',{order_number:number,code:submitted||null}))})
 const stored=receiptRead()
 const [paymentError,setPaymentError]=useState(''),[paying,setPaying]=useState(false)
 async function retryPayment(){
  setPaying(true);setPaymentError('')
  try{
   const {url}=await result<{url:string}>(backend().functions.invoke('payments/start',{body:{number,tracking_code:submitted}}))
   window.location.assign(url)
  }catch(e){setPaymentError(message(e))}finally{setPaying(false)}
 }
 return <div className="container page narrow"><Seo title="Track order" noIndex/><h1>Track your order</h1><p className="page-intro">Enter your order number and the tracking code from your confirmation.</p>
  <form className="panel form-stack" onSubmit={e=>{e.preventDefault();const order=draft.trim().toUpperCase();const key=code.trim();if(key)sessionStorage.setItem('dh-track-'+order,key);setSubmitted(key);setParams({order});if(number===order&&submitted===key)void query.refetch()}}>
   <label>Order number<input required placeholder="DH-2026-000001" value={draft} onChange={e=>setDraft(e.target.value)} maxLength={24}/></label>
   <label>Tracking code<input required={!session} value={code} onChange={e=>setCode(e.target.value)} maxLength={36} pattern="[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}"/></label>
   <Button className="primary" type="submit">Track order</Button>
  </form>
  {query.isFetching&&<p>Checking your order…</p>}{query.error&&<ErrorText>{message(query.error)}</ErrorText>}{query.isSuccess&&!query.data&&<ErrorText>No order matches these details.</ErrorText>}
  {query.data&&<section className="panel tracking-result"><h2>{query.data.number}</h2><p>{query.data.status} · {money(query.data.total)}</p><p>Payment {query.data.payment_status}</p><Timeline history={query.data.history}/>
   {query.data.status==='Pending'&&query.data.payment_method!=='cod'&&query.data.payment_status!=='paid'&&!!submitted&&<Button className="primary" disabled={paying} onClick={()=>void retryPayment()}>Continue payment</Button>}
   {stored?.number===number&&<p>Tracking code <code>{stored.tracking_code}</code></p>}{paymentError&&<ErrorText>{paymentError}</ErrorText>}
  </section>}
 </div>
}


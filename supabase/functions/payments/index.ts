import { createClient } from 'npm:@supabase/supabase-js@2'

const env=(key:string)=>Deno.env.get(key)??''
const supabaseUrl=env('SUPABASE_URL')
const service=createClient(supabaseUrl,env('SUPABASE_SERVICE_ROLE_KEY'),{auth:{persistSession:false,autoRefreshToken:false}})
const storefront=env('SITE_URL').replace(/\/$/,'')
const functionUrl=(env('PAYMENT_CALLBACK_URL')||supabaseUrl+'/functions/v1/payments').replace(/\/$/,'')
const host=env('SSLCOMMERZ_LIVE')==='true'?'securepay.sslcommerz.com':'sandbox.sslcommerz.com'
const credentials={store_id:env('SSLCOMMERZ_STORE_ID'),store_passwd:env('SSLCOMMERZ_STORE_PASSWORD')}
const numberFormat=/^DH-[0-9]{4}-[0-9]{6,19}$/
const uuidFormat=/^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i

type Prepared={url?:string;id?:string;number:string;total:number;method:string;address:Record<string,string>;requires_shipping?:boolean}
type GatewaySession={status:string;GatewayPageURL?:string}
type GatewayValidation={status:string;tran_id:string;value_a:string;currency:string;amount:string;bank_tran_id:string;risk_level:string|number}
interface PaymentGateway {
 start(order:Prepared,attempt:string):Promise<string>
 verify(validationId:string):Promise<GatewayValidation>
}

class SSLCommerz implements PaymentGateway {
 async start(order:Prepared,attempt:string) {
  const a=order.address
  const physical=order.requires_shipping!==false
  const data=new URLSearchParams({...credentials,tran_id:order.number,total_amount:Number(order.total).toFixed(2),currency:'BDT',
   success_url:functionUrl+'/return',fail_url:functionUrl+'/failed?attempt='+attempt,cancel_url:functionUrl+'/cancelled?attempt='+attempt,ipn_url:functionUrl+'/ipn',
   cus_name:a.name.slice(0,50),cus_email:a.email.slice(0,50),cus_phone:a.phone,cus_add1:a.full_address.slice(0,50),
   cus_add2:a.area.slice(0,50),cus_city:a.district,cus_state:a.division,cus_postcode:a.postal_code||'0000',cus_country:'Bangladesh',
   shipping_method:physical?'YES':'NO',
   ...(physical?{ship_name:a.name.slice(0,50),ship_add1:a.full_address.slice(0,50),ship_add2:a.area.slice(0,50),
    ship_city:a.district,ship_state:a.division,ship_postcode:a.postal_code||'0000',ship_country:'Bangladesh'}:{}),
   product_name:physical?'DeshiHaat groceries':'DeshiHaat order',product_category:physical?'Grocery':'Digital',
   product_profile:physical?'general':'non-physical-goods',value_a:order.id!})
  const channel=order.method==='bkash'?env('SSLCOMMERZ_BKASH_CHANNEL')||'bkash':order.method==='nagad'?env('SSLCOMMERZ_NAGAD_CHANNEL')||'nagad':''
  if(channel)data.set('multi_card_name',channel)
  const response=await fetch('https://'+host+'/gwprocess/v4/api.php',{method:'POST',body:data,redirect:'error',signal:AbortSignal.timeout(12000)})
  if(!response.ok)throw new Error('Gateway session request failed')
  const value:GatewaySession=await response.json()
  if(value.status!=='SUCCESS'||!value.GatewayPageURL)throw new Error('Gateway rejected the session')
  const gateway=new URL(value.GatewayPageURL)
  if(gateway.protocol!=='https:'||!['sandbox.sslcommerz.com','securepay.sslcommerz.com','pay.sslcommerz.com','checkout.sslcommerz.com'].includes(gateway.hostname))throw new Error('Unexpected gateway URL')
  return gateway.href
 }
 async verify(validationId:string) {
  const url=new URL('https://'+host+'/validator/api/validationserverAPI.php')
  url.search=new URLSearchParams({...credentials,val_id:validationId,format:'json',v:'1'}).toString()
  const response=await fetch(url,{redirect:'error',signal:AbortSignal.timeout(12000)})
  if(!response.ok)throw new Error('Gateway verification failed')
  return await response.json() as GatewayValidation
 }
}
const gateway:PaymentGateway=new SSLCommerz()
function json(data:unknown,status=200){
 return new Response(JSON.stringify(data),{status,headers:{'Content-Type':'application/json','Cache-Control':'no-store'}})
}
function redirect(number:string){
 const target=new URL('/track-order',storefront)
 if(numberFormat.test(number))target.searchParams.set('order',number)
 return new Response(null,{status:303,headers:{Location:target.href,'Cache-Control':'no-store','Referrer-Policy':'no-referrer'}})
}
async function start(request:Request){
 const input=await request.json() as {number?:string;tracking_code?:string}
 if(!numberFormat.test(input.number??'')||!uuidFormat.test(input.tracking_code??''))return json({error:'Invalid order reference'},400)
 const lease=crypto.randomUUID()
 const {data,error}=await service.rpc('gateway_prepare',{order_number:input.number,code:input.tracking_code,lease})
 if(error)return json({error:'Payment cannot be started. Check the order status and retry shortly.'},409)
 const order=data as Prepared
 if(order.url)return json({url:order.url})
 try{
  const url=await gateway.start(order,lease)
  const {error}=await service.from('gateway_sessions').update({gateway_url:url,url_expires_at:new Date(Date.now()+25*60000).toISOString(),lease_until:null}).eq('order_id',order.id!).eq('lease_id',lease)
  if(error)throw error
  return json({url})
 }catch{
  await service.from('gateway_sessions').update({lease_until:null}).eq('order_id',order.id!).eq('lease_id',lease)
  return json({error:'The payment gateway is unavailable. Try again from order tracking.'},502)
 }
}
Deno.serve(async request=>{
 const route=new URL(request.url).pathname.split('/').pop()
 const origin=request.headers.get('origin')
 const cors={
  'Access-Control-Allow-Origin':origin===storefront?storefront:'null',
  'Access-Control-Allow-Methods':'POST, OPTIONS',
  'Access-Control-Allow-Headers':'authorization, apikey, content-type, x-client-info, x-supabase-api-version',
  Vary:'Origin'
 }
 const withCors=(response:Response)=>{
  for(const [key,value] of Object.entries(cors))response.headers.set(key,value)
  return response
 }
 if(request.method==='OPTIONS')return withCors(new Response(null,{status:204}))
 if(request.method!=='POST')return json({error:'Method unavailable'},405)
 if(route==='expire'){
  const secret=env('PAYMENT_CRON_SECRET')
  if(!secret||request.headers.get('authorization')!=='Bearer '+secret)return json({error:'Unauthorized'},401)
  const {data,error}=await service.rpc('expire_unpaid_orders')
  return error?json({error:'Expiration failed'},500):json({cancelled:data})
 }
 if(!storefront||!credentials.store_id||!credentials.store_passwd)return withCors(json({error:'Online payments are unavailable'},503))
 try{
  if(route==='start'){
   if(origin&&origin!==storefront)return withCors(json({error:'Origin not allowed'},403))
   return withCors(await start(request))
  }
  if(!['return','ipn','failed','cancelled'].includes(route??''))return json({error:'Unknown route'},404)
  const form=await request.formData()
  const number=String(form.get('tran_id')??'')
  if(route==='failed'||route==='cancelled'){
   const attempt=new URL(request.url).searchParams.get('attempt')??''
   if(numberFormat.test(number)&&uuidFormat.test(attempt)){
    const order=await service.from('orders').select('id').eq('number',number).eq('status','Pending').maybeSingle()
    if(order.data)await service.from('gateway_sessions').update({gateway_url:null,url_expires_at:null,lease_until:null}).eq('order_id',order.data.id).eq('lease_id',attempt)
   }
   return redirect(number)
  }
  const validation=String(form.get('val_id')??'')
  if(!numberFormat.test(number)||!/^[A-Za-z0-9_-]{8,120}$/.test(validation))return route==='return'?redirect(number):json({error:'Invalid payment notice'},400)
  const verified=await gateway.verify(validation)
  if(!['VALID','VALIDATED'].includes(verified.status)||verified.currency!=='BDT'||verified.tran_id!==number||!uuidFormat.test(verified.value_a)||!Number.isFinite(Number(verified.amount)))return route==='return'?redirect(number):json({error:'Payment could not be verified'},422)
  const order=await service.from('orders').select('id,total').eq('id',verified.value_a).eq('number',number).single()
  if(order.error||Number(order.data.total)!==Number(verified.amount))return json({error:'Payment reference mismatch'},422)
  const recorded=await service.rpc('record_gateway_payment',{oid:order.data.id,verified_id:verified.bank_tran_id,verified_amount:Number(verified.amount),risky:String(verified.risk_level)!=='0'})
  if(recorded.error)throw recorded.error
  return route==='return'?redirect(number):json({verified:true})
 }catch{
  return withCors(json({error:'Payment service could not process this request'},502))
 }
})


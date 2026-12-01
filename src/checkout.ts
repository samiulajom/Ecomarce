import { z } from 'zod'
import { useQuery } from '@tanstack/react-query'
import { backend,result,supabase,useProductIds } from './api'
import { coupons } from './catalog'
import { priceOf,type Line,type Product,type Zone } from './model'

export const regions:Record<string,string[]> = {
 Dhaka:['Dhaka','Faridpur','Gazipur','Gopalganj','Kishoreganj','Madaripur','Manikganj','Munshiganj','Narayanganj','Narsingdi','Rajbari','Shariatpur','Tangail'],
 Chattogram:['Bandarban','Brahmanbaria','Chandpur','Chattogram','Cumilla',"Cox's Bazar",'Feni','Khagrachhari','Lakshmipur','Noakhali','Rangamati'],
 Rajshahi:['Bogura','Chapainawabganj','Joypurhat','Naogaon','Natore','Pabna','Rajshahi','Sirajganj'],
 Khulna:['Bagerhat','Chuadanga','Jashore','Jhenaidah','Khulna','Kushtia','Magura','Meherpur','Narail','Satkhira'],
 Barishal:['Barguna','Barishal','Bhola','Jhalokathi','Patuakhali','Pirojpur'],
 Sylhet:['Habiganj','Moulvibazar','Sunamganj','Sylhet'],
 Rangpur:['Dinajpur','Gaibandha','Kurigram','Lalmonirhat','Nilphamari','Panchagarh','Rangpur','Thakurgaon'],
 Mymensingh:['Jamalpur','Mymensingh','Netrokona','Sherpur']
}
export const addressSchema=z.object({
 name:z.string().trim().min(2).max(100),phone:z.string().trim().regex(/^(?:\+?88)?01[3-9]\d{8}$/,'Enter a valid Bangladeshi mobile number.'),
 email:z.email().trim().max(254),division:z.enum(['Dhaka','Chattogram','Rajshahi','Khulna','Barishal','Sylhet','Rangpur','Mymensingh']),
 district:z.string().trim().min(2).max(80),upazila:z.string().trim().min(2).max(80),area:z.string().trim().min(2).max(100),
 full_address:z.string().trim().min(5).max(300),postal_code:z.string().trim().regex(/^(\d{4})?$/,'Enter a four-digit postal code.').optional()
}).refine(a=>regions[a.division].includes(a.district),{path:['district'],message:'Select a district in this division.'})
export type Totals={subtotal:number;discount:number;shipping:number;tax?:number;total:number}
export const digitalZone:Zone={id:'digital',label:'No shipping required',fee:0,estimate:'',active:true}
export type Receipt={number:string;tracking_code:string;total:number;method:string}
export function useCartProducts(lines:Line[]) {
 const products=useProductIds(lines.map(l=>l.product_id))
 const entries=lines.map(line=>{
  const product=products.data?.find(p=>p.id===line.product_id)
  const variant=product?.variants?.find(v=>v.id===line.variant_id)
  const valid=!!product&&(!line.variant_id?!product.variants?.length:!!variant)
  return {line,product,variant,valid,stock:valid?(variant?.stock??product?.stock??0):0,price:valid?(variant?.price??priceOf(product!)):0}
 })
 const digitalOnly=entries.length>0&&entries.every(item=>item.valid&&item.product?.requires_shipping===false)
 return {entries,products,digitalOnly,subtotal:entries.reduce((total,item)=>total+item.price*item.line.quantity,0)}
}
export function previewQuote(lines:Line[],products:Product[],zone:Zone,code:string):Totals {
 const items=lines.map(line=>{
  const p=products.find(p=>p.id===line.product_id)
  const variant=p?.variants?.find(v=>v.id===line.variant_id)
  if(!p||(p.variants?.length&&!variant)||line.quantity>(variant?.stock??p.stock))throw new Error('One or more items are unavailable in this quantity.')
  return {p,total:(variant?.price??priceOf(p))*line.quantity}
 })
 const subtotal=items.reduce((sum,i)=>sum+i.total,0)
 const shippable=items.filter(item=>item.p.requires_shipping!==false)
 const shippingSubtotal=shippable.reduce((sum,item)=>sum+item.total,0)
 let shipping=!shippable.length||zone.free_threshold!=null&&shippingSubtotal>=zone.free_threshold?0:zone.fee
 let discount=0
 if(code) {
  const c=coupons.find(c=>c.code===code)
  if(!c)throw new Error('Coupon is invalid or expired.')
  if(subtotal<c.minimum)throw new Error('Coupon minimum order is ৳'+c.minimum+'.')
  const eligible=items.filter(({p})=>(!c.product_ids&&!c.category_ids)||c.product_ids?.includes(p.id)||c.category_ids?.includes(p.category_id??'')).reduce((sum,i)=>sum+i.total,0)
  if(!eligible)throw new Error('Coupon does not apply to these products.')
  if(c.kind==='delivery')shipping=0
  else discount=Math.round(Math.min(eligible,c.max_discount??eligible,c.kind==='percent'?eligible*c.amount/100:c.amount)*100)/100
 }
 return {subtotal,shipping,discount,total:subtotal-discount+shipping}
}
export function useQuote(lines:Line[],products:Product[]|undefined,zone:Zone|undefined,code:string,phone?:string) {
 return useQuery({queryKey:['quote',lines,zone,code,phone],enabled:!!(lines.length&&zone&&products),retry:false,
  queryFn:()=>supabase?result<Totals>(backend().rpc('checkout_quote',{lines,zone_id:zone!.id,coupon_code:code,phone:phone||null})):previewQuote(lines,products!,zone!,code)})
}
export const payments:Record<string,string>={cod:'Cash on delivery',bkash:'bKash',nagad:'Nagad',sslcommerz:'SSLCOMMERZ'}


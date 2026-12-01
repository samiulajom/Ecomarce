export type Category = { id:string; name:string; slug:string; image?:string; description?:string; parent_id?:string; sort_order:number }
export type Brand = { id:string; name:string; slug:string }
export type InventoryPolicy = 'deny'|'continue'|'untracked'
export type ProductStatus = 'active'|'draft'|'archived'|'unlisted'
export const productUnits = {
 g:{family:'weight',factor:1},kg:{family:'weight',factor:1000},ml:{family:'volume',factor:1},
 L:{family:'volume',factor:1000},cm:{family:'length',factor:1},m:{family:'length',factor:100},
 'm²':{family:'area',factor:1},piece:{family:'count',factor:1}
}
export type ProductUnit = keyof typeof productUnits
export type UnitPricing = {amount:number;base:number;unit:ProductUnit;base_unit?:ProductUnit}
export type ProductMedia = {type:'image'|'video'|'model';url:string;alt:string}
export type MetafieldType = 'text'|'multiline'|'number'|'date'|'boolean'|'url'
export type ProductMetafield = string|{type:MetafieldType;value:string}
export type Variant = { id:string; name:string; sku:string; price:number; stock:number; active?:boolean;
 options?:string[]; image?:string; compare_at?:number|null; unit_pricing?:UnitPricing;
 physical_stock?:number; inventory_policy?:InventoryPolicy }
export type Product = {
 id:string; name:string; slug:string; sku:string; category_id?:string; brand_id?:string;
 price:number; sale_price?:number|null; unit:string; image:string; stock:number;
 rating:number; review_count:number; sold:number; featured:boolean; best_seller:boolean;
 new_arrival:boolean; flash_sale:boolean; tags:string[]; description:string;
 short_description:string; specifications:Record<string,ProductMetafield>; created_at:string;
 seo_title?:string; seo_description?:string; images?:string[]; variants?:Variant[];
 status?:ProductStatus; collection_ids?:string[]; vendor?:string; product_type?:string; option_names?:string[]; option_values?:string[][];
 description_format?:'plain'|'formatted'; image_alt?:string; media?:ProductMedia[]; template?:'standard'|'compact';
 inventory_policy?:InventoryPolicy; physical_stock?:number; requires_shipping?:boolean; unit_pricing?:UnitPricing
}
export type Banner = { id:string; title:string; subtitle:string; cta:string; url:string; desktop_image:string; mobile_image?:string; sort_order:number; active:boolean; starts_at?:string|null; ends_at?:string|null }
export type Zone = { id:string; label:string; fee:number; estimate:string; free_threshold?:number|null; active:boolean }
export type Line = { product_id:string; variant_id:string; quantity:number }
export type Address = { name:string; phone:string; email:string; division:string; district:string; upazila:string; area:string; full_address:string; postal_code?:string }
export type Order = { id:string; number:string; status:string; total:number; created_at:string; address:Address; payment_method:string; delivery_zone:string }
export const statuses = ['Pending','Confirmed','Processing','Packed','Shipped','Out for Delivery','Delivered','Cancelled','Returned','Refunded']
export const money = (price:number) => '৳' + new Intl.NumberFormat('en-BD',{maximumFractionDigits:2}).format(price)
export const priceOf = (p:Product) => p.sale_price ?? p.price
export const discountOf = (p:Product) => p.variants?.length
 ? Math.max(...p.variants.map(v=>v.compare_at?Math.round((v.compare_at-v.price)/v.compare_at*100):0))
 : p.sale_price!=null&&p.price>0 ? Math.round((p.price-p.sale_price)/p.price*100) : 0
export function unitPrice(price:number,measure?:UnitPricing) {
 if(!measure||measure.amount<=0||measure.base<=0)return ''
 const baseUnit=measure.base_unit??measure.unit
 const actual=productUnits[measure.unit],base=productUnits[baseUnit]
 if(!actual||!base||actual.family!==base.family)return ''
 return money(price*measure.base*base.factor/(measure.amount*actual.factor))+' / '+measure.base+' '+baseUnit
}
export function mediaUrl(url:string) {
 if(!/^(https?:\/\/[^\s]+|\/[^/\s][^\s]*)$/i.test(url)||url.includes('\\'))return ''
 try{new URL(url,'https://example.com');return url}catch{return ''}
}
export function plainProductDescription(value:string) {
 return value.replace(/^## |^- /gm,'').replace(/\*\*([^*]+)\*\*/g,'$1').replace(/_([^_]+)_/g,'$1').replace(/\[([^\]]+)\]\([^)]+\)/g,'$1')
}
export const lineKey = (l:Pick<Line,'product_id'|'variant_id'>) => l.product_id+'/'+l.variant_id
export const origin = (import.meta.env?.VITE_SITE_URL || (typeof location !== 'undefined' ? location.origin : '')).replace(/\/$/,'')
export const photo = (src?:string) => src || '/images/hamper.jpg'
export const normalize = (s:string) => s.trim().toLowerCase()
export const slugify = (s:string) => normalize(s).replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'')
export function searchMatch(p:Product,q:string,categories:Category[],brands:Brand[]) {
 const text = normalize([p.name,p.sku,...p.tags,categories.find(c=>c.id===p.category_id)?.name,brands.find(b=>b.id===p.brand_id)?.name].join(' '))
 return normalize(q).split(/\s+/).every(word=>text.includes(word))
}
export function categoryIds(categories:Category[], root:string) {
 const ids=new Set([root]); let size=0
 while (size!==ids.size) {
  size=ids.size
  categories.forEach(c=>{if(c.parent_id&&ids.has(c.parent_id)) ids.add(c.id)})
 }
 return ids
}
export function safeLink(url:string) {
 return /^\/(?![/\\])[^\u0000-\u0020\u007f\\]*$/.test(url) ? url : '/shop'
}
export function localGet<T>(key:string,fallback:T):T {
 try {return JSON.parse(localStorage.getItem('dh-'+key)??'null')??fallback} catch {return fallback}
}
export function localSet(key:string,value:unknown) {
 try {localStorage.setItem('dh-'+key,JSON.stringify(value))} catch { /* Storage is unavailable. */ }
}


import { useState,type FormEvent } from 'react'
import { Link,Navigate,useNavigate,useParams } from 'react-router-dom'
import { useQueryClient } from '@tanstack/react-query'
import { BadgeCheck,ChevronRight,Heart,Share2,ShoppingBag,Truck } from 'lucide-react'
import { toast } from 'sonner'
import { backend,message,result,uploadImage,useBrands,useCategories,usePairings,useProduct,useProducts,useReviews } from '../api'
import { Empty,ErrorText,ProductGrid,Rating } from '../components/Catalog'
import { Seo } from '../components/Seo'
import { Button } from '../components/ui/button'
import { ProductGallery,productGallery } from '../components/ProductGallery'
import { ProductDescription } from '../components/ProductDescription'
import { ProductOptions } from '../components/ProductOptions'
import { mediaUrl,money,origin,plainProductDescription,priceOf,unitPrice,type Product,type ProductMetafield } from '../model'
import { useStore } from '../session'

export default function ProductPage() {
 const {slug=''}=useParams(), query=useProduct(slug)
 if(query.isPending)return <div className="container page"><div className="skeleton section-skeleton"/></div>
 if(query.error)return <div className="container page"><ErrorText>{message(query.error)}</ErrorText></div>
 if(!query.data)return <div className="container page"><Seo title="Product unavailable" noIndex/><Empty title="Product unavailable" text="Explore the shop for more pantry favourites."/></div>
 if(query.data.slug!==slug)return <Navigate to={'/product/'+query.data.slug} replace/>
 return <ProductDetail key={query.data.id} product={query.data}/>
}
function ProductDetail({product:p}:{product:Product}) {
 const store=useStore(),navigate=useNavigate(),brands=useBrands(),categories=useCategories()
 const brand=brands.data?.find(b=>b.id===p.brand_id)
 const category=categories.data?.find(c=>c.id===p.category_id)
 const related=useProducts({category:p.category_id,sort:'selling',limit:5},!!p.category_id)
 const combos=usePairings(p.id)
 const [quantity,setQuantity]=useState(1)
 const [variantId,setVariant]=useState(p.variants?.find(v=>v.stock>0)?.id??p.variants?.[0]?.id??'')
 const [tab,setTab]=useState('Description'),[busy,setBusy]=useState(false)
 const variant=p.variants?.find(v=>v.id===variantId), stock=variant?.stock??p.stock
 const gallery=productGallery(p), variantImage=mediaUrl(variant?.image??'')
 if(variantImage&&!gallery.some(row=>row.url===variantImage))gallery.push({url:variantImage,type:'image',alt:variant?.name??p.name})
 const price=variant?.price??priceOf(p), compare=variant?variant.compare_at:p.sale_price!=null?p.price:null
 const discount=compare?Math.round((compare-price)/compare*100):0
 const perUnit=unitPrice(price,variant?.unit_pricing??p.unit_pricing)
 const policy=variant?.inventory_policy??p.inventory_policy, physical=variant?.physical_stock??p.physical_stock??stock
 const availability=stock?(policy==='continue'&&physical<quantity?'Available on backorder':policy!=='untracked'&&physical<6?'Only '+physical+' left':'In stock'):'Out of stock'
 const cleanDescription=p.description_format==='formatted'?plainProductDescription(p.description):p.description
 const saved=store.wishlist.includes(p.id)
 async function add(buy=false){
  setBusy(true)
  try{if(await store.add(p,quantity,variant)&&buy)navigate('/checkout')}finally{setBusy(false)}
 }
 async function share(){
  const url=location.origin+'/product/'+p.slug
  try{ if(navigator.share)await navigator.share({title:p.name,url});else{await navigator.clipboard.writeText(url);toast.success('Product link copied')} }
  catch(error){if(!(error instanceof DOMException&&error.name==='AbortError'))toast.error(message(error))}
 }
 const offer={'@type':'Offer',priceCurrency:'BDT',price,availability:'https://schema.org/'+(stock?policy==='continue'&&!physical?'BackOrder':'InStock':'OutOfStock'),url:origin+'/product/'+p.slug}
 const schema={'@type':'Product',name:p.name,description:cleanDescription,image:gallery.filter(item=>item.type==='image').map(item=>new URL(item.url,location.origin).href),sku:variant?.sku??p.sku,...(brand?{brand:{'@type':'Brand',name:brand.name}}:{}),offers:offer,...(p.review_count>0?{aggregateRating:{'@type':'AggregateRating',ratingValue:p.rating,reviewCount:p.review_count}}:{})}
 return <div className="container page">
  <Seo title={p.seo_title||p.name} description={p.seo_description||p.short_description||cleanDescription.slice(0,160)} image={gallery.find(item=>item.type==='image')?.url} schema={schema} noIndex={p.status==='unlisted'} noFollow={p.status==='unlisted'}/>
  <div className="crumb"><Link to="/">Home</Link><ChevronRight size={14}/><Link to={category?'/category/'+category.slug:'/shop'}>{category?.name??'Shop'}</Link><ChevronRight size={14}/>{p.name}</div>
  <div className={'detail-grid'+(p.template==='compact'?' detail-compact':'')}>
   <ProductGallery key={variantImage} gallery={gallery} initialImage={variantImage} name={p.name}/>
   <div className="detail-copy">
    {brand?<Link className="eyebrow" to={'/shop?brand='+brand.id}>{brand.name}</Link>:p.vendor&&<span className="eyebrow">{p.vendor}</span>}
    <h1>{p.name}</h1><div className="detail-meta"><Rating value={p.rating} count={p.review_count}/>{(variant?.sku??p.sku)&&<span>SKU {variant?.sku??p.sku}</span>}</div>
    <div className="product-price"><strong>{money(price)}</strong>{discount>0&&<><del>{money(compare!)}</del><span className="inline-discount">Save {discount}%</span></>}</div>
    {perUnit&&<p className="muted unit-price">{perUnit}</p>}
    <div className={stock?'availability':'error'}>{availability}</div>
    <p>{p.short_description}</p>
    <ProductOptions product={p} variant={variant} onChange={id=>{setVariant(id);setQuantity(1)}}/>
    <div className="button-row">
     <Quantity value={quantity} max={Math.min(99,stock)} onChange={setQuantity}/>
     <Button className="primary" disabled={busy||stock<quantity} onClick={()=>void add()}><ShoppingBag size={18}/> Add to cart</Button>
     <Button className="outline" disabled={busy||stock<quantity} onClick={()=>void add(true)}>Buy now</Button>
    </div>
    <div className="button-row"><Button className="plain" aria-pressed={saved} onClick={()=>void store.toggle(p.id)}><Heart size={18} fill={saved?'currentColor':'none'}/>{saved?'Saved':'Wishlist'}</Button><Button className="plain" onClick={()=>void share()}><Share2 size={17}/> Share</Button></div>
    <p className="delivery-note"><Truck size={20}/> {p.requires_shipping===false?'No shipping required':'Delivery across Bangladesh'}</p>
   </div>
  </div>
  <section className="detail-tabs panel"><div className="tabs" role="tablist" aria-label="Product information">{['Description','Specifications','Reviews'].map(name=><button role="tab" aria-selected={tab===name} key={name} onClick={()=>setTab(name)}>{name}</button>)}</div>
   <div role="tabpanel" aria-label={tab}>
    {tab==='Description'&&<ProductDescription value={p.description||p.short_description} formatted={p.description_format==='formatted'}/>}
    {tab==='Specifications'&&<dl className="specs">{Object.entries({...p.specifications,...(p.product_type?{'Product type':p.product_type}:{}),...((variant?.sku??p.sku)?{SKU:variant?.sku??p.sku}:{})}).map(([key,value])=><div key={key}><dt>{key}</dt><dd><MetafieldValue field={value}/></dd></div>)}</dl>}
    {tab==='Reviews'&&<Reviews product={p}/>}
   </div>
  </section>
  {!!related.data?.items.filter(item=>item.id!==p.id).length&&<section className="home-section"><h2>Related products</h2><ProductGrid items={related.data.items.filter(item=>item.id!==p.id).slice(0,4)}/></section>}
  {!!combos.data?.length&&<section className="home-section"><h2>Frequently bought together</h2><ProductGrid items={combos.data}/></section>}
 </div>
}
function MetafieldValue({field}:{field:ProductMetafield}) {
 if(typeof field==='string')return field
 if(field.type==='boolean')return field.value==='true'?'Yes':'No'
 if(field.type==='url'&&mediaUrl(field.value))return <a href={field.value}>{field.value}</a>
 return <span className="product-description-plain">{field.value}</span>
}
export function Quantity({value,max,onChange}:{value:number;max:number;onChange:(n:number)=>void}) {
 return <div className="quantity"><button type="button" onClick={()=>onChange(value-1)} disabled={value<=1} aria-label="Decrease quantity">−</button><output aria-label="Quantity">{value}</output><button type="button" onClick={()=>onChange(value+1)} disabled={value>=max} aria-label="Increase quantity">+</button></div>
}
function Reviews({product:p}:{product:Product}) {
 const {session}=useStore(),reviews=useReviews(p.id),client=useQueryClient()
 const [sending,setSending]=useState(false)
 async function submit(e:FormEvent<HTMLFormElement>){
  e.preventDefault();const form=e.currentTarget,data=new FormData(form)
  if(!session)return
  setSending(true)
  try{
   const db=backend()
   const has=await result<unknown[]>(db.from('order_items').select('id,orders!inner(status)').eq('product_id',p.id).eq('orders.user_id',session.user.id).eq('orders.status','Delivered').limit(1))
   if(!has.length)throw new Error('Reviews are available after delivery.')
   const files=data.getAll('images').filter((file):file is File=>file instanceof File&&file.size>0)
   if(files.length>3)throw new Error('Choose up to three photos.')
   const attachments=await Promise.all(files.map(file=>uploadImage(file,'review-images',session.user.id)))
   await result(db.rpc('submit_review',{pid:p.id,stars:Number(data.get('rating')),note:data.get('comment'),attachments}))
   await client.invalidateQueries({queryKey:['account']});form.reset();toast.success('Review submitted for moderation.')
  }catch(error){toast.error(message(error))}finally{setSending(false)}
 }
 return <>
  {reviews.error&&<ErrorText>{message(reviews.error)}</ErrorText>}
  {reviews.isPending&&<p>Loading reviews…</p>}
  {reviews.isSuccess&&!reviews.data.length&&<p>No published reviews yet.</p>}
  <div className="review-grid">{reviews.data?.map(r=><article key={r.id}><Rating value={r.rating}/><p>{r.comment}</p><strong>{r.name}</strong><span><BadgeCheck size={15}/> Verified buyer</span><div className="review-photos">{r.images.map(src=><a href={src} key={src} target="_blank" rel="noreferrer"><img src={src} alt="Customer review photo" loading="lazy"/></a>)}</div></article>)}</div>
  {session?<form className="form-stack review-form" onSubmit={submit}><h3>Review this product</h3><p className="muted">Available for delivered purchases.</p><label>Rating<select defaultValue="5" name="rating">{[5,4,3,2,1].map(n=><option key={n}>{n}</option>)}</select></label><label>Comment<textarea name="comment" required minLength={5} maxLength={2000}/></label><label>Photos<input name="images" type="file" accept="image/jpeg,image/png,image/webp,image/avif" multiple/></label><Button type="submit" className="primary" disabled={sending}>Submit review</Button></form>:<p><Link to={'/login?next='+encodeURIComponent('/product/'+p.slug)}>Sign in</Link> to review a delivered purchase.</p>}
 </>
}


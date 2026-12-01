import { useState } from 'react'
import { Link } from 'react-router-dom'
import { Eye,Heart,ShoppingBag,Star } from 'lucide-react'
import { discountOf,money,photo,priceOf,unitPrice,type Category,type Product } from '../model'
import { useStore } from '../session'
import { Modal } from './ui/dialog'
import { Button } from './ui/button'
import { ProductOptions } from './ProductOptions'

export function Rating({value,count}:{value:number;count?:number}) {
 return <span className="rating">{value>0?<><Star size={14} fill="currentColor"/><strong>{Number(value).toFixed(1)}</strong>{count!=null&&<span>({count})</span>}</>:<span>Unrated</span>}</span>
}
export function ProductCard({product:p}:{product:Product}) {
 const {add,toggle,wishlist}=useStore()
 const [quick,setQuick]=useState(false)
 const [busy,setBusy]=useState(false)
 const saved=wishlist.includes(p.id), discount=discountOf(p)
 const cheapest=p.variants?.reduce<typeof p.variants[number]|undefined>((min,row)=>!min||row.price<min.price?row:min,undefined)
 const perUnit=unitPrice(cheapest?.price??priceOf(p),cheapest?.unit_pricing??p.unit_pricing)
 async function addItem() {
  if(p.variants?.length){setQuick(true);return}
  setBusy(true);try{await add(p)}finally{setBusy(false)}
 }
 return <article className="product-card">
  <div className="product-media">
   <Link to={'/product/'+p.slug} tabIndex={-1} aria-hidden="true"><img loading="lazy" decoding="async" src={photo(p.image)} alt=""/></Link>
   {discount>0?<span className="discount">−{discount}%</span>:p.new_arrival?<span className="discount">New</span>:p.best_seller?<span className="discount">Best seller</span>:null}
   <button className={'icon-button wish '+(saved?'saved':'')} aria-label={(saved?'Remove ':'Save ')+p.name} aria-pressed={saved} onClick={()=>void toggle(p.id)}><Heart size={18} fill={saved?'currentColor':'none'}/></button>
   <button className="quick-view icon-button" aria-label={'Quick view '+p.name} onClick={()=>setQuick(true)}><Eye size={18}/></button>
  </div>
  <div className="product-body">
   <div className="product-meta"><span>{p.unit}</span><Rating value={p.rating} count={p.review_count}/></div>
   <Link className="product-name" to={'/product/'+p.slug}>{p.name}</Link>
   <div className="product-price"><strong>{p.variants?.length?'From '+money(Math.min(...p.variants.map(v=>v.price))):money(priceOf(p))}</strong>{discount>0&&!p.variants?.length&&<del>{money(p.price)}</del>}</div>
   {perUnit&&<small className="muted unit-price">{perUnit}</small>}
   <Button className="add-button" disabled={p.stock<1||busy} onClick={()=>void addItem()}><ShoppingBag size={16}/>{p.stock<1?'Out of stock':p.variants?.length?'Choose options':busy?'Adding…':'Add to cart'}</Button>
  </div>
  {quick&&<QuickView product={p} onClose={()=>setQuick(false)}/>}
 </article>
}
function QuickView({product:p,onClose}:{product:Product;onClose:()=>void}) {
 const {add}=useStore()
 const [variantId,setVariant]=useState(p.variants?.find(v=>v.stock>0)?.id??p.variants?.[0]?.id??'')
 const [busy,setBusy]=useState(false)
 const variant=p.variants?.find(v=>v.id===variantId)
 const price=variant?.price??priceOf(p), perUnit=unitPrice(price,variant?.unit_pricing??p.unit_pricing)
 const compare=variant?variant.compare_at:p.sale_price!=null?p.price:null
 async function addItem(){setBusy(true);try{if(await add(p,1,variant))onClose()}finally{setBusy(false)}}
 return <Modal title={p.name} onClose={onClose}><div className="quick-content">
  <img src={photo(variant?.image||p.image)} alt={p.image_alt||p.name}/>
  <div><Rating value={p.rating} count={p.review_count}/><p>{p.short_description}</p><p className="product-price"><strong>{money(price)}</strong>{compare!=null&&<del>{money(compare)}</del>}</p>{perUnit&&<small className="muted">{perUnit}</small>}
   <ProductOptions product={p} variant={variant} onChange={setVariant}/>
   <div className="button-row"><Button className="primary" disabled={busy||!(variant?.stock??p.stock)} onClick={()=>void addItem()}>Add to cart</Button><Link className="button outline" to={'/product/'+p.slug} onClick={onClose}>View details</Link></div>
  </div>
 </div></Modal>
}
export function ProductGrid({items,loading=false}:{items:Product[];loading?:boolean}) {
 return <div className="product-grid">{loading?Array.from({length:4},(_,i)=><div key={i} className="skeleton card-skeleton" aria-hidden="true"/>):items.map(p=><ProductCard key={p.id} product={p}/>)}</div>
}
export function CategoryTile({category:c}:{category:Category}) {
 return <Link className="category-tile" to={'/category/'+c.slug}><div><img src={photo(c.image)} alt="" loading="lazy" decoding="async"/></div><span>{c.name}</span></Link>
}
export function ErrorText({children}:{children:React.ReactNode}) {return <p className="error" role="alert">{children}</p>}
export function Empty({title,text,link='/shop',label='Shop products'}:{title:string;text:string;link?:string;label?:string}) {
 return <div className="empty"><ShoppingBag size={35}/><h2>{title}</h2><p>{text}</p><Link className="button primary" to={link}>{label}</Link></div>
}


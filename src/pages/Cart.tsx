import { useState,type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { ChevronRight,ShoppingBag,Trash2 } from 'lucide-react'
import { message,useProductIds,useZones } from '../api'
import { digitalZone,useCartProducts,useQuote,type Totals } from '../checkout'
import { Empty,ErrorText,ProductGrid } from '../components/Catalog'
import { Seo } from '../components/Seo'
import { Button } from '../components/ui/button'
import { lineKey,localGet,localSet,money,photo,unitPrice } from '../model'
import { useStore } from '../session'
import { Quantity } from './Product'

export function Summary({totals,subtotal,estimate=false}:{totals?:Totals;subtotal:number;estimate?:boolean}) {
 return <dl className="order-summary">
  <div><dt>Subtotal</dt><dd>{money(totals?.subtotal??subtotal)}</dd></div><div><dt>Discount</dt><dd>{totals?.discount?'−'+money(totals.discount):money(0)}</dd></div>
  <div><dt>Delivery{estimate?' estimate':''}</dt><dd>{totals?money(totals.shipping):'Calculated at checkout'}</dd></div>
  {!!totals?.tax&&<div><dt>VAT</dt><dd>{money(totals.tax)}</dd></div>}
  <div><dt>Total{estimate?' estimate':''}</dt><dd>{totals?money(totals.total):money(subtotal)}</dd></div>
 </dl>
}
export default function Cart() {
 const store=useStore(), zones=useZones()
 const [code,setCode]=useState(()=>localGet('coupon','')),[draft,setDraft]=useState(code)
 const [zoneId,setZone]=useState('dhaka')
 const {entries,products,digitalOnly,subtotal}=useCartProducts(store.lines)
 const zone=digitalOnly?digitalZone:zones.data?.find(z=>z.id===zoneId)??zones.data?.[0]
 const quote=useQuote(store.lines,products.data,zone,code)
 const base=useQuote(store.lines,products.data,zone,'')
 const busy=store.loading||store.cartLoading||(store.lines.length>0&&products.isPending)
 const display=quote.data??base.data
 function coupon(e:FormEvent){e.preventDefault();const next=draft.trim().toUpperCase();setCode(next);localSet('coupon',next)}
 return <div className="container page">
  <Seo title="Shopping cart" noIndex/><div className="crumb"><Link to="/">Home</Link><ChevronRight size={14}/> Cart</div><h1>Shopping cart</h1>
  {store.syncError&&<><ErrorText>{store.syncError}</ErrorText><Button className="outline" onClick={store.retrySync}>Retry sync</Button></>}
  {busy?<div className="skeleton section-skeleton"/>:!store.lines.length?<Empty title="Your cart is empty" text="Browse the shop to find your pantry favourites."/>:<div className="checkout-grid">
   <section className="panel"><div className="cart-header"><h2><ShoppingBag size={22}/> Your items</h2><Button className="plain" onClick={()=>void store.clear()}>Clear cart</Button></div>
    {products.error?<ErrorText>{message(products.error)}</ErrorText>:entries.map(({line,product,variant,valid,stock,price})=><article className="cart-item" key={lineKey(line)}>
     <img src={photo(variant?.image||product?.image)} alt=""/>
     <div>{product?<Link to={'/product/'+product.slug}><strong>{product.name}</strong></Link>:<strong>Unavailable product</strong>}<p>{variant?.name??product?.unit}</p>{!valid||stock<line.quantity?<span className="error">{stock?'Only '+stock+' available':'Currently unavailable'}</span>:<span>{money(price)} each</span>}{valid&&unitPrice(price,variant?.unit_pricing??product?.unit_pricing)&&<small className="muted unit-price">{unitPrice(price,variant?.unit_pricing??product?.unit_pricing)}</small>}</div>
     <div><Quantity value={line.quantity} max={Math.min(stock,99)} onChange={quantity=>void store.set(line,quantity)}/><span>{valid?money(line.quantity*price):'—'}</span></div>
     <Button className="plain remove-item" aria-label={'Remove '+(product?.name??'product')} onClick={()=>void store.set(line,0)}><Trash2 size={17}/></Button>
    </article>)}
   </section>
   <aside className="panel"><h2>Order summary</h2>
    {digitalOnly?<p className="muted">{digitalZone.label}</p>:<label>Estimate delivery<select value={zone?.id??''} onChange={e=>setZone(e.target.value)}>{zones.data?.map(z=><option key={z.id} value={z.id}>{z.label}</option>)}</select></label>}
    <form className="coupon-form" onSubmit={coupon}><input placeholder="Coupon code" aria-label="Coupon code" value={draft} onChange={e=>setDraft(e.target.value)} maxLength={32}/><Button type="submit" className="outline">Apply</Button></form>
    {code&&<Button className="plain" onClick={()=>{setDraft('');setCode('');localSet('coupon','')}}>Remove {code}</Button>}
    {quote.error&&<ErrorText>{message(quote.error)}</ErrorText>}
    <Summary subtotal={subtotal} totals={display} estimate/>
    {entries.every(e=>e.valid&&e.stock>=e.line.quantity)&&<Link to="/checkout" className="button primary full">Proceed to checkout</Link>}
    <Link className="continue" to="/shop">Continue shopping</Link>
   </aside>
  </div>}
 </div>
}
export function Wishlist() {
 const store=useStore(), products=useProductIds(store.wishlist)
 return <div className="container page"><Seo title="Wishlist" noIndex/><h1>Wishlist</h1><p className="page-intro">Your saved pantry finds.</p>
  {store.syncError&&<><ErrorText>{store.syncError}</ErrorText><Button className="outline" onClick={store.retrySync}>Retry sync</Button></>}
  {products.error?<ErrorText>{message(products.error)}</ErrorText>:store.loading||store.wishlist.length>0&&products.isPending?<ProductGrid items={[]} loading/>:products.data?.length?<ProductGrid items={products.data}/>:<Empty title="Your wishlist is empty" text="Tap the heart on a product to save it here."/>}
 </div>
}


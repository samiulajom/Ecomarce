import { useEffect,useState,type FormEvent } from 'react'
import { Link,NavLink,Outlet,useLocation,useNavigate } from 'react-router-dom'
import { ArrowUpRight,ChevronDown,Heart,House,LayoutGrid,Leaf,MapPin,Menu,PackageSearch,Search,ShoppingBag,Truck,UserRound } from 'lucide-react'
import { useProducts,useSettings } from '../api'
import { localGet,localSet,money,photo,priceOf } from '../model'
import { useStore } from '../session'
import { Modal } from './ui/dialog'

export const links=[['Home','/'],['Shop','/shop'],['Categories','/categories'],['Offers','/offers'],['Best Sellers','/best-sellers'],['New Arrivals','/new-arrivals'],['About','/about'],['Contact','/contact']]
export function BrandMark() {
 return <Link to="/" className="brand" aria-label="DeshiHaat home"><span className="brand-symbol"><Leaf size={23} strokeWidth={2.1}/></span><span>Deshi<span>Haat</span><small>BANGLADESH</small></span></Link>
}
export function useDebounce<T>(value:T,ms=230) {
 const [debounced,setDebounced]=useState(value)
 useEffect(()=>{const timer=setTimeout(()=>setDebounced(value),ms);return ()=>clearTimeout(timer)},[value,ms])
 return debounced
}
function SearchBox({initial='',onDone,autoFocus=false}:{initial?:string;onDone?:()=>void;autoFocus?:boolean}) {
 const [query,setQuery]=useState(initial),[open,setOpen]=useState(false)
 const [recent,setRecent]=useState(()=>localGet<string[]>('search',[]))
 const navigate=useNavigate(), debounced=useDebounce(query.trim())
 const matches=useProducts({q:debounced,limit:5,sort:'popular'},open&&debounced.length>0)
 function pick(value:string,slug?:string) {
  const text=value.trim()
  if(!text)return
  const history=[text,...recent.filter(s=>s.toLowerCase()!==text.toLowerCase())].slice(0,6)
  localSet('search',history);setRecent(history);setOpen(false);onDone?.()
  navigate(slug?'/product/'+slug:'/search?q='+encodeURIComponent(text))
 }
 function submit(e:FormEvent) {e.preventDefault();pick(query)}
 return <form role="search" className="search-box" onSubmit={submit} onBlur={e=>{if(!e.currentTarget.contains(e.relatedTarget))setOpen(false)}} onKeyDown={e=>{if(e.key==='Escape')setOpen(false)}}>
  <Search size={19}/><input aria-label="Search products" placeholder="Search honey, dates, spices and more…" value={query} maxLength={100} autoFocus={autoFocus} onFocus={()=>setOpen(true)} onChange={e=>{setQuery(e.target.value);setOpen(true)}}/>
  <button className="search-submit" type="submit" aria-label="Submit search">Search</button>
  {open&&<div className="suggestions">
   {query.trim()?<>
    {matches.isFetching&&<span className="muted">Searching…</span>}
    {matches.data?.items.map(p=><button key={p.id} type="button" onClick={()=>pick(p.name,p.slug)}><img src={photo(p.image)} alt=""/><span>{p.name}</span><strong>{money(priceOf(p))}</strong></button>)}
    <button type="submit"><Search size={16}/> Search for “{query.trim()}”</button>
   </>:<>
    {!!recent.length&&<><strong>Recent searches</strong>{recent.map(s=><button type="button" key={s} onClick={()=>pick(s)}>{s}</button>)}</>}
    <strong>Popular searches</strong><div className="suggestion-tags">{['Honey','Ajwa dates','Cashews','Mustard oil'].map(s=><button type="button" key={s} onClick={()=>pick(s)}>{s}</button>)}</div>
   </>}
  </div>}
 </form>
}
export function Layout() {
 const [modal,setModal]=useState<'menu'|'search'|null>(null)
 const {session,lines,wishlist,staff}=useStore()
 const {data:settings}=useSettings()
 const location=useLocation()
 const search=new URLSearchParams(location.search).get('q')??''
 const count=lines.reduce((n,l)=>n+l.quantity,0)
 const account=session?'/account':'/login'
 return <>
  <a className="skip-link" href="#content">Skip to content</a>
  <header className="site-header">
   <div className="announcement"><div className="container announcement-inner"><span><MapPin size={14}/> Delivering across Bangladesh</span><span><Truck size={15}/> {settings?.announcement||'Delivering across Bangladesh'}</span><Link to="/track-order"><PackageSearch size={15}/> Track order</Link></div></div>
   <div className="container header-main">
    <button className="icon-button mobile-only" aria-label="Open menu" onClick={()=>setModal('menu')}><Menu size={24}/></button>
    <BrandMark/>
    <div className="desktop-search"><SearchBox key={location.key} initial={location.pathname==='/search'?search:''}/></div>
    <div className="header-actions">
     <button className="icon-button mobile-only" aria-label="Search" onClick={()=>setModal('search')}><Search size={22}/></button>
     <Link className="header-action desktop-only" to={account}><UserRound size={21}/><span>Account</span></Link>
     <Link className="header-action desktop-only" to="/wishlist"><span className="count-wrap"><Heart size={21}/>{wishlist.length>0&&<b>{wishlist.length}</b>}</span><span>Wishlist</span></Link>
     <Link className="header-action cart-action" aria-label={'Cart, '+count+' items'} to="/cart"><span className="count-wrap"><ShoppingBag size={21}/>{count>0&&<b>{count}</b>}</span><span className="desktop-only">Cart</span></Link>
    </div>
   </div>
   <div className="nav-shell"><nav className="container main-nav" aria-label="Main navigation">{links.map(([name,to])=><NavLink end={to==='/'} key={to} to={to} className={name==='Offers'?'nav-offers':undefined}>{name}{name==='Categories'&&<ChevronDown size={13}/>}</NavLink>)}{staff&&<NavLink to="/admin">Admin</NavLink>}</nav></div>
  </header>
  <main id="content" tabIndex={-1}><Outlet/></main>
  <Footer/>
  <nav className="mobile-dock" aria-label="Mobile navigation">
   <NavLink to="/" end><House size={20}/>Home</NavLink><NavLink to="/categories"><LayoutGrid size={20}/>Categories</NavLink><button onClick={()=>setModal('search')}><Search size={20}/>Search</button><NavLink to="/wishlist"><Heart size={20}/>Wishlist</NavLink><NavLink to={account}><UserRound size={20}/>Account</NavLink>
  </nav>
  {modal==='menu'&&<Modal title="Menu" onClose={()=>setModal(null)}><nav className="menu-list">{links.concat([['Track order','/track-order'],...(staff?[['Admin','/admin']]:[])]).map(([name,to])=><Link key={to} to={to} onClick={()=>setModal(null)}>{name}</Link>)}</nav></Modal>}
  {modal==='search'&&<Modal title="Search DeshiHaat" onClose={()=>setModal(null)}><SearchBox autoFocus onDone={()=>setModal(null)}/></Modal>}
 </>
}
function Footer() {
 return <footer className="footer"><div className="container footer-grid">
  <div><BrandMark/><p>Bangladeshi pantry essentials for everyday cooking, sharing and gifting.</p></div>
  <div><h3>Shop</h3><Link to="/categories">All categories</Link><Link to="/offers">Offers</Link><Link to="/best-sellers">Best sellers</Link><Link to="/new-arrivals">New arrivals</Link></div>
  <div><h3>Help</h3><Link to="/contact">Contact us</Link><Link to="/track-order">Track an order</Link><Link to="/account">My account</Link><Link to="/about">About DeshiHaat</Link></div>
  <div><h3>Delivery</h3><p>Inside Dhaka, outside Dhaka and express options at checkout.</p><Link to="/contact">Get in touch <ArrowUpRight size={14}/></Link></div>
 </div><div className="container footer-bottom"><span>© {new Date().getFullYear()} DeshiHaat</span><span>Bangladesh · BDT ৳</span></div></footer>
}


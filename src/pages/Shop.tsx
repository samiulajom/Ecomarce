import { useState } from 'react'
import { Link, useLocation,useParams,useSearchParams } from 'react-router-dom'
import { ChevronLeft,ChevronRight,SlidersHorizontal } from 'lucide-react'
import { message,sortOptions,useBrands,useCategories,useProducts } from '../api'
import { CategoryTile,Empty,ErrorText,ProductGrid } from '../components/Catalog'
import { Seo } from '../components/Seo'
import { useDebounce } from '../components/Layout'
import { Modal } from '../components/ui/dialog'
import type { Category } from '../model'

const numberParam=(p:string|null)=>p&&/^\d{1,8}$/.test(p)?Number(p):undefined
const uuid=(p:string|null)=>p&&/^[a-f0-9]{8}(-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(p)?p:undefined
const pageSize=12
export default function Shop() {
 const {slug}=useParams(), {pathname}=useLocation()
 const [params,setParams]=useSearchParams(),[mobile,setMobile]=useState(false)
 const categories=useCategories(),brands=useBrands()
 const category=categories.data?.find(c=>c.slug===slug)
 const search=params.get('q')??'', q=useDebounce(search)
 const categoryId=category?.id??uuid(params.get('category'))
 const page=Math.max(1,Math.min(10000,numberParam(params.get('page'))??1))
 const offers=pathname==='/offers', best=pathname==='/best-sellers', newest=pathname==='/new-arrivals'
 const sort=params.get('sort')??(best?'selling':offers?'discount':'newest')
 const title=category?.name??(pathname==='/search'?'Search':offers?'Offers':best?'Best Sellers':newest?'New Arrivals':'Shop')
 const filter={q,category:categoryId,brand:uuid(params.get('brand')),min:numberParam(params.get('min')),max:numberParam(params.get('max')),rating:numberParam(params.get('rating')),discount:numberParam(params.get('discount')),stock:['in','out'].includes(params.get('stock')??'')?params.get('stock')!:undefined,sort,page,deals:offers,feature:best?'best_seller' as const:newest?'new_arrival' as const:undefined}
 const products=useProducts(filter,!slug||!!category)
 const children=categories.data?.filter(child=>child.parent_id===category?.id)??[]
 const parent=categories.data?.find(item=>item.id===category?.parent_id)
 const pages=Math.max(1,Math.ceil((products.data?.count??0)/pageSize))
 function set(key:string,value:string) {
  const next=new URLSearchParams(params)
  if(value)next.set(key,value);else next.delete(key)
  if(key!=='page')next.delete('page')
  setParams(next,{replace:key==='q'})
 }
 const filters=<div className="filters">
  <div className="filter-title"><strong>Filters</strong><button type="button" onClick={()=>setParams(search?{q:search}:{})}>Clear</button></div>
  {!slug&&<label>Category<select value={categoryId??''} onChange={e=>set('category',e.target.value)}><option value="">All categories</option>{categories.data?.map(c=><option key={c.id} value={c.id}>{c.name}</option>)}</select></label>}
  <label>Brand<select value={filter.brand??''} onChange={e=>set('brand',e.target.value)}><option value="">All brands</option>{brands.data?.map(b=><option key={b.id} value={b.id}>{b.name}</option>)}</select></label>
  <div className="two-cols"><label>Min. ৳<input type="number" min="0" max="99999999" value={params.get('min')??''} onChange={e=>set('min',e.target.value)} placeholder="0"/></label><label>Max. ৳<input type="number" min="0" max="99999999" value={params.get('max')??''} onChange={e=>set('max',e.target.value)} placeholder="Any"/></label></div>
  <label>Rating<select value={filter.rating??''} onChange={e=>set('rating',e.target.value)}><option value="">Any rating</option>{[5,4,3,2,1].map(n=><option key={n} value={n}>{n} stars and up</option>)}</select></label>
  <label>Discount<select value={filter.discount??''} onChange={e=>set('discount',e.target.value)}><option value="">Any discount</option>{[10,15,20,30,40].map(n=><option key={n} value={n}>{n}% or more</option>)}</select></label>
  <label>Availability<select value={filter.stock??''} onChange={e=>set('stock',e.target.value)}><option value="">All products</option><option value="in">In stock</option><option value="out">Out of stock</option></select></label>
 </div>
 if(slug&&categories.isSuccess&&!category) return <div className="container page"><Seo title="Category unavailable" noIndex/><Empty title="Category unavailable" text="Browse all categories for more pantry favourites." link="/categories" label="All categories"/></div>
 return <div className="container page">
  <Seo title={title} description={category?.description} noIndex={pathname==='/search'}/>
  <div className="crumb"><Link to="/">Home</Link><ChevronRight size={14}/>{parent&&<><Link to={'/category/'+parent.slug}>{parent.name}</Link><ChevronRight size={14}/></>}{title}</div>
  <h1>{title}</h1><p className="page-intro">{category?.description??(search?'Results for “'+search+'”':'Shop DeshiHaat’s Bangladeshi pantry selection.')}</p>
  {category&&children.length>0&&<nav className="collection-children" aria-label="Subcollections">{children.map(child=><Link className="button outline" key={child.id} to={'/category/'+child.slug}>{child.name}</Link>)}</nav>}
  <div className="shop-layout">
   <aside className="desktop-filters panel">{filters}</aside>
   <div>
    <div className="shop-tools"><input type="search" aria-label="Filter products by search" placeholder="Search these products" value={search} maxLength={100} onChange={e=>set('q',e.target.value)}/><button className="button outline filter-toggle" onClick={()=>setMobile(true)}><SlidersHorizontal size={17}/> Filters</button><label className="sort-label">Sort by<select value={sort} onChange={e=>set('sort',e.target.value)}>{sortOptions.map(([key,label])=><option key={key} value={key}>{label}</option>)}</select></label></div>
    {categories.error&&<ErrorText>{message(categories.error)}</ErrorText>}
    {products.error&&<ErrorText>{message(products.error)}</ErrorText>}
    {products.isPending?<ProductGrid items={[]} loading/>:products.data?.items.length?<><p className="muted results-count">{products.data.count} products</p><ProductGrid items={products.data.items}/></>:products.isSuccess?<Empty title="No matching products" text="Try a different search or clear the filters." link={pathname} label="Clear filters"/>:null}
    {(pages>1||page>1)&&<nav className="pagination" aria-label="Product pages"><button className="button outline" disabled={page===1} onClick={()=>set('page',String(page-1))}><ChevronLeft size={16}/> Previous</button><span>Page {page} of {pages}</span><button className="button outline" disabled={page>=pages} onClick={()=>set('page',String(page+1))}>Next <ChevronRight size={16}/></button></nav>}
   </div>
  </div>
  {mobile&&<Modal title="Filter products" onClose={()=>setMobile(false)}>{filters}<button className="button primary" onClick={()=>setMobile(false)}>Show products</button></Modal>}
 </div>
}
export function Categories() {
 const categories=useCategories()
 const rows=categories.data??[]
 const roots=rows.filter(c=>!c.parent_id||!rows.some(parent=>parent.id===c.parent_id))
 return <div className="container page"><Seo title="Categories"/><h1>Shop by category</h1><p className="page-intro">Find something good for every shelf.</p>
  {categories.isPending&&<div className="skeleton section-skeleton"/>}{categories.error&&<ErrorText>{message(categories.error)}</ErrorText>}
  <div className="category-grid all-categories">{roots.map(c=><div key={c.id}><CategoryTile category={c}/><CollectionChildren rows={rows} parentId={c.id}/></div>)}</div>
 </div>
}
function CollectionChildren({rows,parentId}:{rows:Category[];parentId:string}) {
 const children=rows.filter(row=>row.parent_id===parentId)
 return children.length?<ul className="collection-subtree">{children.map(child=><li key={child.id}>
  <Link className="child-category" to={'/category/'+child.slug}>{child.name}</Link>
  <CollectionChildren rows={rows} parentId={child.id}/>
 </li>)}</ul>:null
}


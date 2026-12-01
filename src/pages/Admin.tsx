import { lazy,Suspense,useState } from 'react'
import { Link,Navigate,NavLink,useLocation,useParams } from 'react-router-dom'
import { Activity,BarChart3,Bell,Boxes,ClipboardList,Image,LayoutDashboard,LayoutGrid,Package,Settings,Star,Tag,Truck,Users } from 'lucide-react'
import { useQuery } from '@tanstack/react-query'
import { backend,message,result } from '../api'
import { Empty,ErrorText } from '../components/Catalog'
import { BrandMark } from '../components/Layout'
import { Seo } from '../components/Seo'
import { money } from '../model'
import { useStore } from '../session'

const Products=lazy(()=>import('./AdminProducts'))
const Records=lazy(()=>import('./AdminRecords'))
const sections=[
 ['','Dashboard',LayoutDashboard],['products','Products',Package],['collections','Collections',LayoutGrid],['brands','Brands',Tag],
 ['orders','Orders',ClipboardList],['customers','Customers',Users],['inventory','Inventory',Boxes],['coupons','Coupons',Tag],
 ['reviews','Reviews',Star],['banners','Banners',Image],['delivery','Delivery',Truck],['reports','Reports',BarChart3],
 ['notifications','Notifications',Bell],['settings','Settings',Settings]
] as const
export default function Admin(){
 const store=useStore(),{pathname}=useLocation(),{section=''}=useParams()
 if(store.loading||store.roleLoading)return <div className="container page"><div className="skeleton section-skeleton"/></div>
 if(!store.session)return <Navigate replace to={'/login?next='+encodeURIComponent(pathname)}/>
 if(!store.staff)return <div className="container page"><Seo title="Access restricted" noIndex/><Empty title="Staff access required" text="Sign in with an administrator or manager account." link="/account" label="My account"/></div>
 const activeSection=section==='categories'?'collections':section
 const label=sections.find(s=>s[0]===activeSection)?.[1]??'Admin'
 return <div className="admin-shell">
  <Seo title={label+' · Admin'} noIndex/>
  <aside className="admin-side"><BrandMark/><nav aria-label="Administration">{sections.map(([slug,name,Icon])=><NavLink key={slug} end={slug===''} to={'/admin'+(slug?'/'+slug:'')}><Icon size={17}/>{name}</NavLink>)}</nav></aside>
  <main className="admin-main"><div className="admin-heading"><div><p className="eyebrow">Store management</p><h1>{label}</h1></div><Link className="button outline" to="/shop">View store</Link></div>
   <Suspense fallback={<div className="skeleton section-skeleton"/>}>
    {!activeSection||activeSection==='reports'?<Overview reports={activeSection==='reports'}/>:activeSection==='products'?<Products/>:sections.some(s=>s[0]===activeSection)?<Records key={activeSection} section={activeSection}/>:<p>Page unavailable</p>}
   </Suspense>
  </main>
 </div>
}
type OverviewData={revenue:number;today_revenue:number;orders:number;pending:number;customers:number;products:number;low:number;out:number;series:{day:string;revenue:number;orders:number;customers:number}[];top_products:{name:string;value:number}[];top_categories:{name:string;value:number}[]}
function Overview({reports}:{reports:boolean}){
 const [days,setDays]=useState(30)
 const query=useQuery({queryKey:['admin','overview',days],queryFn:()=>result<OverviewData>(backend().rpc('admin_overview',{days}))})
 if(query.error)return <ErrorText>{message(query.error)}</ErrorText>
 if(!query.data)return <div className="skeleton section-skeleton"/>
 const d=query.data
 const stats=[['Total revenue',money(d.revenue)],['Today’s revenue',money(d.today_revenue)],['Orders',d.orders],['Pending orders',d.pending],['Customers',d.customers],['Active products',d.products],['Low stock',d.low],['Out of stock',d.out]]
 function series(key:'revenue'|'orders'|'customers',title:string){
  const values=d.series, max=Math.max(1,...values.map(v=>v[key]))
  return <article className="panel chart" key={key}><h2>{title}</h2><div className="chart-bars" aria-label={title+' daily totals'}>{values.map(v=><div key={v.day} title={v.day+' · '+ (key==='revenue'?money(v[key]):v[key])} style={{height:Math.max(2,v[key]/max*100)+'%'}}/>)}</div><p className="chart-label"><span>{values[0]?.day}</span><span>{values.at(-1)?.day}</span></p><p className="muted">{key==='revenue'?money(values.reduce((n,v)=>n+v[key],0)):values.reduce((n,v)=>n+v[key],0)} during this period</p></article>
 }
 function rank(items:OverviewData['top_products'],title:string){
  const max=Math.max(1,...items.map(i=>i.value))
  return <article className="panel rank"><h2>{title}</h2>{items.length?items.map(item=><div key={item.name}><span>{item.name}</span><strong>{item.value}</strong><i style={{width:item.value/max*100+'%'}}/></div>):<p className="muted">No delivered orders in this period.</p>}</article>
 }
 function csv(){
  const rows=['Date,Revenue BDT,Orders,Customers',...d.series.map(x=>[x.day,x.revenue,x.orders,x.customers].join(','))]
  const url=URL.createObjectURL(new Blob([rows.join('\n')],{type:'text/csv;charset=utf-8'}))
  const anchor=document.createElement('a');anchor.href=url;anchor.download='deshihaat-report.csv';anchor.click();setTimeout(()=>URL.revokeObjectURL(url),1000)
 }
 return <>
  {!reports&&<div className="stats-grid">{stats.map(([label,value])=><article className="panel" key={label}><Activity size={19}/><span>{label}</span><strong>{value}</strong></article>)}</div>}
  <div className="admin-tools"><label>Reporting period<select value={days} onChange={e=>setDays(Number(e.target.value))}>{[7,30,90,365].map(n=><option key={n} value={n}>Last {n} days</option>)}</select></label>{reports&&<button className="button outline" onClick={csv}>Download CSV</button>}</div>
  <div className="charts-grid">{series('revenue','Revenue')}{series('orders','Orders')}{series('customers','New customers')}{rank(d.top_products,'Top products')}{rank(d.top_categories,'Top categories')}</div>
 </>
}


import { useEffect,useState,type FormEvent,type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { BadgeCheck,ChevronLeft,ChevronRight,Clock3,Headphones,Leaf,Mail,ShieldCheck,Truck,Zap } from 'lucide-react'
import { Swiper,SwiperSlide } from 'swiper/react'
import { Autoplay,A11y,Pagination,Navigation } from 'swiper/modules'
import 'swiper/css'
import 'swiper/css/pagination'
import { toast } from 'sonner'
import { backend,message,result,useBanners,useBrands,useCategories,useProducts,useReviews,useSettings } from '../api'
import { CategoryTile,ErrorText,ProductGrid,Rating } from '../components/Catalog'
import { Seo } from '../components/Seo'
import { safeLink } from '../model'

const benefits=[
 [Leaf,'Pantry favourites','Everyday and specialty foods'],
 [ShieldCheck,'Quality checked','Selected with care'],
 [Truck,'Nationwide delivery','Across Bangladesh'],
 [Headphones,'Here to help','Support with your order']
] as const
export default function Home() {
 const banners=useBanners(),categories=useCategories(),brands=useBrands(),reviews=useReviews(),settings=useSettings()
 return <>
  <Seo title="DeshiHaat"/>
  <div className="container home">
   {banners.isPending&&<div className="hero skeleton"/>}
   {banners.error&&<ErrorText>{message(banners.error)}</ErrorText>}
   {!!banners.data?.length&&<div className="hero"><Swiper modules={[Autoplay,A11y,Pagination,Navigation]} autoplay={window.matchMedia('(prefers-reduced-motion: reduce)').matches?false:{delay:8000,pauseOnMouseEnter:true}} pagination={{clickable:true}} navigation={{prevEl:'.hero-prev',nextEl:'.hero-next'}} loop={banners.data.length>1} a11y={{enabled:true}}>
    {banners.data.map((b,i)=><SwiperSlide key={b.id}><div className={'hero-slide '+(b.desktop_image.endsWith('/pantry.jpg')?'hero-pantry':'')}>
     <picture>{b.mobile_image&&<source media="(max-width: 620px)" srcSet={b.mobile_image}/>}<img src={b.desktop_image} alt="" fetchPriority={i===0?'high':'auto'} loading={i===0?'eager':'lazy'}/></picture>
     <div className="hero-copy"><span className="hero-kicker"><Leaf size={15}/> THE BANGLADESHI PANTRY</span>
      {i===0?<h1>{b.title==='The goodness of home.'?<>The goodness<br/><em>of home.</em></>:b.title}</h1>:<h2>{b.title}</h2>}
      <p>{b.subtitle}</p><Link className="button hero-button" to={safeLink(b.url)}>{b.cta}<ChevronRight size={18}/></Link>
     </div>
    </div></SwiperSlide>)}
    <button className="hero-prev" aria-label="Previous banner"><ChevronLeft size={20}/></button><button className="hero-next" aria-label="Next banner"><ChevronRight size={20}/></button>
   </Swiper></div>}
   <div className="benefits">{benefits.map(([Icon,title,text])=><div key={title}><span className="benefit-icon"><Icon size={22}/></span><div><strong>{title}</strong><span>{text}</span></div></div>)}</div>
   <section className="home-section categories-home">
    <SectionHeading title="Shop by category" subtitle="Find something good for every shelf." to="/categories" link="All categories"/>
    {categories.error&&<ErrorText>{message(categories.error)}</ErrorText>}
    <div className="category-grid">{categories.isPending?Array.from({length:7},(_,i)=><div className="skeleton category-skeleton" key={i}/>):categories.data?.slice(0,7).map(c=><CategoryTile key={c.id} category={c}/>)}</div>
   </section>
   <ProductSection title="Flash Sale" subtitle="A little less for your pantry favourites." feature="flash_sale" to="/offers" icon={<Zap size={23} fill="currentColor"/>} extra={<Countdown until={settings.data?.flash_ends_at}/>}/>
   <div className="promo-grid">
    <Promo image="/images/honey.jpg" title="A spoonful of sunshine" text="Wildflower and forest honeys" to="/category/honey"/>
    <Promo image="/images/hamper.jpg" title="Goodness to give" text="Pantry favourites, packed to share" to="/category/gift-sets"/>
   </div>
   <ProductSection title="Best Sellers" subtitle="The staples shoppers come back for." feature="best_seller" to="/best-sellers"/>
   <ProductSection title="New Arrivals" subtitle="New finds for your next grocery shop." feature="new_arrival" to="/new-arrivals"/>
   <ProductSection title="Featured Products" subtitle="A few favourites from around the haat." feature="featured" to="/shop"/>
   {!!brands.data?.length&&<section className="home-section"><SectionHeading title="Popular brands"/><div className="brands-grid">{brands.data.map(b=><Link key={b.id} to={'/shop?brand='+b.id}><Leaf size={20}/>{b.name}</Link>)}</div></section>}
   <section className="home-section why"><div><h2>Why choose DeshiHaat?</h2><p>Bring the flavours of a Bangladeshi kitchen to your table with groceries for the way you cook and share.</p></div><div>{benefits.map(([Icon,title,text])=><article key={title}><Icon size={23}/><h3>{title}</h3><p>{text}</p></article>)}</div></section>
   <section className="home-section"><SectionHeading title="Customer reviews" subtitle="Hear from verified DeshiHaat shoppers."/>
    {reviews.error&&<ErrorText>{message(reviews.error)}</ErrorText>}
    {!!reviews.data?.length?<div className="review-grid">{reviews.data.map(r=><article key={r.id}><Rating value={r.rating}/><p>“{r.comment}”</p><strong>{r.name}</strong><span><BadgeCheck size={15}/> Verified buyer</span></article>)}</div>:<p className="muted">Published reviews will appear here.</p>}
   </section>
   <Newsletter/>
  </div>
 </>
}
function Countdown({until}:{until?:string}) {
 const [now,setNow]=useState(Date.now())
 useEffect(()=>{if(!until)return;const timer=setInterval(()=>setNow(Date.now()),1000);return()=>clearInterval(timer)},[until])
 const remaining=Math.floor((Date.parse(until??'')-now)/1000)
 if(!(remaining>0))return null
 const parts=[Math.floor(remaining/3600),Math.floor(remaining/60)%60,remaining%60].map(n=>String(n).padStart(2,'0'))
 return <span className="countdown" title="Time remaining"><Clock3 size={15}/>{parts.map((p,i)=><b key={i}>{p}</b>)}</span>
}
function SectionHeading({title,subtitle,to,link='View all',icon,extra}:{title:string;subtitle?:string;to?:string;link?:string;icon?:ReactNode;extra?:ReactNode}) {
 return <div className="section-heading"><div><h2>{icon&&<span className="section-icon">{icon}</span>}{title}{extra}</h2>{subtitle&&<p>{subtitle}</p>}</div>{to&&<Link to={to}>{link}<ChevronRight size={16}/></Link>}</div>
}
function ProductSection({title,subtitle,feature,to,icon,extra}:{title:string;subtitle:string;feature:'flash_sale'|'featured'|'best_seller'|'new_arrival';to:string;icon?:ReactNode;extra?:ReactNode}) {
 const {data,isPending,error}=useProducts({feature,sort:feature==='new_arrival'?'newest':'selling',limit:4})
 return <section className="home-section"><SectionHeading title={title} subtitle={subtitle} to={to} icon={icon} extra={extra}/>{error&&<ErrorText>{message(error)}</ErrorText>}<ProductGrid items={data?.items??[]} loading={isPending}/></section>
}
function Promo({title,text,image,to}:{title:string;text:string;image:string;to:string}) {
 return <Link to={to} className="promo"><img src={image} alt="" loading="lazy"/><div><p>{text}</p><h2>{title}</h2><span>Explore <ChevronRight size={15}/></span></div></Link>
}
function Newsletter() {
 const [busy,setBusy]=useState(false)
 async function submit(event:FormEvent<HTMLFormElement>) {
  event.preventDefault();const form=event.currentTarget,address=new FormData(form).get('email')
  setBusy(true)
  try{await result(backend().rpc('subscribe_newsletter',{address}));toast.success('You’re subscribed.');form.reset()}catch(e){toast.error(message(e))}finally{setBusy(false)}
 }
 return <section className="newsletter"><div><Mail size={24}/><div><h2>Good things in your inbox</h2><p>Sign up for offers, new arrivals and pantry finds.</p></div></div><form onSubmit={submit}><input name="email" required type="email" maxLength={254} aria-label="Email address" placeholder="Your email address"/><button className="button primary" disabled={busy}>Subscribe</button></form></section>
}


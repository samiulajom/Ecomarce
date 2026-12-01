import { Component,lazy,Suspense,useEffect,type ReactNode } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter,Route,Routes,useLocation } from 'react-router-dom'
import { QueryClient,QueryClientProvider } from '@tanstack/react-query'
import { Toaster } from 'sonner'
import { Layout } from './components/Layout'
import Home from './pages/Home'
import { StoreProvider } from './session'
import './styles.css'

const Shop=lazy(()=>import('./pages/Shop'))
const Categories=lazy(()=>import('./pages/Shop').then(m=>({default:m.Categories})))
const Product=lazy(()=>import('./pages/Product'))
const Cart=lazy(()=>import('./pages/Cart'))
const Wishlist=lazy(()=>import('./pages/Cart').then(m=>({default:m.Wishlist})))
const Checkout=lazy(()=>import('./pages/Checkout'))
const Track=lazy(()=>import('./pages/Checkout').then(m=>({default:m.TrackOrder})))
const Account=lazy(()=>import('./pages/Account'))
const Auth=lazy(()=>import('./pages/Auth'))
const About=lazy(()=>import('./pages/Info').then(m=>({default:m.About})))
const Contact=lazy(()=>import('./pages/Info').then(m=>({default:m.Contact})))
const NotFound=lazy(()=>import('./pages/Info').then(m=>({default:m.NotFound})))
const Admin=lazy(()=>import('./pages/Admin'))
const client=new QueryClient({defaultOptions:{queries:{staleTime:30000,retry:1,refetchOnWindowFocus:false}}})
class ErrorBoundary extends Component<{children:ReactNode},{failed:boolean}> {
 state={failed:false}
 static getDerivedStateFromError(){return {failed:true}}
 render(){return this.state.failed?<main className="container page"><h1>Something went wrong</h1><p>Reload the page to try again.</p><button className="button primary" onClick={()=>location.reload()}>Reload</button></main>:this.props.children}
}
function Navigation() {
 const {pathname}=useLocation()
 useEffect(()=>{window.scrollTo(0,0)},[pathname])
 return <Suspense fallback={<div className="container page"><div className="skeleton section-skeleton" aria-label="Loading page"/></div>}><Routes>
  <Route element={<Layout/>}>
   <Route index element={<Home/>}/>
   {['shop','offers','best-sellers','new-arrivals','search','category/:slug'].map(path=><Route key={path} path={path} element={<Shop/>}/>)}
   <Route path="categories" element={<Categories/>}/>
   <Route path="product/:slug" element={<Product/>}/>
   <Route path="cart" element={<Cart/>}/><Route path="wishlist" element={<Wishlist/>}/>
   <Route path="checkout" element={<Checkout/>}/><Route path="track-order" element={<Track/>}/>
   {['login','register','forgot-password','reset-password','auth/callback'].map(path=><Route key={path} path={path} element={<Auth/>}/>)}
   <Route path="account/:section?/:orderId?" element={<Account/>}/>
   <Route path="about" element={<About/>}/><Route path="contact" element={<Contact/>}/>
   <Route path="*" element={<NotFound/>}/>
  </Route>
  <Route path="admin/:section?" element={<Admin/>}/>
 </Routes></Suspense>
}
createRoot(document.getElementById('root')!).render(<ErrorBoundary><QueryClientProvider client={client}><BrowserRouter><StoreProvider><Navigation/><Toaster richColors position="top-right" closeButton/></StoreProvider></BrowserRouter></QueryClientProvider></ErrorBoundary>)


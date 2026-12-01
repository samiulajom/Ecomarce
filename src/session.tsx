import { createContext,useContext,useEffect,useRef,useState,type ReactNode } from 'react'
import type { Session } from '@supabase/supabase-js'
import { useQuery,useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { backend,message,result,supabase } from './api'
import { lineKey,localGet,localSet,type Line,type Product,type Variant } from './model'

type StoredLine=Omit<Line,'variant_id'>&{variant_id:string|null}
const normalizeLines=(rows:StoredLine[])=>rows.map(l=>({product_id:l.product_id,variant_id:l.variant_id??'',quantity:l.quantity}))
type Guest = {token:string;lines:Line[]}
const newGuest=():Guest=>({token:crypto.randomUUID(),lines:[]})
type Store = {
 session:Session|null; loading:boolean; staff:boolean; admin:boolean; roleLoading:boolean;
 lines:Line[]; wishlist:string[]; syncError:string; retrySync:()=>void; cartLoading:boolean;
 add:(product:Product,quantity?:number,variant?:Variant)=>Promise<boolean>;
 set:(line:Line,quantity:number)=>Promise<void>; clear:()=>Promise<void>; toggle:(id:string)=>Promise<void>; refreshCart:()=>Promise<void>;
}
const Context=createContext<Store|null>(null)
export function useStore() {
 const context=useContext(Context)
 if(!context) throw new Error('Store provider is missing')
 return context
}

export function StoreProvider({children}:{children:ReactNode}) {
 const [session,setSession]=useState<Session|null>(null)
 const [loading,setLoading]=useState(!!supabase)
 const [guest,setGuest]=useState(()=>localGet<Guest>('cart',newGuest()))
 const [localWishlist,setLocalWishlist]=useState(()=>localGet<string[]>('wishlist',[]))
 const guestRef=useRef(guest)
 const client=useQueryClient()
 const uid=session?.user.id
 useEffect(()=>{
  if(!supabase) return
  const {data:{subscription}}=supabase.auth.onAuthStateChange((_event,s)=>{
   setSession(s);setLoading(false)
  })
  return ()=>subscription.unsubscribe()
 },[])
 const role=useQuery({queryKey:['role',uid],enabled:!!uid,queryFn:()=>result<{role:string}|null>(backend().from('roles').select('role').eq('user_id',uid!).maybeSingle())})
 const staffRole=useQuery({queryKey:['staff',uid],enabled:!!uid,queryFn:()=>result<boolean>(backend().rpc('is_staff'))})
 const cartKey=['cart',uid]
 const cart=useQuery({queryKey:cartKey,enabled:!!uid,queryFn:async()=>{
  const current=guestRef.current
  if(current.lines.length) {
   const rows=await result<StoredLine[]>(backend().rpc('mutate_cart',{action:'merge',body:current.lines,token:current.token}))
   if(guestRef.current.token===current.token) {
    const empty=newGuest();guestRef.current=empty;localSet('cart',empty);setGuest(empty)
   }
   return normalizeLines(rows)
  }
  return normalizeLines(await result<StoredLine[]>(backend().from('cart_items').select('product_id,variant_id,quantity').order('created_at')))
 }})
 const wishKey=['wishlist',uid]
 const wish=useQuery({queryKey:wishKey,enabled:!!uid,queryFn:async()=>{
  const db=backend()
  const w=await result<{id:string}>(db.from('wishlists').select('id').eq('user_id',uid!).single())
  if(localWishlist.length) {
   await result(db.from('wishlist_items').upsert(localWishlist.map(product_id=>({wishlist_id:w.id,product_id})),{onConflict:'wishlist_id,product_id',ignoreDuplicates:true}))
   localSet('wishlist',[]);setLocalWishlist([])
  }
  const items=await result<{product_id:string}[]>(db.from('wishlist_items').select('product_id').eq('wishlist_id',w.id))
  return {id:w.id,ids:items.map(i=>i.product_id)}
 }})
 const lines=uid?cart.data??[]:guest.lines
 const wishlist=uid?wish.data?.ids??[]:localWishlist
 const queued=useRef(Promise.resolve())
 function updateGuest(lines:Line[]) {
  const next={token:crypto.randomUUID(),lines}
  guestRef.current=next;localSet('cart',next);setGuest(next)
 }
 function mutate(action:string,body:Line[]=[]) {
  const request=queued.current.then(async()=>{
   await client.cancelQueries({queryKey:cartKey})
   const rows=await result<StoredLine[]>(backend().rpc('mutate_cart',{action,body}))
   client.setQueryData(cartKey,normalizeLines(rows))
  })
  queued.current=request.catch(()=>{})
  return request
 }
 async function add(product:Product,quantity=1,variant?:Variant) {
  try {
   if(loading||uid&&!cart.isSuccess) throw new Error('Your cart is syncing. Please try again shortly.')
   if(product.variants?.length&&!variant) throw new Error('Select a product option first.')
   const stock=variant?.stock??product.stock
   if(stock<1) throw new Error('This item is out of stock.')
   const line={product_id:product.id,variant_id:variant?.id??'',quantity:Math.min(quantity,stock,99)}
   if(uid) await mutate('add',[line])
   else {
    const current=guestRef.current.lines
    const old=current.find(l=>lineKey(l)===lineKey(line))
    if(!old&&current.length>=50) throw new Error('Your cart supports up to 50 products.')
    updateGuest(old?current.map(l=>lineKey(l)===lineKey(line)?{...l,quantity:Math.min(stock,99,l.quantity+quantity)}:l):[...current,line])
   }
   toast.success(product.name+' added to your cart')
   return true
  } catch(error) {toast.error(message(error));return false}
 }
 async function set(line:Line,quantity:number) {
  try {
   if(uid) await mutate('set',[{...line,quantity}])
   else updateGuest(guestRef.current.lines.flatMap(l=>lineKey(l)!==lineKey(line)?[l]:quantity>0?[{...l,quantity}]:[]))
  } catch(error) {toast.error(message(error))}
 }
 async function clear(){
  try {if(uid) await mutate('clear');else updateGuest([])} catch(error) {toast.error(message(error))}
 }
 async function toggle(id:string) {
  try {
   if(loading||uid&&!wish.data) throw new Error('Your wishlist is syncing.')
   const existing=wishlist.includes(id)
   if(uid&&wish.data) {
    const table=backend().from('wishlist_items')
    await result(existing?table.delete().eq('wishlist_id',wish.data.id).eq('product_id',id):table.upsert({wishlist_id:wish.data.id,product_id:id},{onConflict:'wishlist_id,product_id',ignoreDuplicates:true}))
    await wish.refetch()
   } else {
    const next=existing?wishlist.filter(p=>p!==id):[...wishlist,id]
    localSet('wishlist',next);setLocalWishlist(next)
   }
   toast.success(existing?'Removed from wishlist':'Saved to wishlist')
  } catch(error) {toast.error(message(error))}
 }
 return <Context.Provider value={{session,loading,staff:!!staffRole.data,admin:!!staffRole.data&&role.data?.role==='ADMIN',roleLoading:!!uid&&(role.isPending||staffRole.isPending),lines,wishlist,syncError:uid&&(cart.error||wish.error)?message(cart.error||wish.error):'',retrySync:()=>{void cart.refetch();void wish.refetch()},cartLoading:!!uid&&cart.isPending,add,set,clear,toggle,refreshCart:async()=>{if(uid) await cart.refetch();else updateGuest([])}}}>{children}</Context.Provider>
}


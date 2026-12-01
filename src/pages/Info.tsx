import { useState,type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { Mail,MapPin } from 'lucide-react'
import { toast } from 'sonner'
import { backend,message,result } from '../api'
import { Empty,ErrorText } from '../components/Catalog'
import { Seo } from '../components/Seo'
import { Button } from '../components/ui/button'
export function About() {
 return <div className="container page"><Seo title="About DeshiHaat"/><div className="about-grid"><div><h1>The goodness of home.</h1><p>DeshiHaat is a Bangladeshi grocery shop for the foods that make a kitchen feel like home. Our shelves bring together honey, fragrant rice, spices, dried fruit and the staples we reach for week after week.</p><p>Find a familiar favourite, discover something new and have it delivered across Bangladesh.</p><Link to="/shop" className="button primary">Explore the pantry</Link></div><img src="/images/pantry.jpg" alt="Bangladeshi pantry staples"/></div></div>
}
export function Contact() {
 const [busy,setBusy]=useState(false),[error,setError]=useState('')
 const email=import.meta.env.VITE_CONTACT_EMAIL
 async function submit(e:FormEvent<HTMLFormElement>) {
  e.preventDefault();const form=e.currentTarget,data=new FormData(form);setBusy(true);setError('')
  try{await result(backend().rpc('send_contact',{sender:data.get('name'),address:data.get('email'),body:data.get('message')}));form.reset();toast.success('Your message was sent.')}catch(e){setError(message(e))}finally{setBusy(false)}
 }
 return <div className="container page"><Seo title="Contact"/><h1>Contact DeshiHaat</h1><p className="page-intro">Send a message about your order, delivery or our products.</p><div className="checkout-grid"><form className="form-stack panel" onSubmit={submit}><h2>Send a message</h2><label>Name<input required name="name" minLength={2} maxLength={100}/></label><label>Email address<input required name="email" type="email" maxLength={254}/></label><label>Message<textarea required name="message" minLength={10} maxLength={3000}/></label>{error&&<ErrorText>{error}</ErrorText>}<Button type="submit" className="primary" disabled={busy}>Send message</Button></form><aside className="panel"><h2>Customer support</h2><p className="inline-icon"><MapPin size={19}/> Bangladesh</p>{email&&<a className="inline-icon" href={'mailto:'+email}><Mail size={19}/>{email}</a>}<p><Link to="/track-order">Track your order</Link> using the number and code from your confirmation.</p></aside></div></div>
}
export function NotFound() {
 return <div className="container page"><Seo title="Page unavailable" noIndex/><Empty title="Page unavailable" text="You can find the full catalog in the shop."/></div>
}


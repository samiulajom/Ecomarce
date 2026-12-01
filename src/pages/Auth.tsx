import { useState } from 'react'
import { Link,Navigate,useLocation,useNavigate,useSearchParams } from 'react-router-dom'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import { Leaf } from 'lucide-react'
import { toast } from 'sonner'
import { backend,message,result,supabase } from '../api'
import { ErrorText } from '../components/Catalog'
import { Seo } from '../components/Seo'
import { Button } from '../components/ui/button'
import { origin,safeLink } from '../model'
import { useStore } from '../session'

const names:Record<string,[string,string]>={'/login':['Sign in','Welcome back to DeshiHaat.'],'/register':['Create an account','Save favourites and follow your orders.'],'/forgot-password':['Reset your password','We’ll send a secure password reset link.'],'/reset-password':['Choose a new password','Use at least eight characters.'],'/auth/callback':['Confirm your email','Complete verification to sign in.']}
const email=z.email().max(254)
const password=z.string().min(8).max(128)
const schemas={
 '/register':z.object({name:z.string().trim().min(2).max(100),email,password}),
 '/login':z.object({email,password:z.string().min(1).max(128)}),
 '/forgot-password':z.object({email}),
 '/reset-password':z.object({password})
}
type Fields={name?:string;email?:string;password?:string}
export default function Auth() {
 const {pathname}=useLocation()
 return <AuthForm key={pathname} path={pathname}/>
}
function AuthForm({path}:{path:string}) {
 const [params]=useSearchParams()
 const navigate=useNavigate()
 const {session,loading}=useStore()
 const [sent,setSent]=useState(''),[problem,setProblem]=useState('')
 const schema=schemas[path as keyof typeof schemas]??schemas['/login']
 const form=useForm<Fields>({resolver:zodResolver(schema) as never})
 const [title,subtitle]=names[path]??names['/login']
 const destination=safeLink(params.get('next')||'/account')
 const callbackError=params.get('error_description')??new URLSearchParams(location.hash.slice(1)).get('error_description')
 if(session&&['/login','/register','/auth/callback'].includes(path))return <Navigate to={destination} replace/>
 const register=path==='/register',forgot=path==='/forgot-password',reset=path==='/reset-password',callback=path==='/auth/callback'
 async function submit(values:Fields) {
  setProblem('')
  try{
   const auth=backend().auth
   if(register){
    const data=await result<{session:unknown}>(auth.signUp({email:values.email!,password:values.password!,options:{data:{name:values.name},emailRedirectTo:origin+'/auth/callback'}}))
    if(data.session)navigate(destination,{replace:true});else setSent('Check your inbox for the email verification link.')
   }else if(forgot){
    await result(auth.resetPasswordForEmail(values.email!,{redirectTo:origin+'/reset-password'}))
    setSent('If an account exists for this address, a reset link is on its way.')
   }else if(reset){
    if(!session)throw new Error('Open the password reset link from your email.')
    await result(auth.updateUser({password:values.password!}));toast.success('Password updated');navigate('/account',{replace:true})
   }else{
    await result(auth.signInWithPassword({email:values.email!,password:values.password!}));navigate(destination,{replace:true})
   }
  }catch(e){setProblem(message(e))}
 }
 function field(key:keyof Fields,label:string,type:string,autoComplete:string) {
  return <label>{label}<input type={type} autoComplete={autoComplete} {...form.register(key)} aria-invalid={!!form.formState.errors[key]}/>{form.formState.errors[key]&&<small className="error">{form.formState.errors[key]?.message}</small>}</label>
 }
 return <div className="container page auth-page"><Seo title={title} noIndex/><section className="panel auth-panel">
  <span className="brand-symbol"><Leaf size={24}/></span><h1>{title}</h1><p className="page-intro">{subtitle}</p>
  {!supabase&&<p className="notice">Account access requires a connected Supabase project.</p>}
  {(problem||callbackError)&&<ErrorText>{problem||callbackError}</ErrorText>}{sent&&<p role="status" className="notice">{sent}</p>}
  {callback?<p>{loading?'Checking verification…':callbackError?'You can try signing in again.':'Open the confirmation link from your inbox, or sign in if your email is verified.'}</p>:
   <form onSubmit={form.handleSubmit(submit)} className="form-stack" noValidate>
    {register&&field('name','Full name','text','name')}{!reset&&field('email','Email address','email','email')}{!forgot&&field('password','Password','password',register||reset?'new-password':'current-password')}
    {path==='/login'&&<Link className="forgot" to="/forgot-password">Forgot password?</Link>}
    <Button type="submit" className="primary full" disabled={form.formState.isSubmitting||!supabase}>{form.formState.isSubmitting?'Please wait…':forgot?'Send reset link':reset?'Update password':title}</Button>
   </form>}
  <p className="auth-bottom">{path==='/login'?<>New to DeshiHaat? <Link to={'/register?next='+encodeURIComponent(destination)}>Create an account</Link></>:<Link to="/login">Back to sign in</Link>}</p>
 </section></div>
}


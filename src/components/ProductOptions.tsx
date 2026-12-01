import { money,type Product,type Variant } from '../model'

export function ProductOptions({product,variant,onChange}:{product:Product;variant?:Variant;onChange:(id:string)=>void}) {
 const variants=product.variants??[]
 if(!variants.length)return null
 const names=product.option_names??[]
 if(!names.length||variants.some(row=>row.options?.length!==names.length)){
  return <label>Option<select value={variant?.id??''} onChange={event=>onChange(event.target.value)}>
   {variants.map(row=><option key={row.id} value={row.id}>{row.name} · {money(row.price)}{!row.stock?' · Sold out':''}</option>)}
  </select></label>
 }
 return <div className="product-options">
  {names.map((name,index)=>{
   const activeValues=new Set(variants.map(row=>row.options![index]))
   const values=[...new Set([...(product.option_values?.[index]??[]).filter(value=>activeValues.has(value)),...activeValues])]
   return <label key={name}>{name}<select value={variant?.options?.[index]??''} onChange={event=>{
    const matches=variants.filter(row=>row.options![index]===event.target.value)
    const exact=matches.find(row=>row.options!.every((value,at)=>at===index||value===variant?.options?.[at]))
    const next=exact??matches.find(row=>row.stock>0)??matches[0]
    if(next)onChange(next.id)
   }}>
    {values.map(value=><option value={value} key={value}>{value}{variants.some(row=>row.stock>0&&row.options![index]===value)?'':' · Sold out'}</option>)}
   </select></label>
  })}
 </div>
}

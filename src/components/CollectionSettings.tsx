import { useState } from 'react'
import { Button } from './ui/button'
import type { Choice,Row } from '../pages/AdminProducts'

const fields={title:'Product title',variant_title:'Variant title',product_type:'Product type',vendor:'Vendor',sku:'SKU',
 tag:'Tag',category:'Category',price:'Selling price (BDT)',compare_at:'Compare-at price (BDT)',stock:'Inventory stock'}
const equal={eq:'is equal to',neq:'is not equal to'}
const text={...equal,contains:'contains',not_contains:'does not contain',starts:'starts with',ends:'ends with'}
const numeric={...equal,gt:'is greater than',gte:'is at least',lt:'is less than',lte:'is at most'}
const compareAt={...numeric,is_set:'is set',is_not_set:'is not set'}
type Field=keyof typeof fields
type Rule={field:Field;operator:string;value:string}
const emptyRule:Rule={field:'tag',operator:'eq',value:''}
const isNumeric=(field:Field)=>['price','compare_at','stock'].includes(field)

export default function CollectionSettings({row,categories,products}:{row:Row|null;categories:Choice[];products:Choice[]}) {
 const [mode,setMode]=useState(String(row?.collection_mode??'manual'))
 const [rules,setRules]=useState(()=>((row?.collection_rules as Rule[]|undefined)??[]).map(rule=>({...rule,key:crypto.randomUUID()})))
 const [picked,setPicked]=useState<string[]>(()=>Array.isArray(row?.manual_product_ids)?row.manual_product_ids:[])
 const [term,setTerm]=useState('')
 function update(key:string,patch:Partial<Rule>){setRules(rows=>rows.map(rule=>rule.key===key?{...rule,...patch}:rule))}
 function addRule(){setRules(rows=>[...rows,{...emptyRule,key:crypto.randomUUID()}])}
 return <section className="form-stack collection-settings">
  <label>Collection type<select name="collection_mode" value={mode} onChange={event=>{
   setMode(event.target.value);if(event.target.value!=='manual'&&!rules.length)addRule()
  }}><option value="manual">Manual</option><option value="all">Smart — match all conditions</option><option value="any">Smart — match any condition</option></select></label>
  <input type="hidden" name="collection_rules" value={JSON.stringify(mode==='manual'?[]:rules.map(({field,operator,value})=>({field,operator,value:value.trim()})))}/>
  <input type="hidden" name="manual_product_ids" value={JSON.stringify(picked)}/>
  {mode==='manual'?<>
   <label>Find products<input type="search" value={term} placeholder="Search product titles" onChange={e=>setTerm(e.target.value)}/></label>
   {!!picked.length&&<div className="button-row">{picked.map(id=><Button key={id} className="outline"
    onClick={()=>setPicked(ids=>ids.filter(item=>item!==id))}>{products.find(product=>product.id===id)?.name??id} ×</Button>)}</div>}
   <div className="collection-picker">{products.filter(product=>!picked.includes(product.id)&&product.name.toLowerCase().includes(term.trim().toLowerCase())).slice(0,12).map(product=>
    <Button key={product.id} className="plain" onClick={()=>setPicked(ids=>[...ids,product.id])}>Add {product.name}</Button>)}</div>
  </>:<>
   {rules.map(rule=>{
    const operators=rule.field==='compare_at'?compareAt:isNumeric(rule.field)?numeric:rule.field==='tag'||rule.field==='category'?equal:text
    const takesValue=rule.operator!=='is_set'&&rule.operator!=='is_not_set'
    return <div key={rule.key} className="collection-condition">
     <label>Condition field<select value={rule.field} onChange={e=>update(rule.key,{field:e.target.value as Field,operator:'eq',value:''})}>
      {Object.entries(fields).map(([key,label])=><option key={key} value={key}>{label}</option>)}</select></label>
     <label>Comparison<select value={rule.operator} onChange={e=>update(rule.key,{operator:e.target.value})}>
      {Object.entries(operators).map(([key,label])=><option key={key} value={key}>{label}</option>)}</select></label>
     {takesValue?<label>Condition value{rule.field==='category'?<select required value={rule.value} onChange={e=>update(rule.key,{value:e.target.value})}>
      <option value="">Choose category</option>{categories.filter(category=>category.id!==row?.id).map(category=><option key={category.id} value={category.id}>{category.name}</option>)}
     </select>:<input required value={rule.value} type={isNumeric(rule.field)?'number':'text'} step={rule.field==='stock'?'1':'any'} maxLength={180}
      onChange={e=>update(rule.key,{value:e.target.value})}/>}</label>:<span/>}
     <Button className="plain" disabled={rules.length===1} onClick={()=>setRules(rows=>rows.filter(item=>item.key!==rule.key))}>Remove</Button>
    </div>
   })}
   <Button className="outline" disabled={rules.length>=60} onClick={addRule}>Add condition</Button>
  </>}
 </section>
}

import { useRef,useState,type FormEvent,type ReactNode } from 'react'
import { toast } from 'sonner'
import { backend,message,result,uploadImage,uploadProductMedia } from '../api'
import { ErrorText } from '../components/Catalog'
import { ProductDescription } from '../components/ProductDescription'
import ProductMediaEditor,{ type EditableMedia } from '../components/ProductMediaEditor'
import { Button } from '../components/ui/button'
import { mediaUrl,money,productUnits,slugify,type InventoryPolicy,type MetafieldType,type ProductMedia,type ProductMetafield,type ProductStatus,type ProductUnit,type UnitPricing } from '../model'
import type { Choice,Row } from './AdminProducts'

type Stock={variant_id:string|null;stock:number;low_stock_threshold:number}
type SavedVariant={id:string;name:string;sku:string;price:number;active:boolean;option_values?:string[];
 barcode?:string;sale_price?:number|null;cost_price?:number|null;weight?:number|null;image?:string;
 inventory_policy?:InventoryPolicy|null;unit_pricing?:UnitPricing}
type VariantDraft={key:string;record?:SavedVariant;values:string[];active:boolean}
type OptionValue={key:string;value:string}
type Option={key:string;name:string;values:OptionValue[]}
export type ProductRow=Row&{name:string;slug:string;sku:string;price:number;active:boolean;image:string;
 status?:ProductStatus;option_names?:string[];option_values?:string[][];media?:ProductMedia[];inventory:Stock[];
 product_images:{url:string;sort_order:number}[];product_variants:SavedVariant[]}
export const productStatuses={active:'Active',draft:'Draft',archived:'Archived',unlisted:'Unlisted'}
const policies={deny:'Track inventory and stop at zero',continue:'Track inventory and continue selling',untracked:'Do not track inventory'}
const uid=()=>crypto.randomUUID()
const optionValue=(value=''):OptionValue=>({key:uid(),value})
const split=(values:string)=>[...new Set(values.split(',').map(value=>value.trim()).filter(Boolean))]
const combination=(values:string[])=>JSON.stringify(values)
const unitOptions=Object.keys(productUnits) as ProductUnit[]
const metafieldTypes:Record<MetafieldType,string>={text:'Text',multiline:'Multiline text',number:'Number',date:'Date',boolean:'True or false',url:'URL'}

function Section({title,children}:{title:string;children:ReactNode}) {
 return <section className="panel product-editor-section"><h3>{title}</h3>{children}</section>
}
function Field({name,label,value='',type='text',required=false,min,max,step,minLength,maxLength,placeholder,pattern}:{name:string;label:string;value?:number|string|null;type?:string;
 required?:boolean;min?:number;max?:number;step?:string;minLength?:number;maxLength?:number;placeholder?:string;pattern?:string}) {
 return <label>{label}<input name={name} type={type} defaultValue={value??''} min={min} max={max} step={step} required={required}
  minLength={minLength} maxLength={maxLength} placeholder={placeholder} pattern={pattern}/></label>
}
function Pricing({prefix='',price,compare,cost,unit,children,modern}:{prefix?:string;price?:number|null;compare?:number|null;cost?:number|null;unit?:UnitPricing;children?:ReactNode;modern:boolean}) {
 const [current,setCurrent]=useState(price!=null&&Number.isFinite(price)?String(price):''),[costValue,setCost]=useState(String(cost??''))
 const [measureUnit,setMeasureUnit]=useState<ProductUnit>(unit?.unit??'g'),[baseUnit,setBaseUnit]=useState<ProductUnit>(unit?.base_unit??unit?.unit??'g')
 const compatibleUnits=unitOptions.filter(value=>productUnits[value].family===productUnits[measureUnit].family)
 const margin=Number(current)>0&&costValue!==''?((Number(current)-Number(costValue))/Number(current)*100).toFixed(1):null
 const priceField=<label>Price (BDT)<input name={prefix+'price'} type="number" min={modern?'0':'.01'} step=".01" required value={current} onChange={e=>setCurrent(e.target.value)}/></label>
 const otherPrices=<>
   <Field name={prefix+'compare'} label="Compare-at price (BDT)" type="number" min={0} step=".01" value={compare}/>
   <label>Cost per item (BDT)<input name={prefix+'cost'} type="number" min="0" step=".01" value={costValue} onChange={e=>setCost(e.target.value)}/></label>
 </>
 const unitFields=<>
  {margin!==null&&<p className="muted">Profit {money(Number(current)-Number(costValue))} · Margin {margin}%</p>}
  {modern&&<details open={unit?.amount?true:undefined}><summary>Unit pricing</summary>
   <div className="admin-form-grid">
    <Field name={prefix+'measure_amount'} label="Total measurement" type="number" min={0.001} step="any" value={unit?.amount}/>
    <label>Total measurement unit<select name={prefix+'measure_unit'} value={measureUnit} onChange={e=>{
     const next=e.target.value as ProductUnit
     setMeasureUnit(next)
     if(productUnits[baseUnit].family!==productUnits[next].family)setBaseUnit(next)
    }}>{unitOptions.map(value=><option key={value}>{value}</option>)}</select></label>
    <Field name={prefix+'measure_base'} label="Base measurement" type="number" min={0.001} step="any" value={unit?.base}/>
    <label>Base measurement unit<select name={prefix+'measure_base_unit'} value={baseUnit} onChange={e=>setBaseUnit(e.target.value as ProductUnit)}>
     {compatibleUnits.map(value=><option key={value}>{value}</option>)}
    </select></label>
   </div>
  </details>}
 </>
 return children?<><div className="variant-quick-fields">{priceField}{children}</div>
  {modern&&<details><summary>Compare-at, cost and unit pricing</summary><div className="admin-form-grid">{otherPrices}</div>{unitFields}</details>}</>:
  <><div className="admin-form-grid">{priceField}{otherPrices}</div>{unitFields}</>
}
function DescriptionEditor({initial,format}:{initial:string;format:string}) {
 const [value,setValue]=useState(initial),[formatted,setFormatted]=useState(format==='formatted')
 const input=useRef<HTMLTextAreaElement>(null)
 function insert(before:string,after='',sample='Text'){
  const field=input.current
  if(!field)return
  const {selectionStart:start,selectionEnd:end}=field
  const selection=value.slice(start,end)||sample
  setFormatted(true)
  setValue(value.slice(0,start)+before+selection+after+value.slice(end))
  requestAnimationFrame(()=>{field.focus();field.setSelectionRange(start+before.length,start+before.length+selection.length)})
 }
 return <>
  <input type="hidden" name="description_format" value={formatted?'formatted':'plain'}/>
  <div className="button-row description-tools" aria-label="Description formatting">
   <Button className="outline" onClick={()=>insert('**','**')}>Bold</Button>
   <Button className="outline" onClick={()=>insert('_','_')}>Italic</Button>
   <Button className="outline" onClick={()=>insert('\n\n## ','\n\n','Heading')}>Heading</Button>
   <Button className="outline" onClick={()=>insert('\n\n- ','\n\n','List item')}>List item</Button>
   <Button className="outline" onClick={()=>insert('[','](https://example.com)','Link text')}>Link</Button>
   <Button className="plain" disabled={!formatted} onClick={()=>setFormatted(false)}>Plain text</Button>
  </div>
  <label>Description<textarea ref={input} name="description" value={value} maxLength={18000} onChange={e=>setValue(e.target.value)}/></label>
  {formatted&&<details><summary>Preview description</summary><ProductDescription value={value} formatted/></details>}
 </>
}

export default function ProductEditor({item,modern,categories,brands,onClose,onSaved}:{item:ProductRow|null;modern:boolean;categories:Choice[];brands:Choice[];onClose:()=>void;onSaved:()=>Promise<void>}) {
 const base=item?.inventory.find(row=>!row.variant_id)
 const val=(key:string)=>String(item?.[key]??'')
 const [title,setTitle]=useState(item?.name??''),[handle,setHandle]=useState(item?.slug??'')
 const [media,setMedia]=useState<EditableMedia[]>(()=>{
  const rows=item?.media?.length?item.media:[...(item?.product_images??[])].sort((a,b)=>a.sort_order-b.sort_order).map(row=>({url:row.url,type:'image' as const,alt:''}))
  const cover=item?.image?{type:'image' as const,url:item.image,alt:String(item.image_alt||rows.find(row=>row.url===item.image)?.alt||'')}:null
  return (cover?[cover,...rows.filter(row=>row.url!==cover.url)]:rows).map(row=>({...row,key:uid()}))
 })
 const [variants,setVariants]=useState<VariantDraft[]>(()=>[...(item?.product_variants??[])]
  .sort((a,b)=>Number(b.active)-Number(a.active)||a.name.localeCompare(b.name))
  .map(record=>({key:record.id,values:record.option_values??[],record,active:record.active})))
 const [options,setOptions]=useState<Option[]>(()=> (item?.option_names??[]).map((name,index)=>({key:uid(),name,
  values:(item?.option_values?.[index]??[...new Set(variants.filter(row=>row.active).map(row=>row.values[index]).filter(Boolean))]).map(optionValue)})))
 const [appliedOptions,setAppliedOptions]=useState(options)
 const [metafields,setMetafields]=useState(()=>Object.entries((item?.specifications??{}) as Record<string,ProductMetafield>).map(([name,value])=>({
  key:uid(),name,type:typeof value==='string'?'text' as const:value.type,value:typeof value==='string'?value:value.value
 })))
 const [error,setError]=useState(''),[busy,setBusy]=useState(false),[uploading,setUploading]=useState(false)
 const [seoTitle,setSeoTitle]=useState(val('seo_title')),[seoDescription,setSeoDescription]=useState(val('seo_description'))
 const [categoryId,setCategoryId]=useState(val('category_id')),[brandId,setBrandId]=useState(val('brand_id'))
 const [collections,setCollections]=useState<string[]>(()=>Array.isArray(item?.collection_ids)?item.collection_ids:[])
 const [published,setPublished]=useState(item?.online_store!==false)
 const [requiresShipping,setRequiresShipping]=useState(item?.requires_shipping!==false)
 const form=useRef<HTMLFormElement>(null)
 const generatedHandle=useRef('product-'+uid().slice(0,8))
 const slug=handle.trim()||slugify(title)||generatedHandle.current
 const publishAt=val('publish_at')?new Date(Date.parse(val('publish_at'))+6*60*60*1000).toISOString().slice(0,16):''
 const mediaLimit=modern?15:13
 const variantLimit=modern?250:30

 async function upload(files:FileList) {
  if(!files?.length)return
  setUploading(true);setError('')
  try {
   if(media.length+files.length>mediaLimit)throw new Error('Add up to '+mediaLimit+(modern?' media items.':' images.'))
   const uploaded=await Promise.allSettled([...files].map(async file=>modern?uploadProductMedia(file):{url:await uploadImage(file),type:'image' as const,alt:''}))
   const successful=uploaded.flatMap(row=>row.status==='fulfilled'?[{...row.value,key:uid()}]:[])
   setMedia(rows=>[...rows,...successful])
   const failed=uploaded.filter(row=>row.status==='rejected')
   if(failed.length)setError(failed.length+' upload'+(failed.length===1?'':'s')+' failed. '+message(failed[0].reason))
  }catch(e){setError(message(e))}finally{setUploading(false)}
 }
 function updateMetafield(key:string,patch:{name?:string;value?:string;type?:MetafieldType}) {
  setMetafields(rows=>rows.map(row=>row.key===key?{...row,...patch}:row))
 }
 function combinations() {
  const names=options.map(option=>option.name.trim())
  const values=options.map(option=>option.values.map(row=>row.value.trim()).filter(Boolean))
  if(names.some(name=>!name||name.length>40)||new Set(names.map(name=>name.toLowerCase())).size!==names.length||
   values.some(group=>!group.length||group.some(value=>value.length>40)||new Set(group.map(value=>value.toLowerCase())).size!==group.length))
   throw new Error('Enter a unique name and distinct values for each option, up to 40 characters each.')
  if(values.reduce((count,group)=>count*group.length,1)>250)throw new Error('Create up to 250 variant combinations.')
  return {names,groups:values,values:values.length?values.reduce<string[][]>((rows,group)=>rows.flatMap(row=>group.map(value=>[...row,value])),[[]]):[]}
 }
 function generate() {
  setError('')
  try {
   const {values,groups}=combinations()
   if(!values.length)throw new Error('Add at least one option.')
   function retarget(row:VariantDraft){
    return options.map((option,index)=>{
     const oldIndex=appliedOptions.findIndex(previous=>previous.key===option.key)
     if(oldIndex<0)return !appliedOptions.length&&index===0&&row.record?row.record.name:groups[index][0]
     const oldValue=appliedOptions[oldIndex].values.find(value=>value.value.trim()===row.values[oldIndex])
     return option.values.find(value=>value.key===oldValue?.key)?.value.trim()
    })
   }
   const used=new Set<string>()
   const next=values.map(value=>{
    const match=variants.find(row=>row.active&&!used.has(row.key)&&JSON.stringify(retarget(row))===combination(value))
     ??variants.find(row=>!used.has(row.key)&&combination(row.values)===combination(value))
    if(match)used.add(match.key)
    return match?{...match,values:value}:{key:uid(),values:value,active:true}
   })
   const archived=variants.filter(row=>row.record&&!used.has(row.key)).map(row=>({...row,active:false}))
   if(next.length+archived.length>250)throw new Error('This product can save up to 250 variants, including archived variants.')
   setVariants([...next,...archived])
   setAppliedOptions(options)
  }catch(e){setError(message(e))}
 }
 async function save(e:FormEvent<HTMLFormElement>) {
  e.preventDefault()
  setBusy(true);setError('')
  const data=new FormData(e.currentTarget)
  const str=(name:string)=>String(data.get(name)??'').trim()
  const num=(name:string)=>str(name)===''?null:Number(str(name))
  function pricing(prefix=''){
   const actual=num(prefix+'price'), compare=num(prefix+'compare')
   if(actual===null||compare!==null&&compare<=actual)throw new Error('Compare-at prices must be higher than the selling price.')
   const amount=num(prefix+'measure_amount'),base=num(prefix+'measure_base')
   if((amount===null)!==(base===null))throw new Error('Enter both measurements for unit pricing.')
   return {price:compare??actual,sale_price:compare===null?null:actual,cost_price:num(prefix+'cost'),
    unit_pricing:amount===null?{}:{amount,base,unit:str(prefix+'measure_unit'),base_unit:str(prefix+'measure_base_unit')}}
  }
  try {
   const {names,values,groups}=combinations()
   const active=variants.filter(row=>row.active)
   const validOptions=new Set(values.map(combination))
   if(names.length&&(JSON.stringify(appliedOptions.map(option=>option.values.map(value=>value.value.trim()).filter(Boolean)))!==JSON.stringify(groups)
    ||!active.length||active.some(row=>!validOptions.has(combination(row.values)))))
    throw new Error('Generate variants after changing the product options.')
   const specs=metafields.filter(row=>row.name.trim()).map(({name,type,value:raw})=>{
    const value=raw.trim()
    if(type==='url'&&!mediaUrl(value))throw new Error('Enter a valid URL for '+name+'.')
    return [name.trim(),type==='text'?value:{type,value}] as const
   })
   if(new Set(specs.map(([name])=>name)).size!==specs.length)throw new Error('Use a unique name for each metafield.')
   if(media.some(row=>!mediaUrl(row.url.trim())))throw new Error('Enter valid media URLs or remove empty media rows.')
   const prices=pricing()
   const status=str('status'), cover=(!modern||media.length>15)?media[0]:undefined
   const details={
    id:item?.id,expected_stock:base?.stock,expected_threshold:base?.low_stock_threshold,name:title.trim(),slug,
    sku:str('sku'),category_id:categoryId||null,brand_id:brandId||null,
    price:prices.price,sale_price:prices.sale_price,cost_price:prices.cost_price,
    weight:num('weight'),unit:str('unit'),image:cover?.url.trim()??'',
    description:str('description'),short_description:str('short_description'),
    specifications:Object.fromEntries(specs),tags:split(str('tags')),seo_title:seoTitle.trim(),seo_description:seoDescription.trim(),
    ...(modern?{
     barcode:str('barcode'),product_type:str('product_type'),vendor:str('vendor'),collection_ids:collections,unit_pricing:prices.unit_pricing,
     image_alt:cover?.alt??'',media:media.slice(cover?1:0).map(({type,url,alt})=>({type,url:url.trim(),alt:alt.trim()})),
     description_format:str('description_format'),redirect_old_slug:data.has('redirect_old_slug'),
     status,online_store:published,publish_at:str('publish_at')?new Date(str('publish_at')+'+06:00').toISOString():null,
     tax_rate:num('tax_rate')??0,inventory_policy:str('inventory_policy'),requires_shipping:requiresShipping,package_name:str('package_name'),
     origin_country:str('origin_country').toUpperCase(),hs_code:str('hs_code'),option_names:names,option_values:groups,template:str('template')
    }:{active:status==='active'}),
    ...Object.fromEntries(['featured','best_seller','new_arrival','flash_sale'].map(key=>[key,data.has(key)]))
   }
   const payload=variants.map(row=>{
    const prefix=row.key+'-', stock=item?.inventory.find(entry=>entry.variant_id===row.record?.id)
    const selectedImage=str(prefix+'image')
    const variantImage=media.find(item=>item.key===selectedImage)?.url??selectedImage
    if(variantImage&&!mediaUrl(variantImage))throw new Error('Enter a valid variant image URL.')
    return {id:row.record?.id,name:row.active&&names.length?row.values.join(' / '):str(prefix+'name')||row.record?.name,
     active:row.active,sku:str(prefix+'sku'),stock:num(prefix+'stock'),expected_stock:stock?.stock,
     ...(modern?{
      option_values:names.length?row.values:[],barcode:str(prefix+'barcode'),...pricing(prefix),
      weight:num(prefix+'weight'),image:variantImage,inventory_policy:str(prefix+'inventory_policy')||null,
      low_stock_threshold:num(prefix+'threshold'),expected_threshold:stock?.low_stock_threshold
     }:{price:num(prefix+'price')})}
   })
   const gallery=modern?[]:media.slice(1).map(row=>row.url.trim())
   await result(backend().rpc('save_product',{details,gallery,variants:payload,stock_count:num('stock'),threshold:num('threshold')}))
   await onSaved();toast.success('Product saved')
  }catch(e){setError(message(e))}finally{setBusy(false)}
 }
 const productPrice=item?.sale_price==null?item?.price:Number(item.sale_price)
 const manualCollections=categories.filter(row=>row.collection_mode===undefined||row.collection_mode==='manual')
 function editOption(key:string,patch:Partial<Option>){
  setOptions(rows=>rows.map(option=>option.key===key?{...option,...patch}:option))
 }
 return <form ref={form} className="product-editor" onSubmit={save}>
  <div className="product-editor-heading"><h2>{item?'Edit '+item.name:'Add a product'}</h2>
   {item&&<a className="button outline" href={'/product/'+item.slug} target="_blank" rel="noreferrer">Open storefront page</a>}
  </div>
  <fieldset disabled={busy||uploading} className="product-editor-grid">
   <div className="product-editor-main">
    <Section title="Product details">
     <label>Title<input name="name" required maxLength={180} value={title} onChange={e=>setTitle(e.target.value)}/></label>
     <Field name="short_description" label="Short description" value={val('short_description')} maxLength={400}/>
     <DescriptionEditor initial={val('description')} format={val('description_format')}/>
    </Section>
    <Section title="Media">
     <ProductMediaEditor media={media} onChange={setMedia} onUpload={files=>void upload(files)} uploading={uploading}/>
    </Section>
    <Section title="Pricing">
     <Pricing price={productPrice} compare={item?.sale_price!=null?item?.price:null} cost={val('cost_price')?Number(item?.cost_price):null} unit={item?.unit_pricing as UnitPricing|undefined}/>
     <Field name="tax_rate" label="VAT rate (%)" value={val('tax_rate')||0} type="number" min={0} max={100} step=".01"/>
    </Section>
    <Section title="Inventory">
     <label>Inventory policy<select name="inventory_policy" defaultValue={val('inventory_policy')||'deny'}>{Object.entries(policies).map(([key,label])=><option key={key} value={key}>{label}</option>)}</select></label>
     <div className="admin-form-grid">
      <Field name="sku" label="SKU" value={val('sku')} maxLength={80}/>
      <Field name="barcode" label="Barcode (ISBN, UPC, GTIN, etc.)" value={val('barcode')} maxLength={100}/>
      <Field name="stock" label="Available quantity" type="number" required value={base?.stock??0}/>
      <Field name="threshold" label="Low stock threshold" type="number" min={0} required value={base?.low_stock_threshold??5}/>
     </div>
    </Section>
    <Section title="Shipping">
     <label className="editor-check"><input type="checkbox" checked={requiresShipping} onChange={e=>setRequiresShipping(e.target.checked)}/> Physical product requires shipping</label>
     <fieldset className="admin-form-grid editor-shipping-fields" hidden={!requiresShipping} disabled={!requiresShipping}>
      <Field name="weight" label="Weight (kg)" type="number" min={0} step=".01" value={val('weight')}/>
      <Field name="package_name" label="Package name" value={val('package_name')} maxLength={120}/>
      <Field name="origin_country" label="Country of origin (2-letter code)" value={val('origin_country')} maxLength={2} pattern="[A-Za-z]{2}" placeholder="BD"/>
      <Field name="hs_code" label="Harmonized System code" value={val('hs_code')} maxLength={10} pattern="[0-9]{6,10}"/>
     </fieldset>
    </Section>
    <Section title="Variants">
     {options.map(option=><div className="variant-option-card" key={option.key}>
      <label>Option type<input value={option.name} maxLength={40} placeholder="Size, Color or Weight" onChange={e=>editOption(option.key,{name:e.target.value})}/></label>
      <div className="variant-value-list">
       {option.values.map((value,index)=><div className="variant-value-row" key={value.key}>
        <label>{option.name.trim()||'Option'} value {index+1}<input value={value.value} maxLength={40} placeholder={index?'Another value':'e.g. 250 g'}
         onChange={e=>editOption(option.key,{values:option.values.map(item=>item.key===value.key?{...item,value:e.target.value}:item)})}
         onKeyDown={e=>{if(e.key==='Enter'){e.preventDefault();if(value.value.trim())editOption(option.key,{values:[...option.values,optionValue()]})}}}/></label>
        <Button className="plain" aria-label={'Remove option value '+(index+1)} disabled={option.values.length===1}
         onClick={()=>editOption(option.key,{values:option.values.filter(item=>item.key!==value.key)})}>Remove</Button>
       </div>)}
      </div>
      <div className="button-row">
       <Button className="outline" disabled={option.values.length>=250} onClick={()=>editOption(option.key,{values:[...option.values,optionValue()]})}>Add value</Button>
       <Button className="plain" onClick={()=>setOptions(rows=>rows.filter(row=>row.key!==option.key))}>Remove option type</Button>
      </div>
     </div>)}
     <div className="button-row">
      <Button className="outline" disabled={options.length>=3} onClick={()=>setOptions(rows=>[...rows,{key:uid(),name:'',values:[optionValue()]}])}>Add option type</Button>
      {options.length>0?<Button className="outline" onClick={generate}>Generate variants</Button>:<Button className="outline" disabled={variants.length>=250} onClick={()=>setVariants(rows=>[...rows,{key:uid(),values:[],active:true}])}>Add variant</Button>}
     </div>
     {variants.map((row,index)=>{
      const record=row.record,prefix=row.key+'-',stock=item?.inventory.find(entry=>entry.variant_id===record?.id)
      return <article key={row.key} className="editor-variant">
       <h4>{row.values.length?row.values.join(' / '):record?.name||'Variant '+(index+1)}{!row.active?' · Archived':''}</h4>
       {(!options.length||!row.active)&&<Field name={prefix+'name'} label="Variant name" value={record?.name??row.values.join(' / ')} required maxLength={100}/>}
       <Pricing prefix={prefix} price={record?.sale_price??record?.price??form.current?.querySelector<HTMLInputElement>('[name="price"]')?.valueAsNumber}
        compare={record?.sale_price!=null?record.price:null} cost={record?.cost_price} unit={record?.unit_pricing}>
        <Field name={prefix+'stock'} label="Available quantity" type="number" required value={stock?.stock??0}/>
       </Pricing>
       <details><summary>SKU, image and inventory policy</summary>
        <div className="admin-form-grid">
         <Field name={prefix+'sku'} label="SKU" value={record?.sku??''} maxLength={80}/>
         <Field name={prefix+'barcode'} label="Barcode" value={record?.barcode??''} maxLength={100}/>
         <Field name={prefix+'threshold'} label="Low stock threshold" type="number" min={0} value={stock?.low_stock_threshold}/>
         <Field name={prefix+'weight'} label="Weight (kg)" type="number" min={0} step=".01" value={record?.weight}/>
         <label>Variant image<select name={prefix+'image'} defaultValue={media.find(item=>item.type==='image'&&item.url===record?.image)?.key??record?.image??''}>
          <option value="">Use product cover</option>
          {record?.image&&!media.some(item=>item.type==='image'&&item.url===record.image)&&<option value={record.image}>Current variant image</option>}
          {media.filter(item=>item.type==='image').map((item,index)=><option key={item.key} value={item.key}>{item.alt||'Image '+(index+1)}</option>)}
         </select></label>
         <label>Inventory policy<select name={prefix+'inventory_policy'} defaultValue={record?.inventory_policy??''}><option value="">Use product policy</option>{Object.entries(policies).map(([key,label])=><option key={key} value={key}>{label}</option>)}</select></label>
        </div>
       </details>
       <Button className="plain" onClick={()=>setVariants(rows=>record?rows.map(entry=>entry.key===row.key?{...entry,active:!entry.active}:entry):rows.filter(entry=>entry.key!==row.key))}>{record?row.active?'Archive variant':'Restore variant':'Remove variant'}</Button>
      </article>
     })}
    </Section>
    <Section title="Storefront metafields">
     {metafields.map(field=><div key={field.key} className="admin-form-grid">
      <label>Name<input value={field.name} required maxLength={100} onChange={e=>updateMetafield(field.key,{name:e.target.value})}/></label>
      <label>Value type<select value={field.type} onChange={e=>updateMetafield(field.key,{type:e.target.value as MetafieldType,value:e.target.value==='boolean'?'false':''})}>
       {Object.entries(metafieldTypes).map(([type,label])=><option key={type} value={type}>{label}</option>)}
      </select></label>
      <label>Value{field.type==='boolean'?<select aria-label="Metafield value" value={field.value} onChange={e=>updateMetafield(field.key,{value:e.target.value})}><option value="false">False</option><option value="true">True</option></select>:
       field.type==='multiline'?<textarea value={field.value} maxLength={1000} onChange={e=>updateMetafield(field.key,{value:e.target.value})}/>:
       <input value={field.value} type={field.type==='date'||field.type==='number'?field.type:'text'} required={field.type!=='text'} step={field.type==='number'?'any':undefined} maxLength={1000} onChange={e=>updateMetafield(field.key,{value:e.target.value})}/>}</label>
      <Button className="plain" onClick={()=>setMetafields(rows=>rows.filter(row=>row.key!==field.key))}>Remove</Button>
     </div>)}
     <Button className="outline" onClick={()=>setMetafields(rows=>[...rows,{key:uid(),name:'',type:'text',value:''}])}>Add metafield</Button>
    </Section>
    <Section title="Search engine listing">
     <div className="search-preview"><strong>{seoTitle||title||'Product title'} | DeshiHaat</strong><span>/product/{slug}</span>{seoDescription&&<p>{seoDescription}</p>}</div>
     <label>Page title<input value={seoTitle} maxLength={70} onChange={e=>setSeoTitle(e.target.value)}/></label>
     <label>Meta description<textarea value={seoDescription} maxLength={320} onChange={e=>setSeoDescription(e.target.value)}/></label>
     <label>URL handle<input value={handle} onChange={e=>setHandle(e.target.value)} placeholder={slug} pattern="[a-z0-9]+(-[a-z0-9]+)*"/></label>
     {item&&slug!==item.slug&&<label className="editor-check"><input type="checkbox" name="redirect_old_slug" defaultChecked/> Redirect the old product URL</label>}
    </Section>
   </div>
   <aside className="product-editor-main">
    <Section title="Status">
     <label>Product status<select name="status" defaultValue={item?.status??(item?.active===false?'archived':'active')}>{Object.entries(productStatuses).map(([value,label])=><option value={value} key={value}>{label}</option>)}</select></label>
    </Section>
    <Section title="Publishing">
     <label className="editor-check"><input type="checkbox" checked={published} onChange={e=>setPublished(e.target.checked)}/> Online store</label>
     <Field name="publish_at" label="Schedule publication (Dhaka time)" type="datetime-local" value={publishAt}/>
    </Section>
    <Section title="Organization">
     <label>Category<select value={categoryId} onChange={e=>setCategoryId(e.target.value)}><option value="">Uncategorized</option>
      {categoryId&&!categories.some(row=>row.id===categoryId)&&<option value={categoryId}>Current category</option>}
      {categories.map(row=><option value={row.id} key={row.id}>{row.name}</option>)}</select></label>
     <label>Brand<select value={brandId} onChange={e=>setBrandId(e.target.value)}><option value="">No brand</option>
      {brandId&&!brands.some(row=>row.id===brandId)&&<option value={brandId}>Current brand</option>}
      {brands.map(row=><option value={row.id} key={row.id}>{row.name}</option>)}</select></label>
     <Field name="product_type" label="Product type" value={val('product_type')} maxLength={100}/>
     <Field name="vendor" label="Vendor" value={val('vendor')} maxLength={120}/>
     <Field name="unit" label="Unit or pack label" value={val('unit')} maxLength={80}/>
     <Field name="tags" label="Tags, comma separated" value={Array.isArray(item?.tags)?item.tags.join(', '):''}/>
     {manualCollections.length>0&&<details><summary>Additional collections</summary><div className="editor-collections">
      {manualCollections.map(row=><label className="editor-check" key={row.id}><input type="checkbox" checked={collections.includes(row.id)}
       onChange={e=>setCollections(ids=>e.target.checked?[...ids,row.id]:ids.filter(id=>id!==row.id))}/>{row.name}</label>)}
     </div></details>}
    </Section>
    <Section title="Storefront">
     <label>Product template<select name="template" defaultValue={val('template')||'standard'}><option value="standard">Standard</option><option value="compact">Compact</option></select></label>
     {([['featured','Featured'],['best_seller','Best seller'],['new_arrival','New arrival'],['flash_sale','Flash sale']] as const).map(([key,label])=><label className="editor-check" key={key}><input name={key} type="checkbox" defaultChecked={!!item?.[key]}/>{label}</label>)}
    </Section>
   </aside>
  </fieldset>
  {error&&<ErrorText>{error}</ErrorText>}
  <div className="button-row product-editor-actions"><Button type="submit" className="primary" disabled={busy||uploading}>{uploading?'Uploading…':busy?'Saving…':'Save product'}</Button>
   <Button className="outline" disabled={busy||uploading} onClick={onClose}>Cancel</Button></div>
 </form>
}

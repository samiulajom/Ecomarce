import { useRef,useState,type PointerEvent } from 'react'
import { ArrowLeft,ArrowRight,Box,Grip,Image,Play,Upload } from 'lucide-react'
import { mediaUrl,type ProductMedia } from '../model'
import { Button } from './ui/button'
import { Modal } from './ui/dialog'

export type EditableMedia=ProductMedia&{key:string}
const imageTypes='image/jpeg,image/png,image/webp,image/avif'

export default function ProductMediaEditor({media,onChange,onUpload,uploading,imagesOnly=false,maxItems=15}:{media:EditableMedia[];onChange:(rows:EditableMedia[])=>void;
 onUpload:(files:FileList)=>void;uploading:boolean;imagesOnly?:boolean;maxItems?:number}) {
 const input=useRef<HTMLInputElement>(null)
 const dragged=useRef('')
 const [dropTarget,setDropTarget]=useState(''),[fileOver,setFileOver]=useState(false)
 const [edit,setEdit]=useState<EditableMedia|null>(null),[error,setError]=useState('')
 const firstImage=media.find(row=>row.type==='image')?.key
 function move(from:number,to:number) {
  if(from===to||from<0||to<0||to>=media.length)return
  const next=[...media], [item]=next.splice(from,1)
  next.splice(to,0,item);onChange(next)
 }
 function underPointer(event:PointerEvent<HTMLButtonElement>) {
  return document.elementFromPoint(event.clientX,event.clientY)?.closest<HTMLElement>('[data-media-key]')?.dataset.mediaKey??''
 }
 function endDrag(event:PointerEvent<HTMLButtonElement>) {
  const target=underPointer(event)
  move(media.findIndex(row=>row.key===dragged.current),media.findIndex(row=>row.key===target))
  dragged.current='';setDropTarget('')
 }
 function open(row:EditableMedia) {setError('');setEdit(row)}
 function apply() {
  if(!edit)return
  const url=edit.url.trim()
  if(!mediaUrl(url)){setError('Enter a valid media URL.');return}
  const saved={...edit,url,alt:edit.alt.trim()}
  onChange(media.some(row=>row.key===saved.key)?media.map(row=>row.key===saved.key?saved:row):[...media,saved])
  setEdit(null)
 }
 return <>
  <div className={'media-upload-zone'+(fileOver?' drag-over':'')} onDragOver={event=>{
   if(event.dataTransfer.types.includes('Files')){event.preventDefault();setFileOver(true)}
  }} onDragLeave={event=>{if(!(event.relatedTarget instanceof Node)||!event.currentTarget.contains(event.relatedTarget))setFileOver(false)}} onDrop={event=>{
   if(!event.dataTransfer.files.length)return
   event.preventDefault();setFileOver(false);if(!uploading)onUpload(event.dataTransfer.files)
  }}>
   <input type="file" className="media-file-input" ref={input} aria-label="Upload product media" tabIndex={-1} multiple
    accept={imagesOnly?imageTypes:imageTypes+',video/mp4,video/webm,.glb'} onChange={event=>{
    if(event.target.files?.length)onUpload(event.target.files)
    event.target.value=''
   }}/>
   <div className="button-row">
    <Button className="outline" disabled={uploading||media.length>=maxItems} onClick={()=>input.current?.click()}><Upload size={17}/> Upload files</Button>
    <Button className="plain" disabled={uploading||media.length>=maxItems} onClick={()=>open({key:crypto.randomUUID(),type:'image',url:'',alt:''})}>Add from URL</Button>
   </div>
   <small>{uploading?'Uploading media…':imagesOnly?'Drop images here.':'Drop images, videos or GLB models here.'}</small>
  </div>
  {!!media.length&&<div className="editor-media-grid">{media.map((row,index)=>{
   const label=row.type==='image'?'image':row.type==='video'?'video':'3D model'
   return <article className={'editor-media-card'+(dropTarget===row.key?' drop-target':'')} key={row.key} data-media-key={row.key}>
    <button type="button" className="editor-media-preview" aria-label={'Edit '+label+' '+(index+1)} onClick={()=>open(row)}>
     {row.type==='image'&&mediaUrl(row.url)?<img src={row.url} alt={row.alt||''} draggable={false}/>:
      row.type==='video'?<Play size={25}/>:row.type==='model'?<Box size={25}/>:<Image size={25}/>}
     {firstImage===row.key&&<span>Cover</span>}
    </button>
    <div className="media-card-actions">
     <button type="button" aria-label={'Drag '+label+' '+(index+1)} className="media-drag-handle"
      onPointerDown={event=>{dragged.current=row.key;event.currentTarget.setPointerCapture(event.pointerId);setDropTarget(row.key)}}
      onPointerMove={event=>{if(dragged.current)setDropTarget(underPointer(event))}}
      onPointerUp={endDrag} onPointerCancel={()=>{dragged.current='';setDropTarget('')}}><Grip size={17}/></button>
     <button type="button" aria-label={'Move '+label+' '+(index+1)+' earlier'} disabled={!index} onClick={()=>move(index,index-1)}><ArrowLeft size={16}/></button>
     <button type="button" aria-label={'Move '+label+' '+(index+1)+' later'} disabled={index===media.length-1} onClick={()=>move(index,index+1)}><ArrowRight size={16}/></button>
    </div>
   </article>
  })}</div>}
  {edit&&<Modal title={edit.type==='image'?'Image details':'Media details'} onClose={()=>setEdit(null)}>
   <div className="form-stack">
    {edit.type==='image'&&mediaUrl(edit.url)&&<img className="editor-media-modal-image" src={edit.url} alt={edit.alt}/>}
    {!imagesOnly&&<label>Media type<select value={edit.type} onChange={e=>setEdit({...edit,type:e.target.value as ProductMedia['type']})}>
     <option value="image">Image</option><option value="video">Video</option><option value="model">3D model (GLB)</option>
    </select></label>}
    <label>Media URL<input value={edit.url} onChange={e=>setEdit({...edit,url:e.target.value})}/></label>
    {!imagesOnly&&<label>{edit.type==='image'?'Alt text':'Media title'}<textarea rows={2} value={edit.alt} maxLength={300} onChange={e=>setEdit({...edit,alt:e.target.value})}/></label>}
    {error&&<p className="error" role="alert">{error}</p>}
    <div className="button-row">
     <Button className="primary" onClick={apply}>Save media details</Button>
     {media.some(row=>row.key===edit.key)&&<Button className="plain" onClick={()=>{onChange(media.filter(row=>row.key!==edit.key));setEdit(null)}}>Remove media</Button>}
    </div>
   </div>
  </Modal>}
 </>
}

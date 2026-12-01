import { createElement,useEffect,useState } from 'react'
import { Box,Maximize2,Play } from 'lucide-react'
import { mediaUrl,photo,type Product,type ProductMedia } from '../model'
import { Modal } from './ui/dialog'

const viewerSource='https://ajax.googleapis.com/ajax/libs/model-viewer/4.4.0/model-viewer.min.js'
function ModelViewer({url,alt}:{url:string;alt:string}) {
 const [ready,setReady]=useState(()=>!!customElements.get('model-viewer'))
 useEffect(()=>{
  if(ready)return
  let mounted=true
  if(!document.querySelector('script[data-product-model-viewer]')){
   const script=document.createElement('script')
   script.type='module';script.src=viewerSource;script.dataset.productModelViewer='true'
   document.head.append(script)
  }
  void customElements.whenDefined('model-viewer').then(()=>{if(mounted)setReady(true)})
  return ()=>{mounted=false}
 },[ready])
 return ready?createElement('model-viewer',{src:url,alt,'camera-controls':'','touch-action':'pan-y'})
  :<a className="button outline" href={url} download>Download 3D model</a>
}

function videoEmbed(url:string) {
 const link=new URL(url,location.origin)
 const path=link.pathname.split('/').filter(Boolean)
 if(['www.youtube.com','youtube.com','m.youtube.com','youtu.be'].includes(link.hostname)){
  const id=link.hostname==='youtu.be'?path[0]:link.searchParams.get('v')??(['embed','shorts'].includes(path[0])?path[1]:null)
  if(id&&/^[\w-]{11}$/.test(id))return 'https://www.youtube-nocookie.com/embed/'+id
 }
 if(['vimeo.com','www.vimeo.com','player.vimeo.com'].includes(link.hostname)){
  const id=path.at(-1)
  if(id&&/^\d+$/.test(id))return 'https://player.vimeo.com/video/'+id
 }
 return ''
}

export function productGallery(product:Product) {
 const media:ProductMedia[]=[
  ...(product.image&&!product.media?.some(row=>row.type==='image'&&row.url===product.image)?
   [{url:product.image,alt:product.image_alt||product.name,type:'image' as const}]:[]),
  ...(product.media??[]),
  ...(product.images??[]).map(url=>({url,alt:product.name,type:'image' as const}))
 ]
 const seen=new Set<string>()
 const valid=media.filter(item=>{
  if(!mediaUrl(item.url)||seen.has(item.url))return false
  seen.add(item.url)
  return true
 })
 return valid.length?valid:[{url:photo(),alt:product.name,type:'image' as const}]
}

export function ProductGallery({gallery,initialImage,name}:{gallery:ProductMedia[];initialImage?:string;name:string}) {
 const [selected,setSelected]=useState(initialImage??''),[zoom,setZoom]=useState(false)
 const current=gallery.find(item=>item.url===selected)??gallery[0]
 if(!current)return null
 const alt=current.alt||name
 const embed=current.type==='video'?videoEmbed(current.url):''
 return <div className="detail-gallery">
  {current.type==='image'?<button className="gallery-main" onClick={()=>setZoom(true)} aria-label="Zoom product image"><img src={current.url} alt={alt}/><span><Maximize2 size={19}/></span></button>:
   <div className="gallery-main gallery-interactive">
    {current.type==='model'?<ModelViewer url={current.url} alt={alt}/>:
     embed?<iframe src={embed} title={alt} allow="fullscreen; encrypted-media; picture-in-picture" allowFullScreen/>:
      <video src={current.url} controls playsInline aria-label={alt} preload="metadata"/>}
   </div>}
  {gallery.length>1&&<div className="thumbnail-list">{gallery.map((item,index)=>{
   const label=item.type==='image'?'View image ':item.type==='video'?'Play video ':'View 3D model '
   return <button type="button" key={item.url} aria-label={label+(index+1)} aria-pressed={current.url===item.url} onClick={()=>setSelected(item.url)}>
    {item.type==='image'?<img src={item.url} alt=""/>:item.type==='video'?<Play size={23}/>:<Box size={23}/>}
   </button>
  })}</div>}
  {zoom&&current.type==='image'&&<Modal title={name} onClose={()=>setZoom(false)}><img className="zoom-image" src={current.url} alt={alt}/></Modal>}
 </div>
}

import type { Banner, Brand, Category, Product, Zone } from './model.ts'
const groups = [
 ['Honey','honey','Meghna Naturals','honey','Sundarban Wild Honey|490|590|500 g;Black Seed Flower Honey|580|0|500 g;Mustard Blossom Honey|360|420|350 g'],
 ['Dates','dates','Haat Harvest','dates','Premium Ajwa Dates|890|1090|500 g;Soft Medjool Dates|1150|1290|500 g;Sukkari Rutab Dates|690|0|500 g'],
 ['Nuts & Dry Fruits','nuts-dry-fruits','Haat Harvest','cashews','Whole Roasted Cashews|540|650|250 g;Whole California Almonds|530|0|250 g|almonds;Sun-dried Apricots|420|490|250 g|apricots;Mixed Nuts & Fruit|690|0|300 g|almonds'],
 ['Oils & Ghee','oils-ghee','Palli Kitchen','mustard','Cold-Pressed Mustard Oil|380|450|500 ml;Traditional Cow Ghee|720|850|400 g|ghee;Virgin Coconut Oil|460|0|250 ml|coconut;Family Pack Mustard Oil|690|760|1 L'],
 ['Spices','spices','Palli Kitchen','turmeric','Ground Turmeric|145|175|100 g;Stone-ground Turmeric|260|0|200 g;Whole Dried Turmeric|190|0|150 g'],
 ['Rice & Grains','rice-grains','Delta Fields','rice','Aromatic Kalijira Rice|315|360|1 kg;Chinigura Rice|290|0|1 kg;Premium Miniket Rice|190|0|1 kg'],
 ['Tea & Beverages','tea-beverages','Hill & Leaf','tea','Sylhet Masala Tea|260|320|100 g;Sylhet Black Tea|225|0|100 g;Spiced Milk Tea Blend|345|0|150 g'],
 ['Lentils & Pulses','lentils-pulses','Delta Fields','lentils','Deshi Masoor Dal|145|0|500 g;Whole Red Lentils|280|0|1 kg;Split Masoor Dal|255|290|1 kg'],
 ['Snacks','snacks','Palli Kitchen','snacks','Bengali Chira Mix|155|0|250 g;Roasted Muri Mix|190|225|300 g;Spiced Puffed Rice|135|0|200 g'],
 ['Seeds','seeds','Meghna Naturals','seeds','Whole White Chia Seeds|285|340|200 g;White Chia Refill|510|0|400 g'],
 ['Pickles','pickles','Palli Kitchen','pickle','Homestyle Lime Pickle|245|290|300 g;Hot Lime Pickle|270|0|300 g'],
 ['Gift Sets','gift-sets','Haat Harvest','hamper','Deshi Pantry Hamper|1790|1990|1 box;Breakfast Gift Basket|1490|0|1 box']
]
export const demoId = (n:number) => '11111111-1111-4111-8111-'+String(n).padStart(12,'0')
const slugify = (s:string) => s.toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'')
const img = (name:string) => '/images/'+name+'.jpg'
export const brands:Brand[] = [...new Set(groups.map(g=>g[2]))].map((name,i)=>({id:demoId(500+i),name,slug:slugify(name)}))
export const categories:Category[] = groups.map(([name,slug,,image],i)=>({id:demoId(400+i),name,slug,image:img(image),sort_order:i,description:'Browse our selection of '+name.toLowerCase()+'.'}))
let index=0
export const products:Product[] = groups.flatMap(([category,,brand,image,items],group) => items.split(';').map((record,i)=>{
 const [name,price,old,unit,extra]=record.split('|'); const n=index++
 return {id:demoId(n+1),name,slug:n===0?'sundarban-honey':slugify(name),sku:'DH-'+(1001+n),category_id:categories[group].id,brand_id:brands.find(b=>b.name===brand)?.id,price:Number(old)||Number(price),sale_price:Number(old)?Number(price):null,unit,image:img(extra||image),stock:n===30?0:n===28?4:11+n*13%65,rating:[4.9,4.8,4.7,5,4.6][n%5],review_count:12+n*3,sold:180-n*3,featured:i===0,best_seller:i===0&&group<8,new_arrival:i===1,flash_sale:i===0&&group<7,tags:[category,brand,'pantry'],description:name+' brings a little more variety to your everyday pantry. Store sealed in a cool, dry place.',variants:name==='Traditional Cow Ghee'?[{id:demoId(301),name:'400 g',sku:'DH-GHEE-400',price:720,stock:17},{id:demoId(302),name:'800 g',sku:'DH-GHEE-800',price:1350,stock:9}]:undefined,short_description:'Carefully selected and packed in '+unit+' portions.',specifications:{Size:unit,Brand:brand},created_at:'2026-10-'+String(n%28+1).padStart(2,'0')+'T00:00:00Z'}
}))
export const banners:Banner[] = [
 ['The goodness of home.','Discover wholesome pantry essentials, from golden Sundarban honey to handpicked dates and aromatic spices.','Shop now','/shop','pantry'],
 ['A sweeter pantry.','Explore floral, golden honeys for a spoonful of everyday sweetness.','Explore honey','/category/honey','honey'],
 ['Naturally satisfying.','Find dates, roasted nuts and dried fruit for your snack cupboard.','Shop dates','/category/dates','dates'],
 ['Make it more fragrant.','Stock up on spices and oils for the meals you make most.','Shop spices','/category/spices','turmeric'],
 ['Good food to share.','Send someone a basket filled with pantry favourites.','Explore gift sets','/category/gift-sets','hamper']
].map(([title,subtitle,cta,url,image],i)=>({id:demoId(600+i),title,subtitle,cta,url,desktop_image:img(image),mobile_image:img(image),sort_order:i,active:true}))
export const zones:Zone[] = [
 {id:'dhaka',label:'Inside Dhaka',fee:60,estimate:'1–2 business days',free_threshold:2000,active:true},
 {id:'outside',label:'Outside Dhaka',fee:120,estimate:'2–4 business days',active:true},
 {id:'express',label:'Express',fee:150,estimate:'Same day where available',active:true}
]
export const coupons = [
 {code:'WELCOME10',kind:'percent',amount:10,minimum:500,max_discount:200},
 {code:'HAAT100',kind:'fixed',amount:100,minimum:1000},
 {code:'SHIPFREE',kind:'delivery',amount:0,minimum:1500},
 {code:'PANTRY15',kind:'percent',amount:15,minimum:1000,max_discount:300,category_ids:[categories[5].id,categories[7].id]},
 {code:'HONEY50',kind:'fixed',amount:50,minimum:400,product_ids:[products[0].id]}
]


export const demoReviews = [
 ['Nusrat','Arrived neatly packed and tasted great.',1],
 ['Arif','The texture was lovely and it was fresh.',2],
 ['Samia','Good size for keeping in the pantry.',3],
 ['Fahim','Exactly what I needed for my kitchen.',4],
 ['Tania','The pack was sealed well on arrival.',5],
 ['Shakil','Would happily add this to my next order.',6],
 ['Nabila','A good pantry staple for the price.',7],
 ['Mahmud','Our family enjoyed this with breakfast.',8],
 ['Afrin','I appreciated the careful packaging.',9],
 ['Imran','The quality was consistent across the pack.',10]
].flatMap(([name,comment,n],i)=>[Number(n),Number(n)+11].map((item,j)=>({
 id:demoId(900+i*2+j),product_id:demoId(item),name:String(name),comment:String(comment),
 rating:(i+j)%3?5:4,images:[] as string[],created_at:'2026-10-21T09:00:00Z'
})))


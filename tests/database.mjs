import { PGlite } from '@electric-sql/pglite'
import { pgcrypto } from '@electric-sql/pglite/contrib/pgcrypto'
import { readFile,readdir } from 'node:fs/promises'
import assert from 'node:assert/strict'
const db=new PGlite({extensions:{pgcrypto}})
await db.exec(`create role anon; create role authenticated; create role service_role bypassrls;
create schema auth; create schema storage;
grant usage on schema auth,storage to public;
create table auth.users (id uuid primary key, email text, raw_user_meta_data jsonb, instance_id uuid, aud text, role text, encrypted_password text, email_confirmed_at timestamptz, raw_app_meta_data jsonb, created_at timestamptz, updated_at timestamptz, confirmation_token text, recovery_token text, email_change_token_new text, email_change text);
create table auth.identities (provider_id text,user_id uuid references auth.users,identity_data jsonb,provider text,last_sign_in_at timestamptz,created_at timestamptz,updated_at timestamptz,unique(provider_id,provider));
create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$;
create function auth.role() returns text language sql stable as $$ select nullif(current_setting('request.jwt.claim.role',true),'') $$;
create table storage.buckets (id text primary key,name text,public bool,file_size_limit bigint,allowed_mime_types text[]);
create table storage.objects (id uuid primary key,name text,bucket_id text);
alter table storage.objects enable row level security;
create function storage.foldername(name text) returns text[] language sql immutable as $$ select string_to_array(name,'/') $$;`)
for(const file of (await readdir('supabase/migrations')).sort()) {
 await db.exec((await readFile('supabase/migrations/'+file,'utf8')).replace(/^\ufeff/,''))
 console.log('Applied '+file)
}
const users=['a','b','c','d'].map(ch=>ch.repeat(8)+'-'+ch.repeat(4)+'-4'+ch.repeat(3)+'-8'+ch.repeat(3)+'-'+ch.repeat(12))
for(const [i,id] of users.entries())await db.query("insert into auth.users(id,email,raw_user_meta_data) values($1,$2,$3)",[id,'test'+i+'@example.test',{name:'Example Customer'}])
await db.query("update public.roles set role='ADMIN' where user_id=$1",[users[2]])
await db.query("update public.roles set role='MANAGER' where user_id=$1",[users[3]])
const [{rows:[p]},{rows:[v]}]=await Promise.all([
 db.query("insert into public.products(name,slug,sku,price,cost_price) values('Honey','honey','H01',500,200) returning id"),
 db.query("insert into public.products(name,slug,sku,price) values('Ghee','ghee','G01',300) returning id")
])
const {rows:[variant]}=await db.query("insert into public.product_variants(product_id,name,sku,price) values($1,'500 g','G02',700) returning id",[v.id])
await db.query("insert into public.inventory(product_id,variant_id,stock) values($1,null,7),($2,$3,4)",[p.id,v.id,variant.id])
await db.exec("insert into public.coupons(code,kind,amount,minimum,usage_limit,per_user_limit) values('WELCOME10','percent',10,300,1,1)")
const as=async(role,uid='')=>{await db.exec('reset role; set role '+role);await db.query("select set_config('request.jwt.claim.sub',$1,false),set_config('request.jwt.claim.role',$2,false)",[uid,role])}
const call=async(sql,args=[]) => (await db.query(sql,args)).rows
const line={product_id:p.id,variant_id:'',quantity:2}
const lines=JSON.stringify([line])
const address=JSON.stringify({name:'Example Customer',phone:'01712345678',email:'test@example.test',division:'Dhaka',district:'Dhaka',upazila:'Dhanmondi',area:'Dhanmondi',full_address:'Road 7, House 21',postal_code:'1209'})
const orderSql="select public.place_order($1,$2,'dhaka','cod',$3,$4) as o"
const key1='12345678-1234-4234-8234-123456789abc'
await as('anon')
assert.equal((await call('select count(*) from public.catalog_products'))[0].count,2)
await assert.rejects(()=>call('select cost_price from public.products'),/permission denied/)
await assert.rejects(()=>call("select public.checkout_quote($1,'dhaka','')",[JSON.stringify([{product_id:v.id,quantity:1}])]),/variant/)
const [quote]=await call("select public.checkout_quote($1,'dhaka','WELCOME10') as q",[lines])
assert.deepEqual(quote.q,{total:960,discount:100,shipping:60,subtotal:1000})
await as('authenticated',users[0])
assert.equal((await call('select count(*) from public.profiles'))[0].count,1)
await assert.rejects(()=>call("update public.roles set role='ADMIN'"),/permission denied/)
await assert.rejects(()=>call("select public.submit_review($1,5::smallint,'Great honey')",[p.id]),/after delivery/)
const mergeSql="select quantity from public.mutate_cart('merge',$1,$2)"
assert.deepEqual(await call(mergeSql,[lines,key1]),[{quantity:2}])
assert.deepEqual(await call(mergeSql,[lines,key1]),[{quantity:2}])
await call("select * from public.mutate_cart('add',$1)",[JSON.stringify([{...line,quantity:1}])])
const [{o}]=await call(orderSql,[lines,address,'WELCOME10',key1])
assert.equal(o.total,960)
assert.deepEqual(await call(orderSql,[lines,address,'WELCOME10',key1]),[{o}])
assert.deepEqual(await call('select quantity from public.cart_items'),[{quantity:1}])
const [{id:oid}]=await call('select id from public.orders')
await as('authenticated',users[1])
assert.equal((await call('select count(*) from public.orders'))[0].count,0)
assert.equal((await call('select count(*) from public.cart_items'))[0].count,0)
assert.deepEqual(await call('select public.track_order($1) as o',[o.number]),[{o:null}])
assert.equal((await call('select public.track_order($1,$2) as o',[o.number,o.tracking_code]))[0].o.status,'Pending')
await assert.rejects(()=>call("select public.transition_order($1,'Confirmed')",[oid]),/Staff/)
await as('authenticated',users[2])
assert.equal((await call('select public.is_admin() as a'))[0].a,true)
assert.deepEqual(await call('select stock,reserved_stock from public.inventory where product_id=$1',[p.id]),[{stock:5,reserved_stock:2}])
await call("select public.transition_order($1,'Cancelled')",[oid])
await call("select public.transition_order($1,'Cancelled')",[oid])
assert.deepEqual(await call('select stock,reserved_stock from public.inventory where product_id=$1',[p.id]),[{stock:7,reserved_stock:0}])
await as('authenticated',users[0])
const key2='12345678-1234-4234-8234-123456789aaa'
const [{o:second}]=await call(orderSql,[lines,address,'WELCOME10',key2])
assert.notEqual(second.number,o.number)
await as('authenticated',users[3])
assert.deepEqual(await call('select public.is_staff() as staff,public.is_admin() as admin'),[{staff:true,admin:false}])
const [{id:orderId}]=await call('select id from public.orders where number=$1',[second.number])
for(const next of ['Confirmed','Processing','Packed','Shipped','Out for Delivery','Delivered'])await call('select public.transition_order($1,$2)',[orderId,next])
assert.deepEqual(await call('select stock,reserved_stock from public.inventory where product_id=$1',[p.id]),[{stock:5,reserved_stock:0}])
await as('authenticated',users[0])
await call("select public.submit_review($1,5::smallint,'Great honey')",[p.id])
assert.equal((await call('select count(*) from public.catalog_reviews'))[0].count,0)
await as('authenticated',users[2])
await call("update public.reviews set status='Approved'")
await as('anon')
assert.equal((await call('select count(*) from public.catalog_reviews'))[0].count,1)
console.log('Verified RLS, quote, cart merge, checkout replay, tracking, inventory, delivery and review moderation.')



await as('authenticated',users[0])
await assert.rejects(()=>call('select public.admin_overview(30)'),/Staff/)
assert.deepEqual(await call('select id from public.admin_inventory'),[])
await assert.rejects(()=>call("insert into public.categories(name,slug) values('Test Category','test-category')"),/row-level/)
await as('authenticated',users[2])
const [{id:parent}]=await call("insert into public.categories(name,slug) values('Test Category','test-category') returning id")
const [{id:child}]=await call("insert into public.categories(name,slug,parent_id) values('Child Category','child-category',$1) returning id",[parent])
await assert.rejects(()=>call('update public.categories set parent_id=$1 where id=$2',[child,parent]),/loop/)
await call("update public.categories set name='Updated Category' where id=$1",[parent])
const save="select public.save_product($1,$2,$3,$4,$5) as id"
const create={name:'Admin Product',slug:'admin-product',sku:'ADMIN-P1',price:100,category_id:child,active:true}
const [{id:created}]=await call(save,[create,JSON.stringify(['/images/honey.jpg']),JSON.stringify([{name:'Large',sku:'ADMIN-L1',price:200,stock:5}]),10,4])
assert.equal((await call('select stock from public.catalog_products where id=$1',[created]))[0].stock,5)
await call("update public.inventory set stock=8 where product_id=$1 and variant_id is null",[created])
const edited={...create,id:created,name:'Edited Admin Product',expected_stock:10,expected_threshold:4}
await assert.rejects(()=>call(save,[edited,'[]','[]',9,4]),/stock changed/i)
assert.equal((await call('select name from public.products where id=$1',[created]))[0].name,'Admin Product')
await call(save,[edited,'[]','[]',10,4])
assert.equal((await call('select stock from public.catalog_products where id=$1',[created]))[0].stock,8)
await call('delete from public.products where id=$1',[created])
await call('delete from public.categories where id=$1',[child])
await assert.rejects(()=>call('delete from public.products where id=$1',[p.id]),/order history/)
assert.ok((await call('select public.admin_overview(30) as v'))[0].v.orders>=2)
await call("update public.site_settings set value=value||'{\"payments\":[\"cod\",\"sslcommerz\"]}' where id='storefront'")
await as('anon')
const key3='12345678-1234-4234-8234-123456789aab'
const onlineSql="select public.place_order($1,$2,'dhaka','sslcommerz','',$3) as o"
const [{o:online}]=await call(onlineSql,[lines,address,key3])
assert.match(online.number,/^DH-\d{4}-\d{6}$/)
await assert.rejects(()=>call("select public.gateway_prepare($1,$2,$3)",[online.number,online.tracking_code,key3]),/permission denied/)
await as('service_role')
const [{id:onlineId}]=await call('select id from public.orders where number=$1',[online.number])
assert.equal((await call('select public.gateway_prepare($1,$2,$3) as v',[online.number,online.tracking_code,key3]))[0].v.id,onlineId)
await assert.rejects(()=>call('select public.gateway_prepare($1,$2,$3)',[online.number,online.tracking_code,key3]),/in progress/)
await assert.rejects(()=>call("select public.record_gateway_payment($1,'gateway-id-1',37,false)",[onlineId]),/mismatch/)
await call("select public.record_gateway_payment($1,'gateway-id-1',$2,true)",[onlineId,online.total])
await call("select public.record_gateway_payment($1,'gateway-id-1',$2,true)",[onlineId,online.total])
await as('authenticated',users[3])
await assert.rejects(()=>call("select public.transition_order($1,'Confirmed')",[onlineId]),/risk review/)
await assert.rejects(()=>call('select public.approve_payment_review($1)',[onlineId]),/Administrator/)
await as('authenticated',users[2])
await call('select public.approve_payment_review($1)',[onlineId])
assert.equal((await call('select status from public.orders where id=$1',[onlineId]))[0].status,'Confirmed')
console.log('Verified admin CRUD and reporting, safe stock edits, category hierarchy, payment idempotency and risk review.')

const richProduct={
 name:'Variant Product',slug:'variant-product',price:90,status:'draft',category_id:parent,
 collection_ids:[parent],description:'**Formatted**',description_format:'formatted',
 media:[{type:'image',url:'/images/honey.jpg',alt:'Jar'}],image_alt:'Jar',vendor:'Test Vendor',
 product_type:'Pantry',specifications:{Ingredients:'Honey',Organic:{type:'boolean',value:'false'}},tax_rate:5,package_name:'Box',
 origin_country:'BD',hs_code:'040900',option_names:['Size','Pack'],option_values:[['Large'],['Single','Duo']]
}
const multiVariants=[
 {name:'Large / Single',option_values:['Large','Single'],price:120,sale_price:90,stock:1,
  inventory_policy:'continue',unit_pricing:{amount:500,base:100,unit:'g'},weight:0.5},
 {name:'Large / Duo',option_values:['Large','Duo'],price:150,stock:2}
]
await assert.rejects(()=>call(save,[richProduct,'[]',JSON.stringify([multiVariants[0],multiVariants[0]]),0,5]),/distinct variants/)
const [{id:richId}]=await call(save,[richProduct,'[]',JSON.stringify(multiVariants),0,5])
const [{id:richVariant}]=await call("select id from public.product_variants where product_id=$1 and name='Large / Single'",[richId])
const richLines=JSON.stringify([{product_id:richId,variant_id:richVariant,quantity:3}])
const variantDetail="select * from public.product_by_slug('variant-product')"
await as('anon')
assert.equal((await call(variantDetail)).length,0)
await assert.rejects(()=>call('select * from public.catalog_sellable'),/permission denied/)
await as('authenticated',users[2])
await call("update public.products set status='active',publish_at=now()+interval '1 day' where id=$1",[richId])
await as('anon')
assert.equal((await call(variantDetail)).length,0)
await as('authenticated',users[2])
await call("update public.products set publish_at=now()-interval '1 minute',online_store=false where id=$1",[richId])
await as('anon')
assert.equal((await call(variantDetail)).length,0)
await as('authenticated',users[2])
await call("update public.products set online_store=true where id=$1",[richId])
await as('anon')
const [listedProduct]=await call('select current_price,collection_ids,image,image_alt,variants from public.catalog_products where id=$1',[richId])
assert.equal(Number(listedProduct.current_price),90)
assert.deepEqual(listedProduct.collection_ids,[parent])
assert.equal(listedProduct.image,'/images/honey.jpg')
assert.equal(listedProduct.image_alt,'Jar')
assert.deepEqual(listedProduct.variants.find(row=>row.id===richVariant).options,['Large','Single'])
await as('authenticated',users[2])
const savedVariants=await call('select v.*,i.stock from public.product_variants v join public.inventory i on i.variant_id=v.id where v.product_id=$1',[richId])
await call(save,[{...richProduct,id:richId,slug:'renamed-variant-product',status:'unlisted',redirect_old_slug:true},'[]',JSON.stringify(savedVariants),0,5])
await as('anon')
assert.equal((await call('select * from public.catalog_products where id=$1',[richId])).length,0)
assert.equal((await call(variantDetail))[0].slug,'renamed-variant-product')
assert.deepEqual((await call(variantDetail))[0].specifications.Organic,{type:'boolean',value:'false'})
assert.equal((await call('select id from public.products_by_ids(array[$1]::uuid[])',[richId]))[0].id,richId)
const quoteWithoutCoupon="select public.checkout_quote($1,$2,'',null) as q"
const [{q:variantQuote}]=await call(quoteWithoutCoupon,[richLines,'dhaka'])
assert.deepEqual(variantQuote,{subtotal:270,discount:0,shipping:60,tax:13.5,total:343.5})
await assert.rejects(()=>call(quoteWithoutCoupon,[richLines,'digital']),/delivery method/)
const [{o:backorder}]=await call(orderSql,[richLines,address,'',crypto.randomUUID()])
await as('authenticated',users[2])
const inventoryState='select stock,reserved_stock from public.inventory where variant_id=$1'
assert.deepEqual((await call(inventoryState,[richVariant]))[0],{stock:-2,reserved_stock:3})
const [backorderLine]=await call('select o.id,o.tax,i.shipping_details from public.orders o join public.order_items i on i.order_id=o.id where o.number=$1',[backorder.number])
assert.equal(Number(backorderLine.tax),13.5)
assert.deepEqual(backorderLine.shipping_details,{requires_shipping:true,weight_kg:0.5,package:'Box',origin_country:'BD',hs_code:'040900'})
await call("select public.transition_order($1,'Cancelled')",[backorderLine.id])
assert.deepEqual((await call(inventoryState,[richVariant]))[0],{stock:1,reserved_stock:0})

const [{id:freeId}]=await call(save,[{name:'Digital Sample',slug:'digital-sample',price:0,requires_shipping:false,inventory_policy:'untracked'},'[]','[]',0,5])
await as('anon')
const freeLines=JSON.stringify([{product_id:freeId,quantity:6}])
const [{q:freeQuote}]=await call(quoteWithoutCoupon,[freeLines,'digital'])
assert.equal(freeQuote.total,0)
const digitalOrder="select public.place_order($1,$2,'digital','free','',$3) as o"
const [{o:freeOrder}]=await call(digitalOrder,[freeLines,address,crypto.randomUUID()])
assert.equal(freeOrder.method,'free')
await as('authenticated',users[2])
assert.deepEqual((await call('select stock,reserved_stock from public.inventory where product_id=$1',[freeId]))[0],{stock:0,reserved_stock:0})
console.log('Verified product publishing, variant combinations, URL redirects, VAT, backorders and free digital checkout.')

const [{id:smartParent}]=await call("insert into public.categories(name,slug) values('Pantry collections','pantry-collections') returning id")
const smartRules=JSON.stringify([{field:'title',operator:'contains',value:'Variant'},{field:'price',operator:'gte',value:'100'},{field:'stock',operator:'gt',value:'0'}])
const [{id:smartChild}]=await call("insert into public.categories(name,slug,parent_id,collection_mode,collection_rules) values('Current pantry offers','current-pantry-offers',$1,'all',$2) returning id",[smartParent,smartRules])
const [{id:anyCollection}]=await call("insert into public.categories(name,slug,collection_mode,collection_rules) values('Any pantry match','any-pantry-match','any',$1) returning id",[smartRules])
const [{id:manualCollection}]=await call("insert into public.categories(name,slug,manual_product_ids) values('Manually picked','manually-picked',array[$1]::uuid[]) returning id",[richId])
const [{id:withoutCompare}]=await call("insert into public.categories(name,slug,collection_mode,collection_rules) values('Missing compare price','missing-compare-price','all',$1) returning id",
 [JSON.stringify([{field:'compare_at',operator:'is_not_set'}])])
await assert.rejects(()=>call("update public.categories set collection_rules='[]' where id=$1",[smartChild]),/check constraint/)
await assert.rejects(()=>call("update public.categories set parent_id=$1 where id=$2",[smartChild,smartParent]),/loop/)
await call("update public.products set status='active' where id=$1",[richId])
await as('anon')
const membership='select effective_collection_ids as ids from public.catalog_products where id=$1'
const [{ids:originalMembership}]=await call(membership,[richId])
for(const id of [smartChild,anyCollection,manualCollection,withoutCompare])assert.ok(originalMembership.includes(id))
assert.equal((await call('select parent_id from public.categories where id=$1',[smartChild]))[0].parent_id,smartParent)
await as('authenticated',users[2])
await call('update public.inventory set stock=0 where product_id=$1',[richId])
await as('anon')
const [{ids:updatedMembership}]=await call(membership,[richId])
assert.ok(!updatedMembership.includes(smartChild))
assert.ok(updatedMembership.includes(anyCollection))

await as('authenticated',users[2])
const [{id:draftCatalogProduct}]=await call(save,[{name:'Wholesale Pantry Box',slug:'wholesale-pantry-box',sku:'W-B1',price:700,status:'draft'},'[]','[]',8,2])
const staffDraftLines=JSON.stringify([{product_id:draftCatalogProduct,variant_id:'',quantity:2}])
assert.equal((await call("select id from public.search_draft_order_catalog('W-B1')"))[0].id,draftCatalogProduct)
const saveDraft='select public.save_draft_order($1,$2,$3,$4,$5,$6,$7,$8) as d'
const [{d:staffDraft}]=await call(saveDraft,[null,staffDraftLines,address,'dhaka',users[1],'','Staff note',null])
const [{stock:initialDraftStock}]=await call('select stock from public.inventory where product_id=$1',[draftCatalogProduct])
assert.equal(initialDraftStock,8)
await assert.rejects(()=>call(saveDraft,[staffDraft.id,staffDraftLines,address,'dhaka',users[1],'','Stale edit',null]),/draft changed/i)
const [{q:staffQuote}]=await call("select public.quote_draft_order($1,'dhaka','',$2,null) as q",[staffDraftLines,users[1]])
assert.equal(staffQuote.total,1460)
await as('authenticated',users[1])
assert.equal((await call('select id from public.draft_orders where id=$1',[staffDraft.id])).length,0)
await assert.rejects(()=>call("select public.complete_draft_order($1,'manual',$2)",[staffDraft.id,staffDraft.updated_at]),/Staff access/)
await assert.rejects(()=>call(quoteWithoutCoupon,[staffDraftLines,'dhaka']),/unavailable|variant/)
await as('authenticated',users[2])
const completeDraft="select public.complete_draft_order($1,'manual',$2) as o"
await assert.rejects(()=>call("select public.complete_draft_order($1,'manual',$2,100)",[staffDraft.id,staffDraft.updated_at]),/total changed/)
const [{o:manualOrder}]=await call(completeDraft,[staffDraft.id,staffDraft.updated_at])
assert.equal((await call(completeDraft,[staffDraft.id,staffDraft.updated_at]))[0].o.id,manualOrder.id)
const [manualRecord]=await call('select o.user_id,o.source,o.payment_method,p.status from public.orders o join public.payments p on p.order_id=o.id where o.id=$1',[manualOrder.id])
assert.deepEqual(manualRecord,{user_id:users[1],source:'admin',payment_method:'manual',status:'paid'})
assert.deepEqual((await call('select stock,reserved_stock from public.inventory where product_id=$1',[draftCatalogProduct]))[0],{stock:6,reserved_stock:2})
await assert.rejects(()=>call(saveDraft,[staffDraft.id,staffDraftLines,address,'dhaka',users[1],'','Already complete',staffDraft.updated_at]),/draft changed|completed/i)
await as('authenticated',users[1])
assert.equal((await call('select id from public.orders where id=$1',[manualOrder.id]))[0].id,manualOrder.id)
console.log('Verified live smart collection membership, nested collections and staff-only draft order conversion.')

await db.exec("reset role; select set_config('request.jwt.claim.sub','',false),set_config('request.jwt.claim.role','',false);")
await db.exec(await readFile('supabase/seed.sql','utf8'))
const fixture=await call(`select
 (select count(*) from public.products where id::text like '11111111-%') as products,
 (select count(*) from public.categories where id::text like '11111111-%') as categories,
 (select count(*) from public.brands where id::text like '11111111-%') as brands,
 (select count(*) from public.banners) as banners,
 (select count(*) from public.roles where user_id::text like '11111111-%' and role='CUSTOMER') as customers,
 (select count(*) from public.orders where request_id::text like '11111111-%') as orders,
 (select count(*) from public.reviews where user_id::text like '11111111-%') as reviews,
 (select count(*) from public.coupons) as coupons`)
assert.ok(fixture[0].products>=30)
assert.deepEqual(fixture[0],{products:35,categories:12,brands:5,banners:5,customers:10,orders:20,reviews:20,coupons:5})
await db.exec(await readFile('supabase/seed.sql','utf8'))
assert.equal((await call("select count(*) from public.orders where request_id::text like '11111111-%'"))[0].count,20)
console.log('Verified demo seed counts and replay safety.')
await db.close()


import { mkdir,writeFile } from 'node:fs/promises'
import { banners,brands,categories,coupons,products,zones } from '../src/catalog.ts'

const sql = (v) => {
 if (v==null) return 'null'
 if (typeof v==='boolean'||typeof v==='number') return String(v)
 const text=String(typeof v==='string'?v:JSON.stringify(v)).replaceAll("'","''")
 return "'"+text+"'"
}
const array=(values,type='text')=>'array['+(values??[]).map(sql).join(',')+']::'+type+'[]'
const insert=(table,fields,rows,conflict='')=>'insert into public.'+table+' ('+fields.join(',')+') values\n'+rows.map(row=>'('+fields.map(key=>sql(row[key])).join(', ')+')').join(',\n')+conflict+';'
const catalog = [
 '-- DeshiHaat local demo data. Apply to disposable development projects.',
 insert('brands',['id','name','slug'],brands,' on conflict(id) do nothing'),
 insert('categories',['id','name','slug','image','description','sort_order'],categories,' on conflict(id) do nothing'),
 ...products.map(({tags,...p})=>'insert into public.products (id,name,slug,sku,category_id,brand_id,price,sale_price,unit,image,featured,best_seller,new_arrival,flash_sale,description,short_description,specifications,created_at,tags) values ('+
 [p.id,p.name,p.slug,p.sku,p.category_id,p.brand_id,p.price,p.sale_price,p.unit,p.image,p.featured,p.best_seller,p.new_arrival,p.flash_sale,p.description,p.short_description,p.specifications,p.created_at].map(sql).join(', ')+', '+array(tags)+') on conflict(id) do nothing;'),
 insert('inventory',['product_id','stock'],products.map(p=>({product_id:p.id,stock:p.stock})),' on conflict(product_id,variant_id) do nothing'),
 insert('banners',['id','title','subtitle','cta','url','desktop_image','mobile_image','sort_order','active'],banners,' on conflict(id) do nothing'),
 ...coupons.map(c=>'insert into public.coupons(code,kind,amount,minimum,max_discount,product_ids,category_ids,usage_limit,per_user_limit,expires_at) values ('+
 [c.code,c.kind,c.amount,c.minimum,c.max_discount].map(sql).join(', ')+', '+array(c.product_ids,'uuid')+', '+array(c.category_ids,'uuid')+',100,2,now()+interval \'365 days\') on conflict(code) do nothing;'),
 ...products.flatMap(p=>(p.variants??[]).map(v=>[
  insert('product_variants',['id','product_id','name','sku','price'],[{...v,product_id:p.id}],' on conflict(id) do nothing'),
  insert('inventory',['product_id','variant_id','stock'],[{product_id:p.id,variant_id:v.id,stock:v.stock}],' on conflict(product_id,variant_id) do nothing')
 ]).flat()),
 ...zones.map(z=>'update public.delivery_zones set fee='+sql(z.fee)+',estimate='+sql(z.estimate)+',free_threshold='+sql(z.free_threshold)+' where id='+sql(z.id)+';'),
 "update public.site_settings set value=value||jsonb_build_object('flash_ends_at',(now()+interval '1 day')::text) where id='storefront';",
]
const demo = [
 "create schema if not exists extensions;\ncreate extension if not exists pgcrypto with schema extensions;",
 `do $$
declare
 names text[]:=array['Nusrat Jahan','Arif Hasan','Samia Rahman','Fahim Ahmed','Tania Islam','Shakil Hossain','Nabila Karim','Mahmud Kabir','Afrin Noor','Imran Sayeed'];
 notes text[]:=array['Arrived neatly packed and tasted great.','The texture was lovely and it was fresh.','Good size for keeping in the pantry.','Exactly what I needed for my kitchen.','The pack was sealed well on arrival.','Would happily add this to my next order.','A good pantry staple for the price.','Our family enjoyed this with breakfast.','I appreciated the careful packaging.','The quality was consistent across the pack.'];
 catalog uuid[]:=${array(products.filter(p=>p.stock>3&&!p.variants?.length).map(p=>p.id),'uuid')};
 chronology text[]:=array['Confirmed','Processing','Packed','Shipped','Out for Delivery','Delivered'];
 uid uuid; i int; j int; k int; ordered_at timestamptz; email_address text; display_name text; phone_number text;
 addresses jsonb; cart jsonb; receipt jsonb; oid uuid; order_key uuid; product uuid; other uuid;
begin
 for i in 1..12 loop
  uid:=('11111111-1111-4111-8111-'||lpad((700+i)::text,12,'0'))::uuid;
  email_address:=case when i=11 then 'admin@deshihaat.test' when i=12 then 'manager@deshihaat.test' else 'customer'||i||'@deshihaat.test' end;
  display_name:=case when i=11 then 'DeshiHaat Admin' when i=12 then 'DeshiHaat Manager' else names[i] end;
  phone_number:='01755550'||lpad(i::text,3,'0');
  insert into auth.users(instance_id,id,aud,role,email,encrypted_password,email_confirmed_at,raw_app_meta_data,raw_user_meta_data,created_at,updated_at,confirmation_token,recovery_token,email_change_token_new,email_change)
   values('00000000-0000-0000-0000-000000000000',uid,'authenticated','authenticated',email_address,
   extensions.crypt(encode(extensions.gen_random_bytes(32),'hex'),extensions.gen_salt('bf')),now(), '{"provider":"email","providers":["email"]}',jsonb_build_object('name',display_name),now(),now(),'','','','')
   on conflict(id) do nothing;
  insert into auth.identities(provider_id,user_id,identity_data,provider,last_sign_in_at,created_at,updated_at)
   values(uid::text,uid,jsonb_build_object('sub',uid::text,'email',email_address,'email_verified',true),'email',now(),now(),now())
   on conflict(provider_id,provider) do nothing;
  update public.profiles set phone=phone_number,created_at=now()-make_interval(days=>30-i) where id=uid;
  if i>10 then
   update public.roles set role=(case when i=11 then 'ADMIN' else 'MANAGER' end)::public.app_role where user_id=uid;
   continue;
  end if;
  addresses:=jsonb_build_object('name',display_name,'phone',phone_number,'email',email_address,'division',case when i%2=0 then 'Dhaka' else 'Chattogram' end,
   'district',case when i%2=0 then 'Dhaka' else 'Chattogram' end,'upazila',case when i%2=0 then 'Dhanmondi' else 'Pahartali' end,
   'area',case when i%2=0 then 'Dhanmondi' else 'Khulshi' end,'full_address','House '||i||', Road 7','postal_code',case when i%2=0 then '1209' else '4202' end);
  if not exists(select 1 from public.addresses where user_id=uid) then insert into public.addresses(user_id,details) values(uid,addresses); end if;
  for j in 1..2 loop
   order_key:=('11111111-1111-4111-8111-'||lpad((800+i*2+j)::text,12,'0'))::uuid;
   if exists(select 1 from public.orders where request_id=order_key) then continue; end if;
   product:=catalog[((i+j-2)%cardinality(catalog))+1];other:=catalog[((i+j+9)%cardinality(catalog))+1];
   cart:=jsonb_build_array(jsonb_build_object('product_id',product,'quantity',1),jsonb_build_object('product_id',other,'quantity',1+i%2));
   perform set_config('request.jwt.claim.sub',uid::text,true);
   perform set_config('request.jwt.claim.role','authenticated',true);
   receipt:=public.place_order(cart,addresses,case when i%2=0 then 'dhaka' else 'outside' end,'cod','',order_key);
   select id into oid from public.orders where request_id=order_key;
   ordered_at:=now()-make_interval(days=>case when j=1 then 14+i else i-1 end);
   update public.orders set created_at=ordered_at where id=oid;
   perform set_config('request.jwt.claim.sub','',true);
   perform set_config('request.jwt.claim.role','service_role',true);
   if j=2 and i=4 then
    perform public.transition_order(oid,'Cancelled');
   else
    for k in 1..(case when j=1 then 6 else (i-1)%6 end) loop
     perform public.transition_order(oid,chronology[k]::public.order_state);
    end loop;
   end if;
   update public.order_status_history set created_at=ordered_at+case status when 'Pending' then interval '0' when 'Confirmed' then interval '15 minutes' when 'Processing' then interval '1 hour' when 'Packed' then interval '2 hours' when 'Shipped' then interval '3 hours' when 'Out for Delivery' then interval '4 hours' when 'Delivered' then interval '5 hours' else interval '12 minutes' end
    where order_id=oid;
   if j=1 then
    perform set_config('request.jwt.claim.sub',uid::text,true);
    perform set_config('request.jwt.claim.role','authenticated',true);
    perform public.submit_review(product,(4+i%2)::smallint,notes[i]);
    perform public.submit_review(other,(4+(i+1)%2)::smallint,notes[(i+3)%10+1]);
    update public.reviews set status=(case when i=10 then 'Pending' else 'Approved' end)::public.review_state,created_at=ordered_at+interval '2 days' where user_id=uid;
   end if;
  end loop;
 end loop;
end $$;`
]
const catalogOnly=process.argv.includes('--catalog-only')
if(catalogOnly)await mkdir('supabase/.temp',{recursive:true})
await writeFile(catalogOnly?'supabase/.temp/catalog.sql':'supabase/seed.sql',(catalogOnly?catalog:[...catalog,...demo]).join('\n\n')+'\n')


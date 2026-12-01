alter table public.products
 add column status text not null default 'active' check(status in ('active','draft','archived','unlisted')),
 add column online_store boolean not null default true,
 add column publish_at timestamptz,
 add column product_type text not null default '',
 add column vendor text not null default '',
 add column collection_ids uuid[] not null default '{}',
 add column barcode text not null default '',
 add column inventory_policy text not null default 'deny' check(inventory_policy in ('deny','continue','untracked')),
 add column requires_shipping boolean not null default true,
 add column package_name text not null default '',
 add column origin_country text not null default '' check(origin_country ~ '^([A-Z]{2})?$'),
 add column hs_code text not null default '' check(hs_code ~ '^([0-9]{6,10})?$'),
 add column tax_rate numeric(5,2) not null default 0 check(tax_rate between 0 and 100),
 add column unit_pricing jsonb not null default '{}',
 add column option_names text[] not null default '{}',
 add column option_values jsonb not null default '[]' check(jsonb_typeof(option_values)='array'),
 add column media jsonb not null default '[]' check(jsonb_typeof(media)='array'),
 add column image_alt text not null default '',
 add column description_format text not null default 'plain' check(description_format in ('plain','formatted')),
 add column template text not null default 'standard' check(template in ('standard','compact'));

update public.products set status='archived' where not active;

create function public.sync_product_status() returns trigger language plpgsql
set search_path=pg_catalog,pg_temp as $$
begin
 if tg_op='INSERT' and new.status='active' and not new.active then new.status:='archived';
 elsif tg_op='UPDATE' and new.status=old.status and new.active is distinct from old.active then
  new.status:=case when new.active then 'active' else 'archived' end;
 end if;
 new.active:=new.status in ('active','unlisted');
 return new;
end $$;
create trigger sync_product_status before insert or update of status,active on public.products
for each row execute function public.sync_product_status();

alter table public.product_variants
 add column option_values text[] not null default '{}',
 add column barcode text not null default '',
 add column sale_price numeric(12,2) check(sale_price>=0 and sale_price<price),
 add column cost_price numeric(12,2) check(cost_price>=0),
 add column weight numeric(10,2) check(weight>=0),
 add column image text not null default '',
 add column unit_pricing jsonb not null default '{}',
 add column inventory_policy text check(inventory_policy in ('deny','continue','untracked'));

alter table public.products drop constraint products_price_check;
alter table public.products drop constraint products_check;
alter table public.products add check(price>=0), add check(sale_price>=0 and sale_price<price);
alter table public.product_variants drop constraint product_variants_price_check;
alter table public.product_variants add check(price>=0);

alter table public.orders drop constraint orders_check;
alter table public.orders drop constraint orders_payment_method_check;
alter table public.orders add check(payment_method in ('cod','bkash','nagad','sslcommerz','free'));
alter table public.orders add column tax numeric(12,2) not null default 0 check(tax>=0);
alter table public.orders add check(total=subtotal-discount+shipping+tax and total>=0);
alter table public.order_items
 add column reserved_quantity int check(reserved_quantity between 0 and quantity),
 add column shipping_details jsonb not null default '{}';
insert into public.delivery_zones(id,label,fee,estimate,active)
values('digital','No shipping required',0,'',false);
alter table public.inventory drop constraint inventory_stock_check;

-- Existing callers keep using effective availability. Physical stock remains in inventory.
create function public.sellable_quantity(policy text, quantity int) returns int
language sql immutable set search_path=pg_catalog,pg_temp as $$
 select case when policy in ('untracked','continue') then greatest(99,quantity) else greatest(0,quantity) end
$$;

update storage.buckets set file_size_limit=52428800,allowed_mime_types=
 array['image/jpeg','image/png','image/webp','image/avif','video/mp4','video/webm','model/gltf-binary']
where id='catalog';

alter table public.products drop constraint products_sku_key;
alter table public.product_variants drop constraint product_variants_sku_key;
create unique index product_sku_unique on public.products(sku) where sku<>'';
create unique index variant_sku_unique on public.product_variants(sku) where sku<>'';
create index product_collections on public.products using gin(collection_ids);

create table public.product_url_redirects (
 slug text primary key,
 product_id uuid not null references public.products on delete cascade
);
alter table public.product_url_redirects enable row level security;
revoke all on public.product_url_redirects from public,anon,authenticated;

create function public.remove_deleted_collection() returns trigger
language plpgsql security definer set search_path=pg_catalog,public,pg_temp as $$
begin
 update public.products set collection_ids=array_remove(collection_ids,old.id) where collection_ids @> array[old.id];
 return old;
end $$;
create trigger remove_deleted_collection after delete on public.categories
for each row execute function public.remove_deleted_collection();
revoke execute on function public.remove_deleted_collection() from public,anon,authenticated;

create view public.catalog_sellable with (security_barrier=true) as
select p.id,p.name,p.slug,p.sku,p.category_id,p.brand_id,p.description,p.short_description,p.price,p.sale_price,p.unit,
 coalesce(nullif(p.image,''),cover.item->>'url','') as image,p.specifications,
 p.tags,p.featured,p.best_seller,p.new_arrival,p.flash_sale,p.seo_title,p.seo_description,p.created_at,
 case when v.available is null then public.sellable_quantity(p.inventory_policy,i.stock) else v.available end::int as stock,
 coalesce(r.rating,0) as rating, coalesce(r.review_count,0)::int as review_count, coalesce(o.sold,0)::int as sold,
 coalesce(v.variants,'[]'::jsonb) as variants, coalesce(g.images,'[]'::jsonb) as images,
 coalesce(v.lowest_price,p.sale_price,p.price)::numeric(12,2) as current_price,
 coalesce(v.max_discount,round((p.price-p.sale_price)/nullif(p.price,0)*100)::int,0) as discount,
 concat_ws(' ',p.name,p.sku,p.barcode,p.vendor,p.product_type,b.name,c.name,array_to_string(p.tags,' '),v.skus) as search_text,
 p.status,p.collection_ids,p.vendor,p.product_type,p.option_names,p.description_format,
 coalesce(nullif(p.image_alt,''),case when p.image='' then cover.item->>'alt' end,'') as image_alt,p.media,p.template,
 p.inventory_policy,coalesce(i.stock,0) as physical_stock,p.requires_shipping,p.unit_pricing
from public.products p
left join public.categories c on c.id=p.category_id
left join public.brands b on b.id=p.brand_id
left join public.inventory i on i.product_id=p.id and i.variant_id is null
left join lateral (select item from jsonb_array_elements(p.media) with ordinality x(item,position) where item->>'type'='image' order by position limit 1) cover on true
left join lateral (
 select case when count(*)>0 then least(sum(public.sellable_quantity(coalesce(pv.inventory_policy,p.inventory_policy),iv.stock)),2147483647) end as available,
  string_agg(concat_ws(' ',pv.sku,pv.barcode,pv.name),' ') as skus,
  min(coalesce(pv.sale_price,pv.price)) as lowest_price,
  max(coalesce(round((pv.price-pv.sale_price)/nullif(pv.price,0)*100)::int,0)) as max_discount,
  jsonb_agg(jsonb_build_object('id',pv.id,'name',pv.name,'sku',pv.sku,'price',coalesce(pv.sale_price,pv.price),'compare_at',case when pv.sale_price is not null then pv.price end,
   'stock',public.sellable_quantity(coalesce(pv.inventory_policy,p.inventory_policy),iv.stock),'physical_stock',coalesce(iv.stock,0),
   'inventory_policy',coalesce(pv.inventory_policy,p.inventory_policy),'options',pv.option_values,'image',pv.image,
   'unit_pricing',case when pv.unit_pricing='{}' then p.unit_pricing else pv.unit_pricing end) order by pv.created_at,pv.id) as variants
 from public.product_variants pv left join public.inventory iv on iv.variant_id=pv.id where pv.product_id=p.id and pv.active
) v on true
left join lateral (select jsonb_agg(pi.url order by pi.sort_order,pi.id) as images from public.product_images pi where pi.product_id=p.id) g on true
left join lateral (select round(avg(rr.rating),1) as rating,count(*) as review_count from public.reviews rr where rr.product_id=p.id and rr.status='Approved') r on true
left join lateral (select sum(oi.quantity) as sold from public.order_items oi join public.orders oo on oo.id=oi.order_id where oi.product_id=p.id and oo.status='Delivered') o on true
where p.active and p.online_store and (p.publish_at is null or p.publish_at<=now()) and (c.id is null or c.active) and (b.id is null or b.active);

revoke all on public.catalog_sellable from public,anon,authenticated;
create or replace view public.catalog_products with (security_barrier=true) as
select * from public.catalog_sellable where status='active';

create function public.product_by_slug(product_slug text)
returns setof public.catalog_sellable language sql stable security definer set search_path=pg_catalog,public,pg_temp as $$
 select * from public.catalog_sellable where slug=product_slug
 union all
 select p.* from public.product_url_redirects r join public.catalog_sellable p on p.id=r.product_id
 where r.slug=product_slug and not exists(select 1 from public.products current where current.slug=product_slug)
$$;
create function public.products_by_ids(product_ids uuid[])
returns setof public.catalog_sellable language sql stable security definer set search_path=pg_catalog,public,pg_temp as $$
 select * from public.catalog_sellable where id=any(product_ids) limit 1000
$$;
revoke execute on function public.product_by_slug(text),public.products_by_ids(uuid[]) from public;
grant execute on function public.product_by_slug(text),public.products_by_ids(uuid[]) to anon,authenticated;

create function public.valid_unit_pricing(measure jsonb) returns boolean language sql immutable
set search_path=pg_catalog,pg_temp as $$
 select coalesce(measure='{}' or (jsonb_typeof(measure)='object'
  and case when jsonb_typeof(measure->'amount')='number' then (measure->>'amount')::numeric>0 else false end
  and case when jsonb_typeof(measure->'base')='number' then (measure->>'base')::numeric>0 else false end
  and case
   when measure->>'unit' in ('g','kg') then coalesce(measure->>'base_unit',measure->>'unit') in ('g','kg')
   when measure->>'unit' in ('ml','L') then coalesce(measure->>'base_unit',measure->>'unit') in ('ml','L')
   when measure->>'unit' in ('cm','m') then coalesce(measure->>'base_unit',measure->>'unit') in ('cm','m')
   when measure->>'unit' in ('m²','piece') then coalesce(measure->>'base_unit',measure->>'unit')=measure->>'unit'
   else false end),false)
$$;
alter table public.products add check(public.valid_unit_pricing(unit_pricing));
alter table public.product_variants add check(public.valid_unit_pricing(unit_pricing));

create function public.valid_product_media(url text) returns boolean language sql immutable
set search_path=pg_catalog,pg_temp as $$
 select coalesce(url ~ '^https?://[^[:space:]]+$' or url ~ '^/[^/[:space:]][^[:space:]]*$',false)
   and strpos(url,chr(92))=0
$$;

create or replace function public.save_product(details jsonb,gallery jsonb,variants jsonb,stock_count int,threshold int)
returns uuid language plpgsql security definer set search_path=pg_catalog,public,pg_temp as $$
declare p public.products%rowtype; v record; dest uuid; img record; existing uuid; expected_stock int; expected_threshold int; old_slug text;
begin
 if not public.is_staff() then raise exception 'Staff access required'; end if;
 if jsonb_typeof(details) is distinct from 'object' or jsonb_typeof(gallery) is distinct from 'array' or jsonb_typeof(variants) is distinct from 'array'
 or jsonb_array_length(gallery)>12 or jsonb_array_length(variants)>250 or octet_length(details::text)>50000
 then raise exception 'Invalid product data'; end if;
 p:=jsonb_populate_record(null::public.products,details);
 if p.specifications is not null and jsonb_typeof(p.specifications)<>'object' then
  raise exception 'Metafields must be named values';
 end if;
 if exists(select 1 from jsonb_each(p.specifications) as field(name,entry)
  where not coalesce(case jsonb_typeof(entry) when 'string' then true when 'object' then
   jsonb_typeof(entry->'value')='string' and case entry->>'type'
    when 'multiline' then true
    when 'number' then entry->>'value' ~ '^[+-]?([0-9]+(\.[0-9]*)?|\.[0-9]+)([Ee][+-]?[0-9]+)?$'
    when 'date' then entry->>'value' ~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$' and (entry->>'value')::date is not null
    when 'boolean' then entry->>'value' in ('true','false')
    when 'url' then public.valid_product_media(entry->>'value')
    else false end
   else false end,false))
 then raise exception 'Check the metafield value types'; end if;
 expected_stock:=(details->>'expected_stock')::int;
 expected_threshold:=(details->>'expected_threshold')::int;
 if coalesce(char_length(btrim(p.name)),0) not between 1 and 180 or char_length(coalesce(p.sku,''))>80
 or p.price is null or stock_count is null or threshold is null or threshold<0 then raise exception 'Check product name, SKU, price, and stock'; end if;
 if p.id is not null then
  select id,slug into strict existing,old_slug from public.products where id=p.id for update;
  update public.products set name=p.name,slug=p.slug,sku=coalesce(p.sku,''),category_id=p.category_id,brand_id=p.brand_id,
   description=coalesce(p.description,''),short_description=coalesce(p.short_description,''),price=p.price,sale_price=p.sale_price,cost_price=coalesce(p.cost_price,0),
   weight=p.weight,unit=coalesce(p.unit,''),image=coalesce(p.image,''),specifications=coalesce(p.specifications,'{}'),tags=coalesce(p.tags,'{}'),
   featured=coalesce(p.featured,false),best_seller=coalesce(p.best_seller,false),new_arrival=coalesce(p.new_arrival,false),flash_sale=coalesce(p.flash_sale,false),
   status=coalesce(p.status,case when p.active is false then 'archived' when p.active then 'active' else products.status end),seo_title=p.seo_title,seo_description=p.seo_description,
   online_store=case when details ? 'online_store' then coalesce(p.online_store,true) else products.online_store end,
   publish_at=case when details ? 'publish_at' then p.publish_at else products.publish_at end,
   product_type=case when details ? 'product_type' then coalesce(p.product_type,'') else products.product_type end,
   vendor=case when details ? 'vendor' then coalesce(p.vendor,'') else products.vendor end,
   collection_ids=case when details ? 'collection_ids' then coalesce(p.collection_ids,'{}') else products.collection_ids end,
   barcode=case when details ? 'barcode' then coalesce(p.barcode,'') else products.barcode end,
   inventory_policy=case when details ? 'inventory_policy' then coalesce(p.inventory_policy,'deny') else products.inventory_policy end,
   requires_shipping=case when details ? 'requires_shipping' then coalesce(p.requires_shipping,true) else products.requires_shipping end,
   package_name=case when details ? 'package_name' then coalesce(p.package_name,'') else products.package_name end,
   origin_country=case when details ? 'origin_country' then coalesce(p.origin_country,'') else products.origin_country end,
   hs_code=case when details ? 'hs_code' then coalesce(p.hs_code,'') else products.hs_code end,
   tax_rate=case when details ? 'tax_rate' then coalesce(p.tax_rate,0) else products.tax_rate end,
   unit_pricing=case when details ? 'unit_pricing' then coalesce(p.unit_pricing,'{}') else products.unit_pricing end,
   option_names=case when details ? 'option_names' then coalesce(p.option_names,'{}') else products.option_names end,
   option_values=case when details ? 'option_values' then coalesce(p.option_values,'[]') else products.option_values end,
   media=case when details ? 'media' then coalesce(p.media,'[]') else products.media end,
   image_alt=case when details ? 'image_alt' then coalesce(p.image_alt,'') else products.image_alt end,
   description_format=case when details ? 'description_format' then coalesce(p.description_format,'plain') else products.description_format end,
   template=case when details ? 'template' then coalesce(p.template,'standard') else products.template end where id=existing;
 else
  insert into public.products(name,slug,sku,category_id,brand_id,description,short_description,price,sale_price,cost_price,weight,unit,image,specifications,tags,featured,best_seller,new_arrival,flash_sale,seo_title,seo_description,
   status,online_store,publish_at,product_type,vendor,collection_ids,barcode,inventory_policy,requires_shipping,package_name,origin_country,hs_code,tax_rate,unit_pricing,option_names,option_values,media,image_alt,description_format,template)
  values(p.name,p.slug,coalesce(p.sku,''),p.category_id,p.brand_id,coalesce(p.description,''),coalesce(p.short_description,''),p.price,p.sale_price,coalesce(p.cost_price,0),
   p.weight,coalesce(p.unit,''),coalesce(p.image,''),coalesce(p.specifications,'{}'),coalesce(p.tags,'{}'),coalesce(p.featured,false),coalesce(p.best_seller,false),
   coalesce(p.new_arrival,false),coalesce(p.flash_sale,false),p.seo_title,p.seo_description,
   coalesce(p.status,case when p.active is false then 'archived' else 'active' end),coalesce(p.online_store,true),p.publish_at,coalesce(p.product_type,''),coalesce(p.vendor,''),coalesce(p.collection_ids,'{}'),coalesce(p.barcode,''),coalesce(p.inventory_policy,'deny'),coalesce(p.requires_shipping,true),coalesce(p.package_name,''),coalesce(p.origin_country,''),coalesce(p.hs_code,''),coalesce(p.tax_rate,0),coalesce(p.unit_pricing,'{}'),coalesce(p.option_names,'{}'),coalesce(p.option_values,'[]'),coalesce(p.media,'[]'),coalesce(p.image_alt,''),coalesce(p.description_format,'plain'),coalesce(p.template,'standard')) returning id into existing;
 end if;
 if old_slug is distinct from p.slug then
  delete from public.product_url_redirects where slug=p.slug;
  if old_slug is not null and coalesce((details->>'redirect_old_slug')::boolean,false) then
   insert into public.product_url_redirects(slug,product_id) values(old_slug,existing)
   on conflict(slug) do update set product_id=excluded.product_id;
  end if;
 end if;
 if (coalesce(p.image,'')<>'' and not public.valid_product_media(p.image))
  or exists(select 1 from jsonb_array_elements_text(gallery) u where not public.valid_product_media(u))
  or jsonb_array_length(coalesce(p.media,'[]'))>15
  or exists(select 1 from jsonb_array_elements(coalesce(p.media,'[]')) m where
    coalesce(m->>'type','') not in ('image','video','model') or not public.valid_product_media(m->>'url'))
 then raise exception 'Check product media URLs'; end if;
 if coalesce(cardinality(p.option_names),0)>3 or exists(select 1 from unnest(p.option_names) n where length(btrim(n)) not between 1 and 40)
  or (select count(distinct lower(btrim(n))) from unnest(p.option_names) n)<>coalesce(cardinality(p.option_names),0)
 then raise exception 'Enter up to three distinct option names'; end if;
 if exists(select 1 from unnest(p.collection_ids) id where not exists(select 1 from public.categories c where c.id=id))
 then raise exception 'A selected collection is unavailable'; end if;
 if coalesce(cardinality(p.option_names),0)>0 then
  if p.option_values is not null and (jsonb_array_length(p.option_values)<>cardinality(p.option_names)
   or exists(select 1 from jsonb_array_elements(p.option_values) g where jsonb_typeof(g)<>'array' or g='[]'))
  then raise exception 'Enter values for every variant option'; end if;
  if not exists(select 1 from jsonb_array_elements(variants) item where coalesce((item->>'active')::boolean,true))
   or exists(select 1 from jsonb_array_elements(variants) item where coalesce((item->>'active')::boolean,true) and
    (jsonb_typeof(item->'option_values') is distinct from 'array' or jsonb_array_length(item->'option_values')<>cardinality(p.option_names)
     or exists(select 1 from jsonb_array_elements_text(item->'option_values') n where n is null or length(btrim(n)) not between 1 and 40)))
   or (p.option_values is not null and exists(select 1 from jsonb_array_elements(variants) item,
    jsonb_array_elements(item->'option_values') with ordinality as chosen(value,position)
    where coalesce((item->>'active')::boolean,true)
     and not (p.option_values->(chosen.position::int-1) @> jsonb_build_array(chosen.value))))
   or exists(select 1 from jsonb_array_elements(variants) item where coalesce((item->>'active')::boolean,true)
    group by item->'option_values' having count(*)>1)
  then raise exception 'Add distinct variants with a value for every option'; end if;
 end if;
 insert into public.inventory(product_id,stock,low_stock_threshold) values(existing,stock_count,threshold)
 on conflict(product_id,variant_id) do update set
  stock=case when expected_stock=excluded.stock then public.inventory.stock else excluded.stock end,
  low_stock_threshold=case when expected_threshold=excluded.low_stock_threshold then public.inventory.low_stock_threshold else excluded.low_stock_threshold end,
  updated_at=now()
 where (expected_stock is null or expected_stock in (public.inventory.stock,excluded.stock))
 and (expected_threshold is null or expected_threshold in (public.inventory.low_stock_threshold,excluded.low_stock_threshold));
 if not found then raise exception 'Base stock changed. Reopen this product to use the current stock.'; end if;
 delete from public.product_images where product_id=existing;
 for img in select value as url,ordinality as position from jsonb_array_elements_text(gallery) with ordinality loop
  insert into public.product_images(product_id,url,sort_order) values(existing,img.url,img.position) on conflict do nothing;
 end loop;
 update public.product_variants pv set active=false where pv.product_id=existing and not exists(select 1 from jsonb_array_elements(variants) x where x->>'id'=pv.id::text);
 for v in select * from jsonb_to_recordset(variants) as x(id uuid,name text,sku text,price numeric,stock int,active boolean,expected_stock int,option_values text[],barcode text,sale_price numeric,cost_price numeric,weight numeric,image text,inventory_policy text,unit_pricing jsonb,low_stock_threshold int,expected_threshold int) order by id nulls last loop
  if coalesce(char_length(btrim(v.name)),0) not between 1 and 128 or char_length(coalesce(v.sku,''))>80 or v.price is null or v.stock is null then raise exception 'Check variant name, SKU, price, and stock'; end if;
  if coalesce(v.image,'')<>'' and not public.valid_product_media(v.image) then raise exception 'Invalid variant image URL'; end if;
  if v.id is not null then
   update public.product_variants set name=v.name,sku=coalesce(v.sku,''),price=v.price,active=coalesce(v.active,true),
    option_values=coalesce(v.option_values,'{}'),barcode=coalesce(v.barcode,''),sale_price=v.sale_price,cost_price=v.cost_price,
    weight=v.weight,image=coalesce(v.image,''),inventory_policy=v.inventory_policy,unit_pricing=coalesce(v.unit_pricing,'{}') where id=v.id and product_id=existing returning id into strict dest;
  else
   insert into public.product_variants(product_id,name,sku,price,active,option_values,barcode,sale_price,cost_price,weight,image,inventory_policy,unit_pricing)
    values(existing,v.name,coalesce(v.sku,''),v.price,coalesce(v.active,true),coalesce(v.option_values,'{}'),coalesce(v.barcode,''),
     v.sale_price,v.cost_price,v.weight,coalesce(v.image,''),v.inventory_policy,coalesce(v.unit_pricing,'{}')) returning id into dest;
  end if;
  insert into public.inventory(product_id,variant_id,stock,low_stock_threshold) values(existing,dest,v.stock,coalesce(v.low_stock_threshold,threshold))
  on conflict(product_id,variant_id) do update set
   stock=case when v.expected_stock=excluded.stock then public.inventory.stock else excluded.stock end,
   low_stock_threshold=case when v.low_stock_threshold is null or v.expected_threshold=excluded.low_stock_threshold
    then public.inventory.low_stock_threshold else excluded.low_stock_threshold end,updated_at=now()
  where (v.expected_stock is null or v.expected_stock in (public.inventory.stock,excluded.stock))
   and (v.expected_threshold is null or v.low_stock_threshold is null or v.expected_threshold in (public.inventory.low_stock_threshold,excluded.low_stock_threshold));
  if not found then raise exception 'Stock changed for variant %. Reopen this product.',v.name; end if;
 end loop;
 return existing;
end $$;

create or replace function public.calculate_checkout(lines jsonb, zone_id text, coupon_code text, customer text)
returns jsonb language plpgsql stable security definer set search_path=pg_catalog,public,pg_temp as $$
declare
 line record; z public.delivery_zones%rowtype; c public.coupons%rowtype;
 row_total numeric := 0; subtotal numeric := 0; eligible numeric := 0; shipping numeric := 0; discount numeric := 0;
 tax numeric:=0; eligible_tax numeric:=0; shippable_subtotal numeric:=0; needs_shipping boolean:=false; qualifies boolean;
 calculated jsonb := '[]';
begin
 if jsonb_typeof(lines) is distinct from 'array' then raise exception 'Invalid cart'; end if;
 if jsonb_array_length(lines) not between 1 and 50 then raise exception 'Cart must contain 1 to 50 lines'; end if;
 if exists(select 1 from jsonb_array_elements(lines) x where jsonb_typeof(x)<>'object'
  or jsonb_typeof(x->'quantity') is distinct from 'number' or coalesce(x->>'quantity','') !~ '^[1-9][0-9]?$'
  or coalesce(x->>'product_id','') !~* '^[a-f0-9]{8}(-[a-f0-9]{4}){3}-[a-f0-9]{12}$'
  or coalesce(x->>'variant_id','') !~* '^([a-f0-9]{8}(-[a-f0-9]{4}){3}-[a-f0-9]{12})?$')
 then raise exception 'Invalid cart item'; end if;
 select * into z from public.delivery_zones where id=zone_id and (active or id='digital');
 if not found then raise exception 'Delivery method unavailable'; end if;
 if nullif(btrim(coupon_code),'') is not null then
  select * into c from public.coupons where code=upper(btrim(coupon_code)) and active and (expires_at is null or expires_at>now());
  if not found then raise exception 'Coupon is invalid or expired'; end if;
  if c.usage_limit is not null and (select count(*) from public.coupon_usages where coupon_id=c.id)>=c.usage_limit then raise exception 'Coupon usage limit reached'; end if;
  if (customer is not null or auth.uid() is not null) and c.per_user_limit is not null and
   (select count(*) from public.coupon_usages where coupon_id=c.id and (customer_key=customer or user_id=auth.uid()))>=c.per_user_limit
  then raise exception 'You have already used this coupon'; end if;
 end if;
 for line in
  with requested as (
   select (x->>'product_id')::uuid pid,nullif(x->>'variant_id','')::uuid vid,sum((x->>'quantity')::int)::int quantity
   from jsonb_array_elements(lines) x group by 1,2
  )
  select p.id as pid,v.id as vid, coalesce(v.sku,p.sku) sku,
   case when v.id is null then p.name else p.name||' · '||v.name end name,
   coalesce(v.sale_price,v.price,p.current_price) price, p.category_id, i.id inv, i.stock, r.quantity,
   coalesce(v.inventory_policy,product.inventory_policy) policy,product.requires_shipping,product.tax_rate,
   jsonb_build_object('requires_shipping',product.requires_shipping,'weight_kg',coalesce(v.weight,product.weight),
    'package',product.package_name,'origin_country',product.origin_country,'hs_code',product.hs_code) shipping_details
  from requested r left join public.catalog_sellable p on p.id=r.pid
  left join public.products product on product.id=p.id
  left join public.product_variants v on v.product_id=r.pid and v.id=r.vid and v.active
  left join public.inventory i on i.product_id=r.pid and i.variant_id is not distinct from r.vid
  where not (r.vid is null and coalesce(jsonb_array_length(p.variants),0)>0)
    and (r.vid is null or v.id is not null)
  order by i.id
 loop
  if line.pid is null or line.inv is null then raise exception 'A product is unavailable'; end if;
  if line.quantity>99 or line.quantity>public.sellable_quantity(line.policy,line.stock) then raise exception 'Insufficient stock for %',line.name; end if;
  row_total:=line.price*line.quantity; subtotal:=subtotal+row_total;
  if line.requires_shipping then needs_shipping:=true; shippable_subtotal:=shippable_subtotal+row_total; end if;
  tax:=tax+row_total*line.tax_rate/100;
  qualifies:=(cardinality(c.product_ids)=0 and cardinality(c.category_ids)=0)
   or line.pid=any(c.product_ids) or exists(
    with recursive ancestors(id) as (
     select line.category_id::uuid union select cat.parent_id from public.categories cat join ancestors a on cat.id=a.id where cat.parent_id is not null
    ) select 1 from ancestors where id=any(c.category_ids)
   );
  if qualifies then eligible:=eligible+row_total; eligible_tax:=eligible_tax+row_total*line.tax_rate/100; end if;
  calculated:=calculated||jsonb_build_object('product_id',line.pid,'variant_id',line.vid,'inventory_id',line.inv,'name',line.name,'sku',line.sku,'price',line.price,'quantity',line.quantity,'policy',line.policy,'shipping_details',line.shipping_details);
 end loop;
 if jsonb_array_length(calculated)<>(select count(*) from (select distinct (x->>'product_id')::uuid,nullif(x->>'variant_id','')::uuid from jsonb_array_elements(lines) x) q)
 then raise exception 'Please select an available product variant'; end if;
 if needs_shipping and z.id='digital' then raise exception 'Select a delivery method for physical products'; end if;
 if needs_shipping and (z.free_threshold is null or shippable_subtotal<z.free_threshold) then shipping:=z.fee; end if;
 if c.id is not null then
  if subtotal<c.minimum then raise exception 'Coupon minimum order is % BDT',c.minimum; end if;
  if eligible=0 then raise exception 'Coupon does not apply to these products'; end if;
  if c.kind='delivery' then shipping:=greatest(0,shipping-coalesce(c.max_discount,shipping));
  else
   discount:=round(least(eligible,coalesce(c.max_discount,eligible),case when c.kind='percent' then eligible*c.amount/100 else c.amount end),2);
  end if;
 end if;
 tax:=round(tax-case when eligible>0 then eligible_tax*discount/eligible else 0 end,2);
 return jsonb_build_object('subtotal',subtotal,'shipping',shipping,'discount',discount,'total',subtotal-discount+shipping+tax,'items',calculated,'coupon_id',c.id)
  || case when tax>0 then jsonb_build_object('tax',tax) else '{}'::jsonb end;
end $$;

create or replace function public.place_order(lines jsonb, address jsonb, zone_id text, method text, coupon_code text, request_key uuid)
returns jsonb language plpgsql security definer set search_path=pg_catalog,public,pg_temp as $$
declare
 uid uuid:=auth.uid(); customer text; totals jsonb; item jsonb; o public.orders%rowtype;
 body jsonb:=jsonb_build_array(lines,address,zone_id,method,coalesce(upper(btrim(coupon_code)),''));
 configured jsonb; requested int; reserved int; available int; order_method text;
begin
 if uid is not null and not public.is_customer_active() then raise exception 'Account unavailable'; end if;
 if request_key is null then raise exception 'Missing checkout reference'; end if;
 perform pg_advisory_xact_lock(hashtextextended(request_key::text,1));
 select * into o from public.orders where request_id=request_key;
 if found then
  if o.user_id is distinct from uid or o.request_body<>body then raise exception 'Checkout reference already used'; end if;
  return jsonb_build_object('number',o.number,'tracking_code',o.tracking_code,'total',o.total,'method',o.payment_method);
 end if;
 if not public.validate_address(address) or octet_length(address::text)>2500 then raise exception 'Invalid delivery address'; end if;
 if zone_id<>'digital' and ((lower(btrim(address->>'district'))='dhaka' and zone_id not in ('dhaka','express')) or
    (lower(btrim(address->>'district'))<>'dhaka' and zone_id<>'outside')) then raise exception 'Delivery method does not match district'; end if;
 if jsonb_typeof(lines) is distinct from 'array' or jsonb_array_length(lines) not between 1 and 50 then raise exception 'Invalid cart'; end if;
 select value->'payments' into configured from public.site_settings where id='storefront';
 customer:=right(regexp_replace(address->>'phone','[^0-9]','','g'),11);
 if nullif(btrim(coupon_code),'') is not null then
  perform 1 from public.coupons where code=upper(btrim(coupon_code)) for update;
 end if;
 -- Lock products before evaluating their current publishing and inventory policies.
 perform p.id from public.products p where p.id in (select case when x->>'product_id' ~* '^[a-f0-9]{8}(-[a-f0-9]{4}){3}-[a-f0-9]{12}$' then (x->>'product_id')::uuid end from jsonb_array_elements(lines) x)
  order by p.id for share;
 totals:=public.calculate_checkout(lines,zone_id,coupon_code,customer);
 order_method:=case when (totals->>'total')::numeric=0 then 'free' else method end;
 if order_method='free' and (totals->>'total')::numeric<>0 then raise exception 'Payment is required'; end if;
 if order_method is null or order_method not in ('cod','bkash','nagad','sslcommerz','free')
  or (order_method<>'free' and not coalesce(configured ? order_method,false))
 then raise exception 'Payment method unavailable'; end if;
 if order_method not in ('cod','free') and ((totals->>'total')::numeric not between 10 and 500000 or char_length(address->>'email')>50)
 then raise exception 'Online payment requires a total between 10 and 500,000 BDT and an email up to 50 characters'; end if;
 insert into public.orders(user_id,request_id,request_body,address,delivery_zone,payment_method,subtotal,discount,shipping,tax,total)
 values(uid,request_key,body,address,zone_id,order_method,(totals->>'subtotal')::numeric,(totals->>'discount')::numeric,(totals->>'shipping')::numeric,coalesce((totals->>'tax')::numeric,0),(totals->>'total')::numeric)
 returning * into o;
 for item in select value from jsonb_array_elements(totals->'items') loop
  requested:=(item->>'quantity')::int;
  select stock into strict available from public.inventory where id=(item->>'inventory_id')::uuid for update;
  if requested>public.sellable_quantity(item->>'policy',available) then raise exception 'Stock changed. Please try again'; end if;
  reserved:=case when item->>'policy'='untracked' then 0 else requested end;
  if reserved>0 then
   update public.inventory set stock=stock-reserved,reserved_stock=reserved_stock+reserved,updated_at=now()
    where id=(item->>'inventory_id')::uuid;
   insert into public.inventory_transactions(inventory_id,order_id,change,reason)
    values((item->>'inventory_id')::uuid,o.id,-reserved,'Order placed');
  end if;
  insert into public.order_items(order_id,product_id,variant_id,name,sku,price,quantity,reserved_quantity,shipping_details)
   values(o.id,(item->>'product_id')::uuid,(item->>'variant_id')::uuid,item->>'name',item->>'sku',(item->>'price')::numeric,(item->>'quantity')::int,reserved,item->'shipping_details');
 end loop;
 if totals->>'coupon_id' is not null then
  insert into public.coupon_usages(coupon_id,order_id,customer_key,user_id) values((totals->>'coupon_id')::uuid,o.id,customer,uid);
 end if;
 insert into public.payments(order_id,provider,amount,status,paid_at)
 values(o.id,order_method,o.total,case when order_method='free' then 'paid' else 'pending' end,
  case when order_method='free' then now() end);
 insert into public.order_status_history(order_id,status) values(o.id,'Pending');
 if uid is not null then
  perform pg_advisory_xact_lock(hashtextextended(uid::text,2));
  delete from public.cart_items ci using public.order_items oi,public.carts ca
   where oi.order_id=o.id and ca.user_id=uid and ci.cart_id=ca.id and ci.product_id=oi.product_id
   and ci.variant_id is not distinct from oi.variant_id and ci.quantity<=oi.quantity;
  update public.cart_items ci set quantity=ci.quantity-(oi.quantity)
    from public.order_items oi,public.carts ca
    where oi.order_id=o.id and ca.user_id=uid and ci.cart_id=ca.id and ci.product_id=oi.product_id and ci.variant_id is not distinct from oi.variant_id and ci.quantity>oi.quantity;

 end if;
 return jsonb_build_object('number',o.number,'tracking_code',o.tracking_code,'total',o.total,'method',o.payment_method);
end $$;

create or replace function public.mutate_cart(action text, body jsonb default '[]', token uuid default null)
returns setof public.cart_items language plpgsql security definer set search_path=pg_catalog,public,pg_temp as $$
declare uid uuid:=auth.uid(); cid uuid; item jsonb; pid uuid; vid uuid; qty int; available int;
begin
 if uid is null or not public.is_customer_active() then raise exception 'Sign in to update your cart'; end if;
 if action not in ('set','add','merge','clear') or jsonb_typeof(body) is distinct from 'array' or jsonb_array_length(body)>50
 then raise exception 'Invalid cart update'; end if;
 perform pg_advisory_xact_lock(hashtextextended(uid::text,2));
 select id into strict cid from public.carts where user_id=uid;
 if action='clear' then
  delete from public.cart_items where cart_id=cid;
 elsif action='merge' and token is null then
  raise exception 'Missing cart merge reference';
 elsif action<>'merge' or not exists(select 1 from public.cart_merges m where m.cart_id=cid and m.token=mutate_cart.token) then
  for item in select value from jsonb_array_elements(body) loop
   pid:=(item->>'product_id')::uuid; vid:=nullif(item->>'variant_id','')::uuid;
   qty:=(item->>'quantity')::int;
   if qty is null or qty not between 0 and 99 then raise exception 'Invalid quantity'; end if;
   if qty=0 and action='set' then
    delete from public.cart_items where cart_id=cid and product_id=pid and variant_id is not distinct from vid;
   elsif qty>0 then
    select case when vid is null and jsonb_array_length(p.variants)=0 then p.stock
                when vid is not null then (select (v->>'stock')::int from jsonb_array_elements(p.variants) v where v->>'id'=vid::text) end
    into available from public.catalog_sellable p where id=pid;
    if coalesce(available,0)=0 then
     if action='merge' then continue; end if;
     raise exception 'This item is currently unavailable';
    end if;
    if action='set' then
     if qty>available then raise exception 'Only % in stock',available; end if;
     insert into public.cart_items(cart_id,product_id,variant_id,quantity) values(cid,pid,vid,qty)
     on conflict(cart_id,product_id,variant_id) do update set quantity=excluded.quantity;
    else
     insert into public.cart_items(cart_id,product_id,variant_id,quantity) values(cid,pid,vid,least(qty,available))
     on conflict(cart_id,product_id,variant_id) do update set quantity=least(public.cart_items.quantity+excluded.quantity,available,99);
    end if;
   end if;
  end loop;
  if (select count(*) from public.cart_items where cart_id=cid)>50 then raise exception 'Cart supports up to 50 lines'; end if;
  if action='merge' then insert into public.cart_merges(cart_id,token) values(cid,token); end if;
 end if;
 return query select ci.* from public.cart_items ci where ci.cart_id=cid order by ci.created_at,ci.id;
end $$;

create or replace function public.transition_order(oid uuid,next_state public.order_state,expire_unpaid boolean default false)
returns void language plpgsql security definer set search_path=pg_catalog,public,pg_temp as $$
declare o public.orders%rowtype; p public.payments%rowtype; allowed public.order_state[]; item record;
begin
 if not public.is_staff() and coalesce(auth.role(),'')<>'service_role' then raise exception 'Staff access required'; end if;
 select * into strict o from public.orders where id=oid for update;
 select * into strict p from public.payments where order_id=oid;
 if expire_unpaid and (o.status<>'Pending' or o.payment_method='cod' or p.status='paid' or o.created_at>now()-interval '2 hours') then return; end if;
 if o.status=next_state then return; end if;
 allowed:=case o.status
  when 'Pending' then array['Confirmed','Cancelled']
  when 'Confirmed' then array['Processing','Cancelled']
  when 'Processing' then array['Packed','Cancelled']
  when 'Packed' then array['Shipped','Cancelled']
  when 'Shipped' then array['Out for Delivery','Returned']
  when 'Out for Delivery' then array['Delivered','Returned']
  when 'Delivered' then array['Returned']
  when 'Returned' then array['Refunded']
  when 'Cancelled' then array['Refunded']
  else array[]::text[] end;
 if not next_state=any(allowed) then raise exception 'Invalid order status transition'; end if;
 if next_state='Confirmed' and o.payment_method<>'cod' and p.status<>'paid' then raise exception 'Payment has not been verified'; end if;
 if next_state='Refunded' then
  if p.status<>'paid' or p.amount=0 then raise exception 'There is no collected payment to refund'; end if;
  if not public.is_admin() and coalesce(auth.role(),'')<>'service_role' then raise exception 'Administrator access required for refund reconciliation'; end if;
  update public.payments set status='refunded' where id=p.id;
 end if;
 if next_state in ('Cancelled','Shipped','Returned') then
  for item in select i.id,coalesce(oi.reserved_quantity,oi.quantity) as quantity from public.order_items oi join public.inventory i on i.product_id=oi.product_id and i.variant_id is not distinct from oi.variant_id
   where oi.order_id=oid and coalesce(oi.reserved_quantity,oi.quantity)>0 order by i.id
  loop
   update public.inventory set stock=stock+case when next_state='Cancelled' then item.quantity else 0 end,
    reserved_stock=reserved_stock-case when next_state in ('Cancelled','Shipped') then item.quantity else 0 end,updated_at=now() where id=item.id;
   insert into public.inventory_transactions(inventory_id,order_id,change,reason)
    values(item.id,oid,case when next_state='Cancelled' then item.quantity else 0 end,next_state::text);
  end loop;
 end if;
 if next_state='Cancelled' then
  delete from public.coupon_usages where order_id=oid;
  update public.payments set status='failed' where id=p.id and status='pending';
 end if;
 if next_state='Delivered' and o.payment_method='cod' then update public.payments set status='paid' where id=p.id; end if;
 update public.orders set status=next_state where id=oid;
 insert into public.order_status_history(order_id,status) values(oid,next_state);
 if o.user_id is not null then insert into public.notifications(user_id,title,body) values(o.user_id,o.number||' · '||next_state,'Your order status has been updated.'); end if;
end $$;

create or replace function public.purchased_with(pid uuid,take_count int default 4)
returns setof public.catalog_products language sql stable security definer set search_path=pg_catalog,public,pg_temp as $$
 select candidate.*
 from public.catalog_products candidate
 join (
  select related.product_id,count(distinct related.order_id) as frequency
  from public.order_items original
  join public.orders delivered on delivered.id=original.order_id and delivered.status='Delivered'
  join public.order_items related on related.order_id=original.order_id and related.product_id<>original.product_id
  where original.product_id=pid
  group by related.product_id
 ) co_purchase on co_purchase.product_id=candidate.id
 where candidate.stock>0 and exists(select 1 from public.catalog_sellable visible where visible.id=pid)
 order by co_purchase.frequency desc,candidate.sold desc,candidate.id limit greatest(1,least(coalesce(take_count,4),12))
$$;

create or replace function public.gateway_prepare(order_number text,code uuid,lease uuid)
returns jsonb language plpgsql security definer set search_path=pg_catalog,public,pg_temp as $$
declare o public.orders%rowtype; s public.gateway_sessions%rowtype; p public.payments%rowtype;
begin
 select * into o from public.orders where number=order_number and tracking_code=code for update;
 if not found then raise exception 'Order unavailable'; end if;
 select * into p from public.payments where order_id=o.id;
 if o.status<>'Pending' or o.payment_method='cod' or p.status='paid' or o.created_at<now()-interval '2 hours'
 then raise exception 'This order is no longer accepting payment'; end if;
 select * into s from public.gateway_sessions where order_id=o.id;
 if s.gateway_url is not null and s.url_expires_at>now() then return jsonb_build_object('url',s.gateway_url); end if;
 if s.lease_until>now() then raise exception 'Payment setup in progress. Please retry shortly'; end if;
 insert into public.gateway_sessions(order_id,lease_id,lease_until) values(o.id,lease,now()+interval '40 seconds')
 on conflict(order_id) do update set lease_id=excluded.lease_id,lease_until=excluded.lease_until;
 return jsonb_build_object('id',o.id,'number',o.number,'total',o.total,'method',o.payment_method,'address',o.address,
  'requires_shipping',exists(select 1 from public.order_items i where i.order_id=o.id and coalesce((i.shipping_details->>'requires_shipping')::boolean,true)));
end $$;

create or replace view public.admin_inventory with (security_barrier=true) as
select i.id,p.name,v.name as variant,coalesce(v.sku,p.sku) sku,i.stock,i.reserved_stock,i.low_stock_threshold,
 case when coalesce(v.inventory_policy,p.inventory_policy)='untracked' then 'Untracked'
  when i.stock<0 or (i.stock=0 and coalesce(v.inventory_policy,p.inventory_policy)='continue') then 'Backorder'
  when i.stock=0 then 'Out' when i.stock<=i.low_stock_threshold then 'Low' else 'Available' end stock_status
from public.inventory i join public.products p on p.id=i.product_id left join public.product_variants v on v.id=i.variant_id
where public.is_staff();

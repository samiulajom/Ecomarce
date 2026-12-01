alter table public.categories
 add column collection_mode text not null default 'manual' check(collection_mode in ('manual','all','any')),
 add column collection_rules jsonb not null default '[]',
 add column manual_product_ids uuid[] not null default '{}';

create function public.valid_collection_rules(mode text, rules jsonb) returns boolean
language plpgsql immutable set search_path=pg_catalog,pg_temp as $$
declare rule jsonb; field text; op text; val text;
begin
 if jsonb_typeof(rules) is distinct from 'array' then return false; end if;
 if mode='manual' then return rules='[]'; end if;
 if jsonb_array_length(rules) not between 1 and 60 then return false; end if;
 for rule in select value from jsonb_array_elements(rules) loop
  field:=rule->>'field'; op:=rule->>'operator'; val:=rule->>'value';
  if field='compare_at' and op in ('is_set','is_not_set') then continue; end if;
  if field is null or op is null or val is null or char_length(btrim(val)) not between 1 and 180 then return false; end if;
  case
   when field in ('price','compare_at','stock') then
    if op not in ('eq','neq','gt','gte','lt','lte') or val !~ '^-?[0-9]{1,12}(\.[0-9]{1,4})?$' then return false; end if;
   when field='category' then
    if op not in ('eq','neq') or val !~* '^[a-f0-9]{8}(-[a-f0-9]{4}){3}-[a-f0-9]{12}$' then return false; end if;
   when field='tag' then
    if op not in ('eq','neq') then return false; end if;
   when field in ('title','variant_title','product_type','vendor','sku') then
    if op not in ('eq','neq','contains','not_contains','starts','ends') then return false; end if;
   else return false;
  end case;
 end loop;
 return true;
end $$;
alter table public.categories add check(public.valid_collection_rules(collection_mode,collection_rules));

create function public.collection_condition(rule jsonb, p public.catalog_sellable) returns boolean
language plpgsql stable set search_path=pg_catalog,public,pg_temp as $$
declare field text:=rule->>'field'; op text:=rule->>'operator'; val text:=lower(btrim(rule->>'value'));
 candidate text; amount numeric; target numeric; variant jsonb; candidates text[];
begin
 if field='tag' then
  return (op='eq')=exists(select 1 from unnest(p.tags) tag where lower(btrim(tag))=val);
 end if;
 if field='category' then return (op='eq')=(p.category_id is not distinct from val::uuid); end if;
 if field in ('price','compare_at','stock') then
  if jsonb_array_length(p.variants)>0 then
   select array_agg(case field when 'price' then entry->>'price' when 'compare_at' then entry->>'compare_at'
    else entry->>'physical_stock' end) into candidates from jsonb_array_elements(p.variants) entry;
  else
   candidates:=array[case field when 'price' then p.current_price::text
    when 'compare_at' then case when p.sale_price is not null then p.price::text end else p.physical_stock::text end];
  end if;
  if field='compare_at' and op in ('is_set','is_not_set') then
   return (op='is_not_set')=(array_position(candidates,null) is not null);
  end if;
  target:=val::numeric;
  foreach candidate in array candidates loop
   amount:=candidate::numeric;
   if (case op when 'eq' then amount=target when 'neq' then amount<>target when 'gt' then amount>target
     when 'gte' then amount>=target when 'lt' then amount<target when 'lte' then amount<=target end)
   then return true; end if;
  end loop;
  return false;
 end if;
 case field
  when 'sku' then
   select array_agg(entry->>'sku') into candidates from jsonb_array_elements(p.variants) entry;
   candidates:=array[p.sku]||coalesce(candidates,'{}');
  when 'variant_title' then
   select array_agg(entry->>'name') into candidates from jsonb_array_elements(p.variants) entry;
  else
   candidates:=array[case field when 'title' then p.name when 'product_type' then p.product_type when 'vendor' then p.vendor end];
 end case;
 foreach candidate in array coalesce(candidates,'{}') loop
  candidate:=lower(btrim(candidate));
  if (case op when 'eq' then candidate=val when 'neq' then candidate<>val when 'contains' then strpos(candidate,val)>0
   when 'not_contains' then strpos(candidate,val)=0 when 'starts' then starts_with(candidate,val)
   when 'ends' then right(candidate,length(val))=val end) then return true; end if;
 end loop;
 return false;
end $$;

create or replace view public.catalog_sellable with (security_barrier=true) as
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
 p.inventory_policy,coalesce(i.stock,0) as physical_stock,p.requires_shipping,p.unit_pricing,p.option_values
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

create or replace view public.catalog_products with (security_barrier=true) as
select p.*,array(
 select c.id from public.categories c
 where c.active and case c.collection_mode
  when 'manual' then coalesce(c.id=p.category_id,false) or c.id=any(p.collection_ids) or p.id=any(c.manual_product_ids)
  when 'all' then not exists(select 1 from jsonb_array_elements(c.collection_rules) rule where not public.collection_condition(rule,p))
  when 'any' then exists(select 1 from jsonb_array_elements(c.collection_rules) rule where public.collection_condition(rule,p))
 end
) as effective_collection_ids
from public.catalog_sellable p where p.status='active';

-- A qualified parent remains visible when a matching product is in a descendant collection.
create function public.clear_removed_collection_product() returns trigger
language plpgsql security definer set search_path=pg_catalog,public,pg_temp as $$
begin
 update public.categories set manual_product_ids=array_remove(manual_product_ids,old.id)
 where manual_product_ids @> array[old.id];
 return old;
end $$;
create trigger clear_removed_collection_product after delete on public.products
for each row execute function public.clear_removed_collection_product();
revoke execute on function public.clear_removed_collection_product() from public,anon,authenticated;

alter table public.orders drop constraint orders_payment_method_check;
alter table public.orders add check(payment_method in ('cod','bkash','nagad','sslcommerz','free','manual'));
alter table public.orders add column source text not null default 'online' check(source in ('online','admin'));

create table public.draft_orders (
 id uuid primary key default gen_random_uuid(),
 created_by uuid references public.profiles on delete set null,
 customer_id uuid references public.profiles on delete set null,
 lines jsonb not null default '[]',
 address jsonb not null default '{}',
 zone_id text references public.delivery_zones,
 coupon_code text not null default '',
 note text not null default '',
 order_id uuid unique references public.orders on delete restrict,
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now()
);
alter table public.draft_orders enable row level security;
revoke all on public.draft_orders from public,anon,authenticated;
grant select,delete on public.draft_orders to authenticated;
create policy draft_order_staff_read on public.draft_orders for select to authenticated using ((select public.is_staff()));
create policy draft_order_staff_delete on public.draft_orders for delete to authenticated
using ((select public.is_staff()) and order_id is null);

create function public.calculate_order_totals(lines jsonb, zone_id text, coupon_code text, customer text,buyer_id uuid,staff_order boolean)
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
  if (customer is not null or buyer_id is not null) and c.per_user_limit is not null and
   (select count(*) from public.coupon_usages where coupon_id=c.id and (customer_key=customer or user_id=buyer_id))>=c.per_user_limit
  then raise exception 'You have already used this coupon'; end if;
 end if;
 for line in
  with requested as (
   select (x->>'product_id')::uuid pid,nullif(x->>'variant_id','')::uuid vid,sum((x->>'quantity')::int)::int quantity
   from jsonb_array_elements(lines) x group by 1,2
  )
  select p.id as pid,v.id as vid, coalesce(v.sku,p.sku) sku,
   case when v.id is null then p.name else p.name||' · '||v.name end name,
   coalesce(v.sale_price,v.price,p.sale_price,p.price) price, p.category_id, i.id inv, i.stock, r.quantity,
   coalesce(v.inventory_policy,p.inventory_policy) policy,p.requires_shipping,p.tax_rate,
   jsonb_build_object('requires_shipping',p.requires_shipping,'weight_kg',coalesce(v.weight,p.weight),
    'package',p.package_name,'origin_country',p.origin_country,'hs_code',p.hs_code) shipping_details
  from requested r left join public.products p on p.id=r.pid and p.status<>'archived'
   and (staff_order or exists(select 1 from public.catalog_sellable product where product.id=p.id))
  left join public.product_variants v on v.product_id=r.pid and v.id=r.vid and v.active
  left join public.inventory i on i.product_id=r.pid and i.variant_id is not distinct from r.vid
  where not (r.vid is null and exists(select 1 from public.product_variants variant where variant.product_id=p.id and variant.active))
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

create function public.create_order(lines jsonb,address jsonb,zone_id text,method text,coupon_code text,request_key uuid,buyer_id uuid,staff_order boolean,expected_total numeric)
returns jsonb language plpgsql security definer set search_path=pg_catalog,public,pg_temp as $$
declare
 uid uuid:=buyer_id; customer text; totals jsonb; item jsonb; o public.orders%rowtype;
 body jsonb:=jsonb_build_array(lines,address,zone_id,method,coalesce(upper(btrim(coupon_code)),''));
 configured jsonb; requested int; reserved int; available int; order_method text;
begin
 if staff_order then
  body:=body||jsonb_build_array('admin');
  if uid is not null and not exists(select 1 from public.profiles p join public.roles r on r.user_id=p.id and r.role='CUSTOMER'
   where p.id=uid and p.active) then raise exception 'Customer account unavailable'; end if;
 elsif uid is not null and not public.is_customer_active() then raise exception 'Account unavailable'; end if;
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
 totals:=public.calculate_order_totals(lines,zone_id,coupon_code,customer,uid,staff_order);
 if expected_total is not null and expected_total<>(totals->>'total')::numeric
 then raise exception 'The order total changed. Review the updated quote before creating the order.'; end if;
 order_method:=case when (totals->>'total')::numeric=0 then 'free' else method end;
 if order_method='free' and (totals->>'total')::numeric<>0 then raise exception 'Payment is required'; end if;
 if order_method is null
  or (staff_order and order_method not in ('cod','manual','free'))
  or (not staff_order and (order_method not in ('cod','bkash','nagad','sslcommerz','free')
   or (order_method<>'free' and not coalesce(configured ? order_method,false))))
 then raise exception 'Payment method unavailable'; end if;
 if order_method not in ('cod','free','manual') and ((totals->>'total')::numeric not between 10 and 500000 or char_length(address->>'email')>50)
 then raise exception 'Online payment requires a total between 10 and 500,000 BDT and an email up to 50 characters'; end if;
 insert into public.orders(user_id,request_id,request_body,address,delivery_zone,payment_method,subtotal,discount,shipping,tax,total,source)
 values(uid,request_key,body,address,zone_id,order_method,(totals->>'subtotal')::numeric,(totals->>'discount')::numeric,(totals->>'shipping')::numeric,coalesce((totals->>'tax')::numeric,0),(totals->>'total')::numeric,case when staff_order then 'admin' else 'online' end)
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
 values(o.id,order_method,o.total,case when order_method in ('free','manual') then 'paid' else 'pending' end,
  case when order_method in ('free','manual') then now() end);
 insert into public.order_status_history(order_id,status) values(o.id,'Pending');
 if uid is not null and not staff_order then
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

create or replace function public.calculate_checkout(lines jsonb,zone_id text,coupon_code text,customer text)
returns jsonb language sql stable security definer set search_path=pg_catalog,public,pg_temp as $$
 select public.calculate_order_totals(lines,zone_id,coupon_code,customer,auth.uid(),false)
$$;

create or replace function public.place_order(lines jsonb,address jsonb,zone_id text,method text,coupon_code text,request_key uuid)
returns jsonb language sql security definer set search_path=pg_catalog,public,pg_temp as $$
 select public.create_order(lines,address,zone_id,method,coupon_code,request_key,auth.uid(),false,null)
$$;

revoke execute on function public.calculate_order_totals(jsonb,text,text,text,uuid,boolean),
 public.create_order(jsonb,jsonb,text,text,text,uuid,uuid,boolean,numeric) from public,anon,authenticated;

create function public.search_draft_order_catalog(search_term text)
returns table(id uuid,name text,sku text,price numeric,stock int,requires_shipping boolean,variants jsonb)
language plpgsql stable security definer set search_path=pg_catalog,public,pg_temp as $$
declare term text:=lower(left(btrim(coalesce(search_term,'')),100));
begin
 if not public.is_staff() then raise exception 'Staff access required'; end if;
 return query
 select p.id,p.name,p.sku,coalesce(p.sale_price,p.price),public.sellable_quantity(p.inventory_policy,i.stock),
  p.requires_shipping,coalesce(v.items,'[]'::jsonb)
 from public.products p
 left join public.inventory i on i.product_id=p.id and i.variant_id is null
 left join lateral (
  select jsonb_agg(jsonb_build_object('id',pv.id,'name',pv.name,'sku',pv.sku,'price',coalesce(pv.sale_price,pv.price),
   'stock',public.sellable_quantity(coalesce(pv.inventory_policy,p.inventory_policy),vi.stock)) order by pv.name,pv.id) items,
   string_agg(concat_ws(' ',pv.name,pv.sku,pv.barcode),' ') text
  from public.product_variants pv left join public.inventory vi on vi.variant_id=pv.id
  where pv.product_id=p.id and pv.active
 ) v on true
 where p.status<>'archived' and strpos(lower(concat_ws(' ',p.name,p.sku,p.barcode,v.text)),term)>0
 order by p.name,p.id limit 30;
end $$;

create function public.save_draft_order(draft_id uuid,draft_lines jsonb,draft_address jsonb,draft_zone text,
 buyer_id uuid,draft_coupon text,draft_note text,expected_updated_at timestamptz)
returns jsonb language plpgsql security definer set search_path=pg_catalog,public,pg_temp as $$
declare draft public.draft_orders%rowtype;
begin
 if not public.is_staff() then raise exception 'Staff access required'; end if;
 if jsonb_typeof(draft_lines) is distinct from 'array' or jsonb_array_length(draft_lines)>50
  or octet_length(draft_lines::text)>15000 or jsonb_typeof(draft_address) is distinct from 'object'
  or octet_length(draft_address::text)>2500 or length(coalesce(draft_coupon,''))>32 or length(coalesce(draft_note,''))>2000
 then raise exception 'Check the draft order details'; end if;
 if buyer_id is not null and not exists(select 1 from public.profiles p join public.roles r on r.user_id=p.id and r.role='CUSTOMER'
   where p.id=buyer_id and p.active) then raise exception 'Customer account unavailable'; end if;
 if draft_id is null then
  insert into public.draft_orders(created_by,customer_id,lines,address,zone_id,coupon_code,note)
  values(auth.uid(),buyer_id,draft_lines,draft_address,draft_zone,coalesce(draft_coupon,''),coalesce(draft_note,'')) returning * into draft;
 else
  update public.draft_orders d set customer_id=buyer_id,lines=draft_lines,address=draft_address,zone_id=draft_zone,
   coupon_code=coalesce(draft_coupon,''),note=coalesce(draft_note,''),updated_at=clock_timestamp()
   where d.id=draft_id and d.order_id is null and d.updated_at=expected_updated_at returning * into draft;
  if not found then raise exception 'The draft changed or was completed. Reopen the draft to continue.'; end if;
 end if;
 return to_jsonb(draft);
end $$;

create function public.quote_draft_order(draft_lines jsonb,draft_zone text,draft_coupon text,buyer_id uuid,phone text)
returns jsonb language plpgsql stable security definer set search_path=pg_catalog,public,pg_temp as $$
begin
 if not public.is_staff() then raise exception 'Staff access required'; end if;
 return public.calculate_order_totals(draft_lines,draft_zone,draft_coupon,
  right(regexp_replace(phone,'[^0-9]','','g'),11),buyer_id,true)-'coupon_id';
end $$;

create function public.complete_draft_order(draft_id uuid,payment_method text,expected_updated_at timestamptz,expected_total numeric default null)
returns jsonb language plpgsql security definer set search_path=pg_catalog,public,pg_temp as $$
declare draft public.draft_orders%rowtype; receipt jsonb; completed_id uuid;
begin
 if not public.is_staff() then raise exception 'Staff access required'; end if;
 select * into draft from public.draft_orders where id=draft_id for update;
 if not found then raise exception 'Draft order unavailable'; end if;
 if draft.order_id is not null then
  select jsonb_build_object('number',o.number,'tracking_code',o.tracking_code,'total',o.total,'method',o.payment_method,'id',o.id)
   into receipt from public.orders o where o.id=draft.order_id;
  return receipt;
 end if;
 if draft.updated_at is distinct from expected_updated_at then raise exception 'The draft changed. Reopen the draft to continue.'; end if;
 if payment_method is null or payment_method not in ('cod','manual') then raise exception 'Select a payment option'; end if;
 if draft.zone_id is null then raise exception 'Select a delivery method'; end if;
 receipt:=public.create_order(draft.lines,draft.address,draft.zone_id,payment_method,draft.coupon_code,draft.id,draft.customer_id,true,expected_total);
 select o.id into strict completed_id from public.orders o where o.request_id=draft.id;
 update public.draft_orders set order_id=completed_id,updated_at=clock_timestamp() where id=draft.id;
 return receipt||jsonb_build_object('id',completed_id);
end $$;

revoke execute on function public.search_draft_order_catalog(text),
 public.save_draft_order(uuid,jsonb,jsonb,text,uuid,text,text,timestamptz),
 public.quote_draft_order(jsonb,text,text,uuid,text),public.complete_draft_order(uuid,text,timestamptz,numeric) from public,anon,authenticated;
grant execute on function public.search_draft_order_catalog(text),
 public.save_draft_order(uuid,jsonb,jsonb,text,uuid,text,text,timestamptz),
 public.quote_draft_order(jsonb,text,text,uuid,text),public.complete_draft_order(uuid,text,timestamptz,numeric) to authenticated;

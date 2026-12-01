alter table public.profiles add constraint profile_name_length check(char_length(name)<=100);
alter table public.profiles add constraint profile_phone_format check(phone='' or phone ~ '^([+]?88)?01[3-9][0-9]{8}$');
create function public.next_order_number() returns text language sql volatile set search_path=pg_catalog,public,pg_temp as $$
 select 'DH-'||to_char(now() at time zone 'Asia/Dhaka','YYYY')||'-'||lpad(n,greatest(6,char_length(n)),'0')
 from (select nextval('public.order_number_seq')::text as n) t
$$;
alter table public.orders alter column number set default public.next_order_number();
revoke execute on function public.next_order_number() from public,anon,authenticated;

create function public.prevent_order_catalog_delete() returns trigger language plpgsql security definer set search_path=pg_catalog,public,pg_temp as $$
begin
 if (tg_table_name='products' and exists(select 1 from public.order_items where product_id=old.id)) or
    (tg_table_name='product_variants' and exists(select 1 from public.order_items where variant_id=old.id))
 then raise exception 'This item has order history. Archive it instead.'; end if;
 return old;
end $$;
create trigger protect_product_history before delete on public.products for each row execute function public.prevent_order_catalog_delete();
create trigger protect_variant_history before delete on public.product_variants for each row execute function public.prevent_order_catalog_delete();

create function public.save_product(details jsonb,gallery jsonb,variants jsonb,stock_count int,threshold int)
returns uuid language plpgsql security definer set search_path=pg_catalog,public,pg_temp as $$
declare p public.products%rowtype; v record; dest uuid; img record; existing uuid; expected_stock int; expected_threshold int;
begin
 if not public.is_staff() then raise exception 'Staff access required'; end if;
 if jsonb_typeof(details) is distinct from 'object' or jsonb_typeof(gallery) is distinct from 'array' or jsonb_typeof(variants) is distinct from 'array'
 or jsonb_array_length(gallery)>12 or jsonb_array_length(variants)>30 or octet_length(details::text)>50000
 then raise exception 'Invalid product data'; end if;
 p:=jsonb_populate_record(null::public.products,details);
 expected_stock:=(details->>'expected_stock')::int;
 expected_threshold:=(details->>'expected_threshold')::int;
 if coalesce(char_length(btrim(p.name)),0) not between 2 and 180 or coalesce(char_length(btrim(p.sku)),0) not between 2 and 80
 or p.price is null or stock_count is null or threshold is null or stock_count<0 or threshold<0 then raise exception 'Check product name, SKU, price, and stock'; end if;
 if p.id is not null then
  select id into strict existing from public.products where id=p.id for update;
  update public.products set name=p.name,slug=p.slug,sku=p.sku,category_id=p.category_id,brand_id=p.brand_id,
   description=coalesce(p.description,''),short_description=coalesce(p.short_description,''),price=p.price,sale_price=p.sale_price,cost_price=coalesce(p.cost_price,0),
   weight=p.weight,unit=coalesce(p.unit,''),image=coalesce(p.image,''),specifications=coalesce(p.specifications,'{}'),tags=coalesce(p.tags,'{}'),
   featured=coalesce(p.featured,false),best_seller=coalesce(p.best_seller,false),new_arrival=coalesce(p.new_arrival,false),flash_sale=coalesce(p.flash_sale,false),
   active=coalesce(p.active,true),seo_title=p.seo_title,seo_description=p.seo_description where id=existing;
 else
  insert into public.products(name,slug,sku,category_id,brand_id,description,short_description,price,sale_price,cost_price,weight,unit,image,specifications,tags,featured,best_seller,new_arrival,flash_sale,active,seo_title,seo_description)
  values(p.name,p.slug,p.sku,p.category_id,p.brand_id,coalesce(p.description,''),coalesce(p.short_description,''),p.price,p.sale_price,coalesce(p.cost_price,0),
   p.weight,coalesce(p.unit,''),coalesce(p.image,''),coalesce(p.specifications,'{}'),coalesce(p.tags,'{}'),coalesce(p.featured,false),coalesce(p.best_seller,false),
   coalesce(p.new_arrival,false),coalesce(p.flash_sale,false),coalesce(p.active,true),p.seo_title,p.seo_description) returning id into existing;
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
 for v in select * from jsonb_to_recordset(variants) as x(id uuid,name text,sku text,price numeric,stock int,active boolean,expected_stock int) order by id nulls last loop
  if coalesce(char_length(btrim(v.name)),0) not between 1 and 100 or coalesce(char_length(btrim(v.sku)),0) not between 2 and 80 or v.price is null or v.stock is null or v.stock<0 then raise exception 'Check variant name, SKU, price, and stock'; end if;
  if v.id is not null then
   update public.product_variants set name=v.name,sku=v.sku,price=v.price,active=coalesce(v.active,true) where id=v.id and product_id=existing returning id into strict dest;
  else
   insert into public.product_variants(product_id,name,sku,price,active) values(existing,v.name,v.sku,v.price,coalesce(v.active,true)) returning id into dest;
  end if;
  insert into public.inventory(product_id,variant_id,stock,low_stock_threshold) values(existing,dest,v.stock,threshold)
  on conflict(product_id,variant_id) do update set
   stock=case when v.expected_stock=excluded.stock then public.inventory.stock else excluded.stock end,updated_at=now()
  where v.expected_stock is null or v.expected_stock in (public.inventory.stock,excluded.stock);
  if not found then raise exception 'Stock changed for variant %. Reopen this product.',v.name; end if;
 end loop;
 return existing;
end $$;

create function public.admin_overview(days int default 30)
returns jsonb language plpgsql stable security definer set search_path=pg_catalog,public,pg_temp as $$
declare cutoff int:=greatest(1,least(days,365)); today date:=(now() at time zone 'Asia/Dhaka')::date;
begin
 if not public.is_staff() then raise exception 'Staff access required'; end if;
 return jsonb_build_object(
  'revenue',(select coalesce(sum(amount),0) from public.payments where status='paid'),
  'today_revenue',(select coalesce(sum(p.amount),0) from public.payments p join public.orders o on o.id=p.order_id where p.status='paid'
    and exists(select 1 from public.order_status_history h where h.order_id=o.id and h.status=(case when p.provider='cod' then 'Delivered' else 'Confirmed' end)::public.order_state and (h.created_at at time zone 'Asia/Dhaka')::date=today)),
  'orders',(select count(*) from public.orders),
  'pending',(select count(*) from public.orders where status='Pending'),
  'customers',(select count(*) from public.roles where role='CUSTOMER'),
  'products',(select count(*) from public.products where active),
  'low',(select count(*) from public.inventory i join public.products p on p.id=i.product_id where p.active and (i.variant_id is not null or not exists(select 1 from public.product_variants v where v.product_id=p.id and v.active)) and (i.variant_id is null or exists(select 1 from public.product_variants v where v.id=i.variant_id and v.active)) and i.stock between 1 and i.low_stock_threshold),
  'out',(select count(*) from public.catalog_products where stock=0),
  'series',(select jsonb_agg(jsonb_build_object('day',d.day::date,'revenue',coalesce(revenue.amount,0),'orders',coalesce(order_count.n,0),'customers',coalesce(customer_count.n,0)) order by d.day)
   from generate_series(today-cutoff+1,today,interval '1 day') d(day)
   left join lateral(select sum(p.amount) amount from public.payments p join public.orders o on o.id=p.order_id where p.status='paid' and exists(
    select 1 from public.order_status_history h where h.order_id=o.id and h.status=(case when p.provider='cod' then 'Delivered' else 'Confirmed' end)::public.order_state and (h.created_at at time zone 'Asia/Dhaka')::date=d.day::date)) revenue on true
   left join lateral(select count(*) n from public.orders o where (o.created_at at time zone 'Asia/Dhaka')::date=d.day::date) order_count on true
   left join lateral(select count(*) n from public.profiles p join public.roles r on r.user_id=p.id where r.role='CUSTOMER' and (p.created_at at time zone 'Asia/Dhaka')::date=d.day::date) customer_count on true),
  'top_products',(select coalesce(jsonb_agg(q order by q.value desc),'[]') from (
   select oi.name,sum(oi.quantity) value from public.order_items oi join public.orders o on o.id=oi.order_id where o.status='Delivered' and (o.created_at at time zone 'Asia/Dhaka')::date>today-cutoff group by oi.name order by value desc,oi.name limit 6) q),
  'top_categories',(select coalesce(jsonb_agg(q order by q.value desc),'[]') from (
   select coalesce(c.name,'Uncategorized') name,sum(oi.quantity) value from public.order_items oi join public.orders o on o.id=oi.order_id
    left join public.products p on p.id=oi.product_id left join public.categories c on c.id=p.category_id where o.status='Delivered' and (o.created_at at time zone 'Asia/Dhaka')::date>today-cutoff group by 1 order by value desc,name limit 6) q)
 );
end $$;
create view public.admin_customers with (security_barrier=true) as
select p.*,o.orders,o.spending from public.profiles p join public.roles r on r.user_id=p.id and r.role='CUSTOMER'
cross join lateral (select count(*) orders,coalesce(sum(pay.amount) filter(where pay.status='paid'),0) spending
 from public.orders a left join public.payments pay on pay.order_id=a.id where a.user_id=p.id) o
where public.is_staff();
revoke all on public.admin_customers from public,anon,authenticated;
grant select on public.admin_customers to authenticated;
revoke execute on function public.prevent_order_catalog_delete(),public.save_product(jsonb,jsonb,jsonb,int,int),public.admin_overview(int) from public,anon,authenticated;
grant execute on function public.save_product(jsonb,jsonb,jsonb,int,int),public.admin_overview(int) to authenticated;


create view public.admin_inventory with (security_barrier=true) as
select i.id,p.name,v.name as variant,coalesce(v.sku,p.sku) sku,i.stock,i.reserved_stock,i.low_stock_threshold,
 case when i.stock=0 then 'Out' when i.stock<=i.low_stock_threshold then 'Low' else 'Available' end stock_status
from public.inventory i join public.products p on p.id=i.product_id left join public.product_variants v on v.id=i.variant_id
where public.is_staff();
revoke all on public.admin_inventory from public,anon,authenticated;
grant select on public.admin_inventory to authenticated;

create function public.guard_category_parent() returns trigger language plpgsql set search_path=pg_catalog,public,pg_temp as $$
begin
 if new.parent_id is null then return new; end if;
 perform pg_advisory_xact_lock(642243);
 if exists(
  with recursive ancestors(id) as (
   select new.parent_id union select c.parent_id from public.categories c join ancestors a on a.id=c.id where c.parent_id is not null
  ) select 1 from ancestors where id=new.id
 ) then raise exception 'Category parents cannot form a loop'; end if;
 return new;
end $$;
create trigger category_parent_loop before insert or update of parent_id on public.categories for each row execute function public.guard_category_parent();
revoke execute on function public.guard_category_parent() from public,anon,authenticated;


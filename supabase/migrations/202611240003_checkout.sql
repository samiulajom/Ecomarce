create function public.validate_address(a jsonb) returns boolean language sql immutable set search_path=pg_catalog,pg_temp as $$
 select coalesce(jsonb_typeof(a)='object' and
  char_length(btrim(a->>'name')) between 2 and 100 and (a->>'phone') ~ '^(\\+?88)?01[3-9][0-9]{8}$' and
  char_length(a->>'email')<=254 and (a->>'email') ~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$' and
  (a->>'division') in ('Dhaka','Chattogram','Rajshahi','Khulna','Barishal','Sylhet','Rangpur','Mymensingh') and
  char_length(btrim(a->>'district')) between 2 and 80 and char_length(btrim(a->>'upazila')) between 2 and 80 and
  char_length(btrim(a->>'area')) between 2 and 100 and char_length(btrim(a->>'full_address')) between 5 and 300 and
  coalesce(a->>'postal_code','') ~ '^([0-9]{4})?$',false)
$$;

alter table public.addresses add constraint valid_address check(public.validate_address(details));

create function public.calculate_checkout(lines jsonb, zone_id text, coupon_code text, customer text)
returns jsonb language plpgsql stable security definer set search_path=pg_catalog,public,pg_temp as $$
declare
 line record; z public.delivery_zones%rowtype; c public.coupons%rowtype;
 row_total numeric := 0; subtotal numeric := 0; eligible numeric := 0; shipping numeric := 0; discount numeric := 0;
 calculated jsonb := '[]';
begin
 if jsonb_typeof(lines) is distinct from 'array' then raise exception 'Invalid cart'; end if;
 if jsonb_array_length(lines) not between 1 and 50 then raise exception 'Cart must contain 1 to 50 lines'; end if;
 if exists(select 1 from jsonb_array_elements(lines) x where jsonb_typeof(x)<>'object'
  or jsonb_typeof(x->'quantity') is distinct from 'number' or coalesce(x->>'quantity','') !~ '^[1-9][0-9]?$'
  or coalesce(x->>'product_id','') !~* '^[a-f0-9]{8}(-[a-f0-9]{4}){3}-[a-f0-9]{12}$'
  or coalesce(x->>'variant_id','') !~* '^([a-f0-9]{8}(-[a-f0-9]{4}){3}-[a-f0-9]{12})?$')
 then raise exception 'Invalid cart item'; end if;
 select * into z from public.delivery_zones where id=zone_id and active;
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
   coalesce(v.price,p.current_price) price, p.category_id, i.id inv, i.stock, r.quantity
  from requested r left join public.catalog_products p on p.id=r.pid
  left join public.product_variants v on v.product_id=r.pid and v.id=r.vid and v.active
  left join public.inventory i on i.product_id=r.pid and i.variant_id is not distinct from r.vid
  where not (r.vid is null and coalesce(jsonb_array_length(p.variants),0)>0)
    and (r.vid is null or v.id is not null)
  order by i.id
 loop
  if line.pid is null or line.inv is null then raise exception 'A product is unavailable'; end if;
  if line.quantity>99 or line.quantity>line.stock then raise exception 'Insufficient stock for %',line.name; end if;
  row_total:=line.price*line.quantity; subtotal:=subtotal+row_total;
  if (cardinality(c.product_ids)=0 and cardinality(c.category_ids)=0)
   or line.pid=any(c.product_ids) or exists(
    with recursive ancestors(id) as (
     select line.category_id::uuid union select cat.parent_id from public.categories cat join ancestors a on cat.id=a.id where cat.parent_id is not null
    ) select 1 from ancestors where id=any(c.category_ids)
   ) then eligible:=eligible+row_total; end if;
  calculated:=calculated||jsonb_build_object('product_id',line.pid,'variant_id',line.vid,'inventory_id',line.inv,'name',line.name,'sku',line.sku,'price',line.price,'quantity',line.quantity);
 end loop;
 if jsonb_array_length(calculated)<>(select count(*) from (select distinct (x->>'product_id')::uuid,nullif(x->>'variant_id','')::uuid from jsonb_array_elements(lines) x) q)
 then raise exception 'Please select an available product variant'; end if;
 if z.free_threshold is null or subtotal<z.free_threshold then shipping:=z.fee; end if;
 if c.id is not null then
  if subtotal<c.minimum then raise exception 'Coupon minimum order is % BDT',c.minimum; end if;
  if eligible=0 then raise exception 'Coupon does not apply to these products'; end if;
  if c.kind='delivery' then shipping:=greatest(0,shipping-coalesce(c.max_discount,shipping));
  else
   discount:=round(least(eligible,coalesce(c.max_discount,eligible),case when c.kind='percent' then eligible*c.amount/100 else c.amount end),2);
  end if;
 end if;
 return jsonb_build_object('subtotal',subtotal,'shipping',shipping,'discount',discount,'total',subtotal-discount+shipping,'items',calculated,'coupon_id',c.id);
end $$;

create function public.checkout_quote(lines jsonb,zone_id text,coupon_code text,phone text default null)
returns jsonb language sql stable security definer set search_path=pg_catalog,public,pg_temp as $$
 select public.calculate_checkout(lines,zone_id,coupon_code,right(regexp_replace(phone,'[^0-9]','','g'),11)) - 'items' - 'coupon_id'
$$;

create function public.place_order(lines jsonb, address jsonb, zone_id text, method text, coupon_code text, request_key uuid)
returns jsonb language plpgsql security definer set search_path=pg_catalog,public,pg_temp as $$
declare
 uid uuid:=auth.uid(); customer text; totals jsonb; item jsonb; o public.orders%rowtype;
 body jsonb:=jsonb_build_array(lines,address,zone_id,method,coalesce(upper(btrim(coupon_code)),''));
 configured jsonb;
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
 if (lower(btrim(address->>'district'))='dhaka' and zone_id not in ('dhaka','express')) or
    (lower(btrim(address->>'district'))<>'dhaka' and zone_id<>'outside') then raise exception 'Delivery method does not match district'; end if;
 select value->'payments' into configured from public.site_settings where id='storefront';
 if method is null or method not in ('cod','bkash','nagad','sslcommerz') or not coalesce(configured ? method,false)
 then raise exception 'Payment method unavailable'; end if;
 customer:=right(regexp_replace(address->>'phone','[^0-9]','','g'),11);
 if nullif(btrim(coupon_code),'') is not null then
  perform 1 from public.coupons where code=upper(btrim(coupon_code)) for update;
 end if;
 totals:=public.calculate_checkout(lines,zone_id,coupon_code,customer);
  if method<>'cod' and ((totals->>'total')::numeric not between 10 and 500000 or char_length(address->>'email')>50)
 then raise exception 'Online payment requires a total between 10 and 500,000 BDT and an email up to 50 characters'; end if;
 insert into public.orders(user_id,request_id,request_body,address,delivery_zone,payment_method,subtotal,discount,shipping,total)
 values(uid,request_key,body,address,zone_id,method,(totals->>'subtotal')::numeric,(totals->>'discount')::numeric,(totals->>'shipping')::numeric,(totals->>'total')::numeric)
 returning * into o;
 for item in select value from jsonb_array_elements(totals->'items') loop
  update public.inventory set stock=stock-(item->>'quantity')::int,reserved_stock=reserved_stock+(item->>'quantity')::int,updated_at=now()
   where id=(item->>'inventory_id')::uuid and stock>=(item->>'quantity')::int;
  if not found then raise exception 'Stock changed. Please try again'; end if;
  insert into public.inventory_transactions(inventory_id,order_id,change,reason) values((item->>'inventory_id')::uuid,o.id,-(item->>'quantity')::int,'Order placed');
  insert into public.order_items(order_id,product_id,variant_id,name,sku,price,quantity)
   values(o.id,(item->>'product_id')::uuid,(item->>'variant_id')::uuid,item->>'name',item->>'sku',(item->>'price')::numeric,(item->>'quantity')::int);
 end loop;
 if totals->>'coupon_id' is not null then
  insert into public.coupon_usages(coupon_id,order_id,customer_key,user_id) values((totals->>'coupon_id')::uuid,o.id,customer,uid);
 end if;
 insert into public.payments(order_id,provider,amount) values(o.id,method,o.total);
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

create function public.track_order(order_number text, code uuid default null)
returns jsonb language sql stable security definer set search_path=pg_catalog,public,pg_temp as $$
 select jsonb_build_object('number',o.number,'status',o.status,'created_at',o.created_at,'payment_method',o.payment_method,
  'payment_status',(select p.status from public.payments p where p.order_id=o.id),'total',o.total,
  'history',(select coalesce(jsonb_agg(jsonb_build_object('status',s.status,'created_at',s.created_at) order by s.created_at,s.id),'[]') from public.order_status_history s where s.order_id=o.id))
 from public.orders o where o.number=upper(btrim(order_number)) and (o.tracking_code=code or o.user_id=auth.uid())
$$;

revoke execute on function public.calculate_checkout(jsonb,text,text,text),public.checkout_quote(jsonb,text,text,text),
 public.place_order(jsonb,jsonb,text,text,text,uuid),public.track_order(text,uuid) from public,anon,authenticated;
grant execute on function public.checkout_quote(jsonb,text,text,text),public.place_order(jsonb,jsonb,text,text,text,uuid),public.track_order(text,uuid) to anon,authenticated;


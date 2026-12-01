create function public.mutate_cart(action text, body jsonb default '[]', token uuid default null)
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
    into available from public.catalog_products p where id=pid;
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

create function public.transition_order(oid uuid,next_state public.order_state,expire_unpaid boolean default false)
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
  if p.status<>'paid' then raise exception 'There is no collected payment to refund'; end if;
  if not public.is_admin() and coalesce(auth.role(),'')<>'service_role' then raise exception 'Administrator access required for refund reconciliation'; end if;
  update public.payments set status='refunded' where id=p.id;
 end if;
 if next_state in ('Cancelled','Shipped','Returned') then
  for item in select i.id,oi.quantity from public.order_items oi join public.inventory i on i.product_id=oi.product_id and i.variant_id is not distinct from oi.variant_id
   where oi.order_id=oid order by i.id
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

create function public.record_gateway_payment(oid uuid,verified_id text,verified_amount numeric)
returns void language plpgsql security definer set search_path=pg_catalog,public,pg_temp as $$
declare o public.orders%rowtype;
begin
 select * into strict o from public.orders where id=oid for update;
 if o.payment_method='cod' or o.total<>verified_amount or length(verified_id) not between 5 and 120 then raise exception 'Payment verification mismatch'; end if;
 if exists(select 1 from public.payments where order_id=oid and external_id=verified_id and status in ('paid','refunded')) then return; end if;
 update public.payments set status='paid',external_id=verified_id where order_id=oid and status in ('pending','failed') and amount=verified_amount;
 if not found then raise exception 'Payment cannot be reconciled'; end if;
 if o.status='Pending' then perform public.transition_order(oid,'Confirmed'); end if;
 if o.status='Cancelled' and o.user_id is not null then
  insert into public.notifications(user_id,title,body) values(o.user_id,o.number||' · Late payment','Payment arrived after cancellation. Contact support for a refund.');
 end if;
end $$;

create function public.submit_review(pid uuid,stars smallint,note text,attachments text[] default '{}')
returns void language plpgsql security definer set search_path=pg_catalog,public,pg_temp as $$
declare uid uuid:=auth.uid();
begin
 if uid is null or not public.is_customer_active() then raise exception 'Sign in to submit a review'; end if;
 if not exists(select 1 from public.orders o join public.order_items oi on oi.order_id=o.id where o.user_id=uid and o.status='Delivered' and oi.product_id=pid)
 then raise exception 'Reviews are available after delivery'; end if;
 if exists(select 1 from unnest(attachments) v where split_part(v,'/',1)<>uid::text or not exists(select 1 from storage.objects s where s.bucket_id='review-images' and s.name=v))
 then raise exception 'Invalid review image'; end if;
 insert into public.reviews(user_id,product_id,name,rating,comment,images)
 values(uid,pid,coalesce((select nullif(split_part(btrim(name),' ',1),'') from public.profiles where id=uid),'Customer'),stars,btrim(note),coalesce(attachments,'{}'))
 on conflict(user_id,product_id) do update set rating=excluded.rating,comment=excluded.comment,images=excluded.images,status='Pending';
end $$;

create function public.mark_notifications_read() returns void language sql security definer set search_path=pg_catalog,public,pg_temp as $$
 update public.notifications set read_at=now() where user_id=auth.uid() and read_at is null
$$;
create function public.subscribe_newsletter(address text) returns void language plpgsql security definer set search_path=pg_catalog,public,pg_temp as $$
begin
 address:=lower(btrim(address));
 if address is null or char_length(address)>254 or address !~ '^[^[:space:]@]+@[^[:space:]@]+[.][^[:space:]@]+$' then raise exception 'Invalid email'; end if;
 insert into public.newsletter_subscribers(email) values(address) on conflict(email) do nothing;
end $$;
create function public.send_contact(sender text,address text,body text) returns void language plpgsql security definer set search_path=pg_catalog,public,pg_temp as $$
begin
 if coalesce(char_length(btrim(sender)),0) not between 2 and 100 or coalesce(char_length(btrim(body)),0) not between 10 and 3000
 or address is null or char_length(address)>254 or address !~ '^[^[:space:]@]+@[^[:space:]@]+[.][^[:space:]@]+$' then raise exception 'Check your contact information'; end if;
 insert into public.contact_messages(name,email,message) values(btrim(sender),lower(btrim(address)),btrim(body));
end $$;

create function public.log_stock_change() returns trigger language plpgsql security definer set search_path=pg_catalog,public,pg_temp as $$
begin
 if tg_op='INSERT' then
  if new.stock>0 then insert into public.inventory_transactions(inventory_id,change,reason) values(new.id,new.stock,'Initial stock'); end if;
 elsif new.stock<>old.stock and new.reserved_stock=old.reserved_stock then
  insert into public.inventory_transactions(inventory_id,change,reason) values(new.id,new.stock-old.stock,'Stock adjustment');
 end if;
 return new;
end $$;
create trigger inventory_log after insert or update of stock on public.inventory for each row execute function public.log_stock_change();
revoke insert,update,delete on public.inventory from authenticated;
grant insert(product_id,variant_id,stock,low_stock_threshold),update(stock,low_stock_threshold,updated_at) on public.inventory to authenticated;

create function public.set_customer_active(pid uuid, enabled boolean) returns void language plpgsql security definer set search_path=pg_catalog,public,pg_temp as $$
begin
 if not public.is_admin() then raise exception 'Administrator access required'; end if;
 update public.profiles set active=enabled where id=pid and exists(select 1 from public.roles where user_id=pid and role='CUSTOMER');
end $$;
revoke execute on function public.mutate_cart(text,jsonb,uuid),public.transition_order(uuid,public.order_state,boolean),
 public.record_gateway_payment(uuid,text,numeric),public.submit_review(uuid,smallint,text,text[]),public.mark_notifications_read(),
 public.subscribe_newsletter(text),public.send_contact(text,text,text),public.log_stock_change(),public.set_customer_active(uuid,boolean) from public,anon,authenticated;
grant execute on function public.mutate_cart(text,jsonb,uuid),public.transition_order(uuid,public.order_state,boolean),
 public.submit_review(uuid,smallint,text,text[]),public.mark_notifications_read(),public.set_customer_active(uuid,boolean) to authenticated;
grant execute on function public.subscribe_newsletter(text),public.send_contact(text,text,text) to anon,authenticated;
grant execute on function public.transition_order(uuid,public.order_state,boolean),public.record_gateway_payment(uuid,text,numeric) to service_role;


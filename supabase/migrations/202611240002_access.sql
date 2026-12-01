create function public.is_staff() returns boolean stable language sql security definer set search_path=pg_catalog,public,pg_temp as $$
 select exists(select 1 from public.roles r join public.profiles p on p.id=r.user_id where r.user_id=auth.uid() and p.active and r.role in ('ADMIN','MANAGER'))
$$;
create function public.is_admin() returns boolean stable language sql security definer set search_path=pg_catalog,public,pg_temp as $$
 select exists(select 1 from public.roles r join public.profiles p on p.id=r.user_id where r.user_id=auth.uid() and p.active and r.role='ADMIN')
$$;
create function public.is_customer_active() returns boolean stable language sql security definer set search_path=pg_catalog,public,pg_temp as $$
 select exists(select 1 from public.profiles where id=auth.uid() and active)
$$;
create function public.sync_profile() returns trigger language plpgsql security definer set search_path=pg_catalog,public,pg_temp as $$
begin
 insert into public.profiles(id,name,email) values(new.id,left(coalesce(new.raw_user_meta_data->>'name',''),100),coalesce(new.email,''))
 on conflict(id) do update set email=excluded.email;
 insert into public.roles(user_id) values(new.id) on conflict do nothing;
 insert into public.carts(user_id) values(new.id) on conflict do nothing;
 insert into public.wishlists(user_id) values(new.id) on conflict do nothing;
 return new;
end $$;
create trigger on_auth_user_change after insert or update of email on auth.users for each row execute function public.sync_profile();

do $$
declare t text;
begin
 foreach t in array array['profiles','roles','categories','brands','products','product_images','product_variants','inventory','inventory_transactions','carts','cart_items','cart_merges','wishlists','wishlist_items','addresses','orders','order_items','order_status_history','payments','coupons','coupon_usages','reviews','banners','delivery_zones','notifications','site_settings','newsletter_subscribers','contact_messages'] loop
  execute format('alter table public.%I enable row level security',t);
  execute format('revoke all on public.%I from public, anon, authenticated',t);
 end loop;
 foreach t in array array['categories','brands','products','product_images','product_variants','inventory','coupons','reviews','banners','delivery_zones','notifications'] loop
  execute format('create policy staff_manage on public.%I for all to authenticated using ((select public.is_staff())) with check ((select public.is_staff()))', t);
  execute format('grant select, insert, update, delete on public.%I to authenticated',t);
 end loop;
 foreach t in array array['orders','order_items','order_status_history','payments','inventory_transactions','coupon_usages','newsletter_subscribers','contact_messages'] loop
  execute format('create policy staff_read on public.%I for select to authenticated using ((select public.is_staff()))',t);
  execute format('grant select on public.%I to authenticated',t);
 end loop;
end $$;

grant select on public.profiles,public.roles,public.carts,public.cart_items,public.wishlists,public.wishlist_items,public.addresses,public.site_settings to authenticated;
grant update(name,phone) on public.profiles to authenticated;
grant insert,delete on public.wishlist_items to authenticated;
grant insert,update,delete on public.addresses to authenticated;
grant insert,update on public.site_settings to authenticated;
grant select on public.categories,public.brands,public.banners,public.delivery_zones to anon;
create policy profile_read on public.profiles for select to authenticated using (id=(select auth.uid()) or (select public.is_staff()));
create policy profile_update on public.profiles for update to authenticated using (id=(select auth.uid()) and active) with check (id=(select auth.uid()) and active);
create policy role_read on public.roles for select to authenticated using (user_id=(select auth.uid()) or (select public.is_admin()));
create policy category_public on public.categories for select to anon,authenticated using(active);
create policy brand_public on public.brands for select to anon,authenticated using(active);
create policy banner_public on public.banners for select to anon,authenticated using(active and (starts_at is null or starts_at<=now()) and (ends_at is null or ends_at>now()));
create policy delivery_public on public.delivery_zones for select to anon,authenticated using(active);
create policy own_cart on public.carts for select to authenticated using(user_id=(select auth.uid()));
create policy own_cart_lines on public.cart_items for select to authenticated using(exists(select 1 from public.carts c where c.id=cart_id and c.user_id=(select auth.uid())));
create policy own_wishlist on public.wishlists for select to authenticated using(user_id=(select auth.uid()));
create policy own_wishlist_lines on public.wishlist_items for all to authenticated
 using(exists(select 1 from public.wishlists w where w.id=wishlist_id and w.user_id=(select auth.uid())))
 with check((select public.is_customer_active()) and exists(select 1 from public.wishlists w where w.id=wishlist_id and w.user_id=(select auth.uid())));
create policy own_addresses on public.addresses for all to authenticated using(user_id=(select auth.uid())) with check(user_id=(select auth.uid()) and (select public.is_customer_active()));
create policy own_orders on public.orders for select to authenticated using(user_id=(select auth.uid()));
create policy own_order_items on public.order_items for select to authenticated using(exists(select 1 from public.orders o where o.id=order_id and o.user_id=(select auth.uid())));
create policy own_order_history on public.order_status_history for select to authenticated using(exists(select 1 from public.orders o where o.id=order_id and o.user_id=(select auth.uid())));
create policy own_payments on public.payments for select to authenticated using(exists(select 1 from public.orders o where o.id=order_id and o.user_id=(select auth.uid())));
create policy own_reviews on public.reviews for select to authenticated using(user_id=(select auth.uid()));
create policy own_notifications on public.notifications for select to authenticated using(user_id=(select auth.uid()));
create policy staff_settings on public.site_settings for select to authenticated using((select public.is_staff()));
create policy admin_settings_insert on public.site_settings for insert to authenticated with check((select public.is_admin()));
create policy admin_settings_update on public.site_settings for update to authenticated using((select public.is_admin())) with check((select public.is_admin()));

create view public.catalog_products with (security_barrier=true) as
select p.id,p.name,p.slug,p.sku,p.category_id,p.brand_id,p.description,p.short_description,p.price,p.sale_price,p.unit,p.image,p.specifications,
 p.tags,p.featured,p.best_seller,p.new_arrival,p.flash_sale,p.seo_title,p.seo_description,p.created_at,
 case when v.available is null then coalesce(i.stock,0) else v.available end::int as stock,
 coalesce(r.rating,0) as rating, coalesce(r.review_count,0)::int as review_count, coalesce(o.sold,0)::int as sold,
 coalesce(v.variants,'[]'::jsonb) as variants, coalesce(g.images,'[]'::jsonb) as images,
 coalesce(p.sale_price,p.price) as current_price,
 case when p.sale_price is null then 0 else round((p.price-p.sale_price)/p.price*100)::int end as discount,
 concat_ws(' ',p.name,p.sku,b.name,c.name,array_to_string(p.tags,' '),v.skus) as search_text
from public.products p
left join public.categories c on c.id=p.category_id
left join public.brands b on b.id=p.brand_id
left join public.inventory i on i.product_id=p.id and i.variant_id is null
left join lateral (
 select sum(coalesce(iv.stock,0)) as available, string_agg(pv.sku,' ') as skus,
  jsonb_agg(jsonb_build_object('id',pv.id,'name',pv.name,'sku',pv.sku,'price',pv.price,'stock',coalesce(iv.stock,0)) order by pv.created_at,pv.id) as variants
 from public.product_variants pv left join public.inventory iv on iv.variant_id=pv.id where pv.product_id=p.id and pv.active
) v on true
left join lateral (select jsonb_agg(pi.url order by pi.sort_order,pi.id) as images from public.product_images pi where pi.product_id=p.id) g on true
left join lateral (select round(avg(rr.rating),1) as rating,count(*) as review_count from public.reviews rr where rr.product_id=p.id and rr.status='Approved') r on true
left join lateral (select sum(oi.quantity) as sold from public.order_items oi join public.orders oo on oo.id=oi.order_id where oi.product_id=p.id and oo.status='Delivered') o on true
where p.active and (c.id is null or c.active) and (b.id is null or b.active);
create view public.catalog_reviews with (security_barrier=true) as
select r.id,r.product_id,r.name,r.rating,r.comment,r.images,r.created_at from public.reviews r join public.products p on p.id=r.product_id where r.status='Approved' and p.active;
create view public.storefront_settings with (security_barrier=true) as
select value->>'announcement' as announcement,value->'payments' as payments,value->>'flash_ends_at' as flash_ends_at from public.site_settings where id='storefront';
revoke all on public.catalog_products,public.catalog_reviews,public.storefront_settings from public,anon,authenticated;
grant select on public.catalog_products,public.catalog_reviews,public.storefront_settings to anon,authenticated;

insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types) values
 ('catalog','catalog',true,5242880,array['image/jpeg','image/png','image/webp','image/avif']),
 ('review-images','review-images',false,5242880,array['image/jpeg','image/png','image/webp','image/avif'])
 on conflict(id) do nothing;
create policy catalog_staff_objects on storage.objects for all to authenticated
 using(bucket_id='catalog' and (select public.is_staff())) with check(bucket_id='catalog' and (select public.is_staff()));
create policy buyer_image_insert on storage.objects for insert to authenticated
 with check(bucket_id='review-images' and (select public.is_customer_active()) and (storage.foldername(name))[1]=(select auth.uid())::text);
create policy review_image_read on storage.objects for select to anon,authenticated
 using(bucket_id='review-images' and ((storage.foldername(name))[1]=(select auth.uid())::text or (select public.is_staff()) or exists(select 1 from public.catalog_reviews where storage.objects.name=any(images))));
revoke execute on function public.sync_profile() from public,anon,authenticated;
revoke execute on function public.is_staff(),public.is_admin(),public.is_customer_active() from public;
grant execute on function public.is_staff(),public.is_admin(),public.is_customer_active() to anon,authenticated;


create function public.purchased_with(pid uuid,take_count int default 4)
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
 where candidate.stock>0 and exists(select 1 from public.catalog_products visible where visible.id=pid)
 order by co_purchase.frequency desc,candidate.sold desc,candidate.id limit greatest(1,least(coalesce(take_count,4),12))
$$;
revoke execute on function public.purchased_with(uuid,int) from public,anon,authenticated;
grant execute on function public.purchased_with(uuid,int) to anon,authenticated;

-- Publication is driven by staff moderation. Review authorship goes through submit_review.
revoke insert,update,delete on public.reviews from authenticated;
grant update(status) on public.reviews to authenticated;


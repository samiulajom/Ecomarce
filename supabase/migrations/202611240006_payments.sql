alter table public.payments add column paid_at timestamptz, add column risk_review boolean not null default false;
create table public.gateway_sessions (
 order_id uuid primary key references public.orders on delete cascade, lease_id uuid, lease_until timestamptz,
 gateway_url text, url_expires_at timestamptz, created_at timestamptz not null default now()
);
alter table public.gateway_sessions enable row level security;
revoke all on public.gateway_sessions from public,anon,authenticated;
grant select,update on public.gateway_sessions to service_role;
grant select on public.orders,public.payments to service_role;

create function public.gateway_prepare(order_number text,code uuid,lease uuid)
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
 return jsonb_build_object('id',o.id,'number',o.number,'total',o.total,'method',o.payment_method,'address',o.address);
end $$;

drop function public.record_gateway_payment(uuid,text,numeric);
create function public.record_gateway_payment(oid uuid,verified_id text,verified_amount numeric,risky boolean)
returns void language plpgsql security definer set search_path=pg_catalog,public,pg_temp as $$
declare o public.orders%rowtype;
begin
 select * into strict o from public.orders where id=oid for update;
 if o.payment_method='cod' or o.total<>verified_amount or coalesce(length(verified_id),0) not between 5 and 120 then raise exception 'Payment verification mismatch'; end if;
 if exists(select 1 from public.payments where order_id=oid and external_id=verified_id and status in ('paid','refunded')) then return; end if;
 update public.payments set status='paid',external_id=verified_id,paid_at=now(),risk_review=risky where order_id=oid and status in ('pending','failed') and amount=verified_amount;
 if not found then raise exception 'Payment cannot be reconciled'; end if;
 if o.status='Pending' and not risky then perform public.transition_order(oid,'Confirmed'); end if;
 if o.status='Cancelled' and o.user_id is not null then insert into public.notifications(user_id,title,body) values(o.user_id,o.number||' · Late payment','Payment arrived after cancellation. Contact support for a refund.'); end if;
end $$;

create function public.require_payment_review() returns trigger language plpgsql set search_path=pg_catalog,public,pg_temp as $$
begin
 if new.status='Confirmed' and old.status='Pending' and exists(select 1 from public.payments where order_id=new.id and risk_review) then raise exception 'Payment risk review must be cleared first'; end if;
 return new;
end $$;
create trigger payment_review_guard before update of status on public.orders for each row execute function public.require_payment_review();

create function public.approve_payment_review(oid uuid) returns void language plpgsql security definer set search_path=pg_catalog,public,pg_temp as $$
begin
 if not public.is_admin() then raise exception 'Administrator access required'; end if;
 perform 1 from public.orders where id=oid and status='Pending' for update;
 if not found then raise exception 'Order is not pending'; end if;
 update public.payments set risk_review=false where order_id=oid and status='paid' and risk_review;
 if not found then raise exception 'There is no flagged payment to review'; end if;
 perform public.transition_order(oid,'Confirmed');
end $$;

create function public.expire_unpaid_orders() returns integer language plpgsql security definer set search_path=pg_catalog,public,pg_temp as $$
declare oid uuid; processed int:=0;
begin
 if not pg_try_advisory_xact_lock(743218) then return 0; end if;
 for oid in select o.id from public.orders o join public.payments p on p.order_id=o.id
  where o.status='Pending' and o.payment_method<>'cod' and p.status in ('pending','failed') and o.created_at<=now()-interval '2 hours'
  order by o.created_at limit 100 for update of o skip locked
 loop
  perform public.transition_order(oid,'Cancelled',true);
  processed:=processed+1;
 end loop;
 return processed;
end $$;
revoke execute on function public.gateway_prepare(text,uuid,uuid),public.record_gateway_payment(uuid,text,numeric,boolean),
 public.require_payment_review(),public.approve_payment_review(uuid),public.expire_unpaid_orders() from public,anon,authenticated;
grant execute on function public.gateway_prepare(text,uuid,uuid),public.record_gateway_payment(uuid,text,numeric,boolean),
 public.expire_unpaid_orders() to service_role;
grant execute on function public.approve_payment_review(uuid) to authenticated;


create type public.app_role as enum ('CUSTOMER','ADMIN','MANAGER');
create type public.order_state as enum ('Pending','Confirmed','Processing','Packed','Shipped','Out for Delivery','Delivered','Cancelled','Returned','Refunded');
create type public.review_state as enum ('Pending','Approved','Rejected');
create type public.coupon_kind as enum ('percent','fixed','delivery');

create table public.profiles (
 id uuid primary key references auth.users on delete cascade, name text not null default '', email text not null,
 phone text not null default '', active boolean not null default true, created_at timestamptz not null default now()
);
create table public.roles (
 user_id uuid primary key references public.profiles on delete cascade, role public.app_role not null default 'CUSTOMER', created_at timestamptz not null default now()
);
create table public.categories (
 id uuid primary key default gen_random_uuid(), name text not null, slug text unique not null check(slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
 image text, description text, parent_id uuid references public.categories on delete set null,
 sort_order int not null default 0, active boolean not null default true,
 seo_title text, seo_description text, created_at timestamptz not null default now(), check(parent_id<>id)
);
create table public.brands (
 id uuid primary key default gen_random_uuid(), name text not null, slug text unique not null, image text,
 active boolean not null default true, created_at timestamptz not null default now()
);
create table public.products (
 id uuid primary key default gen_random_uuid(), name text not null, slug text unique not null check(slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
 sku text unique not null, category_id uuid references public.categories on delete set null, brand_id uuid references public.brands on delete set null,
 description text not null default '', short_description text not null default '',
 price numeric(12,2) not null check(price>0), sale_price numeric(12,2) check(sale_price>0 and sale_price<price),
 cost_price numeric(12,2) not null default 0 check(cost_price>=0), weight numeric(10,2) check(weight>=0),
 unit text not null default '', image text not null default '', specifications jsonb not null default '{}',
 tags text[] not null default '{}', featured boolean not null default false, best_seller boolean not null default false,
 new_arrival boolean not null default false, flash_sale boolean not null default false, active boolean not null default true,
 seo_title text, seo_description text, created_at timestamptz not null default now()
);
create table public.product_images (
 id uuid primary key default gen_random_uuid(), product_id uuid not null references public.products on delete cascade,
 url text not null, sort_order int not null default 0, created_at timestamptz not null default now(), unique(product_id,url)
);
create table public.product_variants (
 id uuid primary key default gen_random_uuid(), product_id uuid not null references public.products on delete cascade,
 name text not null, sku text unique not null, price numeric(12,2) not null check(price>0), active boolean not null default true,
 created_at timestamptz not null default now(), unique(product_id,id)
);
create table public.inventory (
 id uuid primary key default gen_random_uuid(), product_id uuid not null references public.products on delete cascade,
 variant_id uuid, stock int not null default 0 check(stock>=0), reserved_stock int not null default 0 check(reserved_stock>=0),
 low_stock_threshold int not null default 5 check(low_stock_threshold>=0),
 created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
 foreign key(product_id,variant_id) references public.product_variants(product_id,id) on delete cascade,
 unique nulls not distinct(product_id,variant_id)
);
create table public.carts (
 id uuid primary key default gen_random_uuid(), user_id uuid not null unique references public.profiles on delete cascade,
 created_at timestamptz not null default now()
);
create table public.cart_items (
 id uuid primary key default gen_random_uuid(), cart_id uuid not null references public.carts on delete cascade,
 product_id uuid not null references public.products on delete cascade, variant_id uuid, quantity int not null check(quantity between 1 and 99),
 created_at timestamptz not null default now(), unique nulls not distinct(cart_id,product_id,variant_id),
 foreign key(product_id,variant_id) references public.product_variants(product_id,id) on delete cascade
);
create table public.cart_merges (
 cart_id uuid references public.carts on delete cascade, token uuid not null, created_at timestamptz not null default now(), primary key(cart_id,token)
);
create table public.wishlists (
 id uuid primary key default gen_random_uuid(), user_id uuid not null unique references public.profiles on delete cascade,
 created_at timestamptz not null default now()
);
create table public.wishlist_items (
 id uuid primary key default gen_random_uuid(), wishlist_id uuid not null references public.wishlists on delete cascade,
 product_id uuid not null references public.products on delete cascade,
 created_at timestamptz not null default now(), unique(wishlist_id,product_id)
);
create table public.addresses (
 id uuid primary key default gen_random_uuid(), user_id uuid not null references public.profiles on delete cascade,
 details jsonb not null, created_at timestamptz not null default now()
);
create table public.delivery_zones (
 id text primary key, label text not null, fee numeric(12,2) not null check(fee>=0), estimate text not null,
 free_threshold numeric(12,2) check(free_threshold>=0), active boolean not null default true, created_at timestamptz not null default now()
);
insert into public.delivery_zones (id,label,fee,estimate,free_threshold) values
 ('dhaka','Inside Dhaka',60,'1–2 business days',2000),('outside','Outside Dhaka',120,'2–4 business days',null),('express','Express',150,'Same day where available',null);
create table public.coupons (
 id uuid primary key default gen_random_uuid(), code text unique not null check(code ~ '^[A-Z0-9-]{3,32}$'),
 kind public.coupon_kind not null, amount numeric(12,2) not null check(amount>=0 and (kind<>'percent' or amount<=100)),
 minimum numeric(12,2) not null default 0 check(minimum>=0), max_discount numeric(12,2) check(max_discount>=0),
 expires_at timestamptz, usage_limit int check(usage_limit>0), per_user_limit int check(per_user_limit>0),
 product_ids uuid[] not null default '{}', category_ids uuid[] not null default '{}',
 active boolean not null default true, created_at timestamptz not null default now()
);
create sequence public.order_number_seq;
create table public.orders (
 id uuid primary key default gen_random_uuid(), number text unique not null default
 ('DH-'||to_char(now() at time zone 'Asia/Dhaka','YYYY')||'-'||lpad(nextval('public.order_number_seq')::text,6,'0')),
 user_id uuid references public.profiles on delete set null, tracking_code uuid unique not null default gen_random_uuid(),
 request_id uuid unique not null, request_body jsonb not null,
 address jsonb not null, delivery_zone text not null references public.delivery_zones, payment_method text not null
 check(payment_method in ('cod','bkash','nagad','sslcommerz')), status public.order_state not null default 'Pending',
 subtotal numeric(12,2) not null check(subtotal>=0), discount numeric(12,2) not null check(discount>=0),
 shipping numeric(12,2) not null check(shipping>=0), total numeric(12,2) not null check(total=subtotal-discount+shipping and total>=0),
 created_at timestamptz not null default now()
);
create table public.order_items (
 id uuid primary key default gen_random_uuid(), order_id uuid not null references public.orders on delete cascade,
 product_id uuid references public.products on delete set null, variant_id uuid references public.product_variants on delete set null,
 name text not null, sku text not null, price numeric(12,2) not null, quantity int not null check(quantity between 1 and 99),
 created_at timestamptz not null default now()
);
create table public.order_status_history (
 id uuid primary key default gen_random_uuid(), order_id uuid not null references public.orders on delete cascade,
 status public.order_state not null, created_at timestamptz not null default now()
);
create table public.inventory_transactions (
 id uuid primary key default gen_random_uuid(), inventory_id uuid references public.inventory on delete set null,
 order_id uuid references public.orders on delete set null, change int not null, reason text not null, created_at timestamptz not null default now()
);
create table public.payments (
 id uuid primary key default gen_random_uuid(), order_id uuid unique not null references public.orders on delete cascade,
 provider text not null, status text not null default 'pending' check(status in ('pending','paid','failed','refunded')),
 amount numeric(12,2) not null check(amount>=0), external_id text unique, created_at timestamptz not null default now()
);
create table public.coupon_usages (
 id uuid primary key default gen_random_uuid(), coupon_id uuid not null references public.coupons, order_id uuid unique not null references public.orders on delete cascade,
 customer_key text not null, user_id uuid references public.profiles on delete set null, created_at timestamptz not null default now()
);
create table public.reviews (
 id uuid primary key default gen_random_uuid(), user_id uuid references public.profiles on delete set null,
 product_id uuid not null references public.products on delete cascade, name text not null,
 rating smallint not null check(rating between 1 and 5), comment text not null check(char_length(comment) between 5 and 2000),
 images text[] not null default '{}' check(cardinality(images)<=3), status public.review_state not null default 'Pending',
 created_at timestamptz not null default now(), unique(user_id,product_id)
);
create table public.banners (
 id uuid primary key default gen_random_uuid(), title text not null, subtitle text not null, cta text not null,
 url text not null default '/shop', desktop_image text not null, mobile_image text, starts_at timestamptz, ends_at timestamptz,
 active boolean not null default true, sort_order int not null default 0, created_at timestamptz not null default now(),
 check(ends_at is null or starts_at is null or ends_at>starts_at)
);
create table public.notifications (
 id uuid primary key default gen_random_uuid(), user_id uuid not null references public.profiles on delete cascade,
 title text not null, body text not null, read_at timestamptz, created_at timestamptz not null default now()
);
create table public.site_settings (
 id text primary key, value jsonb not null, created_at timestamptz not null default now()
);
insert into public.site_settings values ('storefront','{"announcement":"Free delivery in Dhaka on orders over ৳2,000","payments":["cod"]}',now());
create table public.newsletter_subscribers (
 id uuid primary key default gen_random_uuid(), email text unique not null, created_at timestamptz not null default now()
);
create table public.contact_messages (
 id uuid primary key default gen_random_uuid(), email text not null, name text not null, message text not null,
 created_at timestamptz not null default now()
);
create index orders_user_created on public.orders(user_id,created_at desc);
create index orders_status_created on public.orders(status,created_at desc);
create index order_items_order on public.order_items(order_id);
create index order_items_product on public.order_items(product_id);
create index order_history_order_created on public.order_status_history(order_id,created_at);
create index product_category on public.products(category_id);
create index product_brand on public.products(brand_id);
create index reviews_product_status on public.reviews(product_id,status);
create index coupon_usage_customer on public.coupon_usages(coupon_id,customer_key);
create index coupon_usage_user on public.coupon_usages(coupon_id,user_id);
create index notifications_user_created on public.notifications(user_id,created_at desc);
create index addresses_user on public.addresses(user_id);


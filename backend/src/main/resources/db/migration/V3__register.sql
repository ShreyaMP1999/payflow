alter table users add column cashier boolean not null default false;

create table receipts (
  sale_key varchar(64) primary key,
  cashier_id bigint not null references users(id),
  created varchar(40) not null,
  discount integer not null,
  total integer not null,
  refunded boolean not null default false
);
create index cashier_history on receipts(cashier_id, created desc);
create table receipt_lines (
  sale_key varchar(64) references receipts(sale_key),
  product_id bigint references products(id),
  name varchar(255) not null,
  quantity integer not null,
  price_cents integer not null,
  primary key (sale_key, product_id)
);

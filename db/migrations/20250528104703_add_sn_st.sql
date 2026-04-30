-- migrate:up

alter table stock_transfers
add column serial_number integer;

update stock_transfers
set serial_number = subquery.row_num
from (
    select id, row_number() over (order by created_at) as row_num
    from stock_transfers
) as subquery
where stock_transfers.id = subquery.id;

alter table stock_transfers
alter column serial_number set not null;

alter table stock_transfers
add constraint uk_stock_transfers_serial_number unique (serial_number);

-- migrate:down


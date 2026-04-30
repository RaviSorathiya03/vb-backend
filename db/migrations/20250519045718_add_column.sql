-- migrate:up

alter table inventories
add column remark text;

alter table parties
drop column account_balance;

-- migrate:down


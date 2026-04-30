-- migrate:up


alter table parties drop CONSTRAINT cc_parties_type;

update parties set type = 'customer' where type = 'party';

alter table parties add CONSTRAINT cc_parties_type CHECK (type in ('customer', 'supplier', 'store'));

alter table parties alter column type set default 'customer';



-- migrate:down


-- migrate:up


drop trigger handle_inventory_transactions_insert_trigger on inventory_transactions;

drop function handle_inventory_transactions_insert();

-- migrate:down


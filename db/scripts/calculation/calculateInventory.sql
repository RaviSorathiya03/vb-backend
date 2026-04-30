insert into inventories (store_id, product_id, stock)
select s.id, p.id, 0
from stores s
LEFT JOIN products p ON TRUE
ON CONFLICT DO NOTHING;



update inventories i
set stock = (
  select
    COALESCE(sum(
      case when t.type in ('sale', 'purchase_return', 'stock_send') then -ti.quantity else ti.quantity end
    ), 0)
  from transaction_items ti
  left join transactions t on t.id = ti.transaction_id
  where t.type in ('sale', 'sale_return','purchase','purchase_return', 'stock_receive','stock_send')
  and ti.product_id = i.product_id
  and t.store_id = i.store_id
) + (
  select
  COALESCE(sum(
    case when it.type = 'in' then it.quantity else -it.quantity end
  ), 0)
  from inventory_transactions it
  where it.product_id = i.product_id
  and it.store_id = i.store_id
) + (
  select
  COALESCE(sum(pc.quantity), 0)
  from product_conversions pc
  where pc.product_id = i.product_id
  and pc.store_id = i.store_id
) - (
  select COALESCE(sum(pci.quantity * pc.quantity), 0)
  from product_conversions pc
  left join product_conversion_items pci on pci.product_conversion_id = pc.id
  where pci.product_id = i.product_id
  and pc.store_id = i.store_id
);


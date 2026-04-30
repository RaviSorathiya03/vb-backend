-- migrate:up





CREATE FUNCTION public.handle_barcode_insert() RETURNS trigger
    LANGUAGE plpgsql
    AS $$
BEGIN
    NEW.serial_number := (SELECT COALESCE(max(serial_number), 0) + 1 FROM barcodes);
    NEW.code := lpad(NEW.serial_number::text, 6, '0');
    RETURN NEW;
END;
$$;


CREATE FUNCTION public.handle_inventory_transactions_insert() RETURNS trigger
    LANGUAGE plpgsql
    AS $$
declare
  current_stock numeric(12, 2);
begin
  select stock into current_stock from inventories where store_id = new.store_id and product_id = new.product_id;

  current_stock := coalesce(current_stock, 0);
  new.before_stock = current_stock;


  if new.type = 'in' then
    INSERT INTO inventories (store_id, product_id, stock)
    VALUES (new.store_id, new.product_id, new.quantity)
    ON CONFLICT (store_id, product_id) DO UPDATE
    SET stock = current_stock + new.quantity;
    new.after_stock = current_stock + new.quantity;
  elsif new.type = 'out' then
    if current_stock < new.quantity then
      raise exception 'Not enough stock available. Current: %, Requested: %', current_stock, new.quantity;
    end if;
    UPDATE inventories
    SET stock = current_stock - new.quantity
    WHERE store_id = new.store_id AND product_id = new.product_id;
    new.after_stock = current_stock - new.quantity;
  end if;

  return new;
end;
$$;


CREATE FUNCTION public.handle_store_insert() RETURNS trigger
    LANGUAGE plpgsql
    AS $$
BEGIN
    INSERT INTO parties (
        store_id,
        type,
        associated_store_id
    )
    SELECT
        id as store_id,
        'store',
        NEW.id as associated_store_id
    FROM stores
    WHERE id != NEW.id;

    INSERT INTO parties (
        store_id,
        type,
        associated_store_id
    )
    SELECT
        NEW.id as store_id,
        'store',
        id as associated_store_id
    FROM stores
    WHERE id != NEW.id;

    RETURN NEW;

END;
$$;


CREATE FUNCTION public.update_user_permissions_in_session() RETURNS trigger
    LANGUAGE plpgsql
    AS $$
begin
  update sessions set
    permissions = (
      select array_agg(
        jsonb_build_object('store_id', store_id, 'permissions', permissions)
      )
      from user_permissions
      where
        user_id = new.user_id
    )
  where
    user_id = new.user_id and is_deleted = false and expires_at > now();

  return new;
end;
$$;


SET default_tablespace = '';

SET default_table_access_method = heap;

CREATE TABLE public.account_transactions (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    serial_number integer NOT NULL,
    account_id uuid NOT NULL,
    type character varying(100) NOT NULL,
    category character varying(100) NOT NULL,
    amount numeric(12,2) NOT NULL,
    description text,
    created_at timestamp with time zone DEFAULT CURRENT_TIMESTAMP,
    created_by uuid,
    meta jsonb,
    date timestamp with time zone DEFAULT now() NOT NULL,
    associated_party_id uuid,
    CONSTRAINT cc_store_account_transactions_category CHECK (((category)::text = ANY (ARRAY[('party_payment'::character varying)::text, ('store_payment'::character varying)::text, ('expense'::character varying)::text, ('other'::character varying)::text]))),
    CONSTRAINT cc_store_account_transactions_type CHECK (((type)::text = ANY (ARRAY[('debit'::character varying)::text, ('credit'::character varying)::text])))
);



CREATE TABLE public.accounts (
    store_id uuid NOT NULL,
    name character varying(255) NOT NULL,
    account_number character varying(50),
    ifsc_code character varying(50),
    bank character varying(255),
    description text,
    created_by uuid,
    updated_by uuid,
    created_at timestamp with time zone DEFAULT CURRENT_TIMESTAMP,
    updated_at timestamp with time zone DEFAULT CURRENT_TIMESTAMP,
    branch character varying(255),
    upi_id character varying(255),
    holder_name character varying(255),
    type character varying(100),
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    opening_balance numeric(12,2) DEFAULT 0 NOT NULL,
    balance numeric(12,2) DEFAULT 0 NOT NULL
);


CREATE TABLE public.barcodes (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    serial_number integer NOT NULL,
    code character varying(10) NOT NULL,
    product_id uuid NOT NULL,
    quantity numeric(12,2) DEFAULT 0 NOT NULL,
    created_at timestamp with time zone DEFAULT now(),
    updated_at timestamp with time zone DEFAULT now(),
    created_by uuid NOT NULL,
    updated_by uuid NOT NULL
);



CREATE TABLE public.inventories (
    store_id uuid NOT NULL,
    product_id uuid NOT NULL,
    stock numeric(12,2) DEFAULT 0 NOT NULL,
    created_by uuid,
    updated_by uuid,
    created_at timestamp with time zone DEFAULT CURRENT_TIMESTAMP,
    updated_at timestamp with time zone DEFAULT CURRENT_TIMESTAMP,
    min_stock numeric(12,2) DEFAULT 0 NOT NULL,
    location character varying(255),
    CONSTRAINT cc_inventories_stock CHECK ((stock >= (0)::numeric))
);


CREATE TABLE public.inventory_transactions (
    type character varying(20) NOT NULL,
    quantity numeric(12,2) DEFAULT 0 NOT NULL,
    before_stock numeric(12,2) DEFAULT 0 NOT NULL,
    after_stock numeric(12,2) DEFAULT 0 NOT NULL,
    created_at timestamp with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    created_by uuid,
    remark text,
    store_id uuid NOT NULL,
    product_id uuid NOT NULL,
    id uuid DEFAULT gen_random_uuid(),
    CONSTRAINT cc_inventory_transactions_type CHECK (((type)::text = ANY (ARRAY[('in'::character varying)::text, ('out'::character varying)::text])))
);


CREATE TABLE public.merge_transactions (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    party_id uuid NOT NULL,
    transaction_ids uuid[] NOT NULL,
    products jsonb[] NOT NULL,
    total numeric(10,2) NOT NULL,
    cash_discount numeric(10,2) DEFAULT 0 NOT NULL,
    tax numeric(10,2) DEFAULT 0 NOT NULL,
    grand_total numeric(10,2) NOT NULL,
    created_at timestamp with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    updated_at timestamp with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL
);


CREATE TABLE public.meta (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    key character varying(255) NOT NULL,
    value jsonb DEFAULT '{}'::jsonb NOT NULL,
    created_at timestamp with time zone DEFAULT CURRENT_TIMESTAMP,
    updated_at timestamp with time zone DEFAULT CURRENT_TIMESTAMP
);


CREATE TABLE public.notes (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    store_id uuid NOT NULL,
    party_id uuid,
    title text NOT NULL,
    content text,
    created_by uuid,
    updated_by uuid,
    created_at timestamp with time zone DEFAULT now(),
    updated_at timestamp with time zone DEFAULT now()
);


CREATE TABLE public.parties (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    store_id uuid NOT NULL,
    name character varying(255),
    phone_number character varying(255),
    address text,
    meta jsonb,
    created_at timestamp with time zone DEFAULT CURRENT_TIMESTAMP,
    updated_at timestamp with time zone DEFAULT CURRENT_TIMESTAMP,
    discount numeric(5,2) DEFAULT 0 NOT NULL,
    created_by uuid,
    updated_by uuid,
    opening_balance numeric(12,2) DEFAULT 0 NOT NULL,
    account_balance numeric(12,2) DEFAULT 0 NOT NULL,
    type character varying(50) DEFAULT 'party'::character varying NOT NULL,
    associated_store_id uuid,
    balance numeric(12,2) DEFAULT 0 NOT NULL,
    CONSTRAINT cc_parties_name CHECK ((((type)::text = 'store'::text) OR (name IS NOT NULL))),
    CONSTRAINT cc_parties_phone_number CHECK ((((type)::text = 'store'::text) OR (phone_number IS NOT NULL))),
    CONSTRAINT cc_parties_type CHECK (((type)::text = ANY (ARRAY[('party'::character varying)::text, ('store'::character varying)::text])))
);



CREATE TABLE public.party_categories (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    name character varying(255) NOT NULL,
    description text,
    created_at timestamp with time zone DEFAULT CURRENT_TIMESTAMP,
    updated_at timestamp with time zone DEFAULT CURRENT_TIMESTAMP
);


CREATE TABLE public.product_categories (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    name character varying(255) NOT NULL,
    description text,
    created_at timestamp with time zone DEFAULT CURRENT_TIMESTAMP,
    updated_at timestamp with time zone DEFAULT CURRENT_TIMESTAMP
);



CREATE TABLE public.product_conversion_items (
    product_conversion_id uuid NOT NULL,
    product_id uuid NOT NULL,
    quantity numeric(12,2) DEFAULT 0 NOT NULL,
    price numeric(12,2) DEFAULT 0 NOT NULL,
    total numeric(12,2) DEFAULT 0 NOT NULL,
    remark text
);



CREATE TABLE public.product_conversions (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    product_schema_id uuid NOT NULL,
    quantity integer DEFAULT 0 NOT NULL,
    remark text,
    created_by uuid NOT NULL,
    updated_by uuid NOT NULL,
    created_at timestamp with time zone DEFAULT CURRENT_TIMESTAMP,
    updated_at timestamp with time zone DEFAULT CURRENT_TIMESTAMP,
    product_id uuid NOT NULL,
    additional_charges jsonb DEFAULT '{}'::jsonb,
    description text
);


CREATE TABLE public.product_schema_items (
    product_schema_id uuid NOT NULL,
    product_id uuid NOT NULL,
    quantity numeric(12,2) DEFAULT 0 NOT NULL,
    remark text
);


CREATE TABLE public.product_schemas (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    product_id uuid NOT NULL,
    additional_charges jsonb[] DEFAULT '{}'::jsonb[] NOT NULL,
    description text,
    created_by uuid NOT NULL,
    updated_by uuid NOT NULL,
    created_at timestamp with time zone DEFAULT CURRENT_TIMESTAMP,
    updated_at timestamp with time zone DEFAULT CURRENT_TIMESTAMP,
    store_id uuid NOT NULL
);



CREATE TABLE public.products (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    name character varying(255) NOT NULL,
    code character varying(100) NOT NULL,
    purchase_price numeric(12,2) DEFAULT 0 NOT NULL,
    price numeric(12,2) DEFAULT 0 NOT NULL,
    description text,
    meta jsonb,
    created_at timestamp with time zone DEFAULT CURRENT_TIMESTAMP,
    updated_at timestamp with time zone DEFAULT CURRENT_TIMESTAMP,
    category_id uuid NOT NULL
);


CREATE TABLE public.quotation_items (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    quotation_id uuid NOT NULL,
    product_id uuid NOT NULL,
    quantity integer DEFAULT 0 NOT NULL,
    price numeric(12,2) DEFAULT 0 NOT NULL,
    discount numeric(5,2) DEFAULT 0 NOT NULL,
    total numeric(12,2) DEFAULT 0 NOT NULL,
    created_at timestamp with time zone DEFAULT now(),
    updated_at timestamp with time zone DEFAULT now(),
    remarks text
);


CREATE TABLE public.quotations (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    party_id uuid NOT NULL,
    total numeric(12,2) DEFAULT 0 NOT NULL,
    cash_discount numeric(12,2) DEFAULT 0 NOT NULL,
    tax numeric(5,2) DEFAULT 0 NOT NULL,
    grand_total numeric(12,2) DEFAULT 0 NOT NULL,
    remark text,
    created_at timestamp with time zone DEFAULT now(),
    updated_at timestamp with time zone DEFAULT now(),
    serial_number integer NOT NULL
);

CREATE SEQUENCE public.quotations_serial_number_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;

ALTER SEQUENCE public.quotations_serial_number_seq OWNED BY public.quotations.serial_number;



CREATE TABLE public.reminders (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    store_id uuid NOT NULL,
    party_id uuid,
    remind_at timestamp with time zone,
    title text NOT NULL,
    note text,
    created_by uuid,
    updated_by uuid,
    created_at timestamp with time zone DEFAULT now(),
    updated_at timestamp with time zone DEFAULT now()
);


CREATE TABLE public.sessions (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    user_id uuid NOT NULL,
    ip_address character varying(255) NOT NULL,
    user_agent character varying(255) NOT NULL,
    permissions jsonb[] DEFAULT '{}'::jsonb[] NOT NULL,
    is_deleted boolean DEFAULT false NOT NULL,
    created_at timestamp with time zone DEFAULT CURRENT_TIMESTAMP,
    expires_at timestamp with time zone,
    deleted_at timestamp with time zone
);


CREATE TABLE public.stock_transfers (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    sender_store_id uuid NOT NULL,
    receiver_store_id uuid NOT NULL,
    status character varying(100) NOT NULL,
    remark text,
    meta jsonb DEFAULT '{}'::jsonb NOT NULL,
    created_by uuid NOT NULL,
    updated_by uuid NOT NULL,
    created_at timestamp with time zone DEFAULT now(),
    updated_at timestamp with time zone DEFAULT now(),
    sale_transaction_id uuid,
    purchase_transaction_id uuid,
    requested_products jsonb[] DEFAULT '{}'::jsonb[],
    is_requested boolean DEFAULT false
);


CREATE TABLE public.stores (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    name character varying(255) NOT NULL,
    address text,
    meta jsonb,
    created_at timestamp with time zone DEFAULT CURRENT_TIMESTAMP,
    updated_at timestamp with time zone DEFAULT CURRENT_TIMESTAMP,
    phone_number character varying(15) NOT NULL,
    logo text,
    email text
);


CREATE TABLE public.tokens (
    token text NOT NULL,
    code text,
    created_at timestamp with time zone DEFAULT now(),
    expires_at timestamp with time zone,
    meta jsonb DEFAULT '{}'::jsonb NOT NULL
);


CREATE TABLE public.transaction_items (
    transaction_id uuid NOT NULL,
    product_id uuid NOT NULL,
    quantity numeric(12,2) DEFAULT 0 NOT NULL,
    price numeric(12,2) DEFAULT 0 NOT NULL,
    discount numeric(5,2) DEFAULT 0 NOT NULL,
    total numeric(12,2) DEFAULT 0 NOT NULL,
    meta jsonb,
    remark text
);


CREATE TABLE public.transactions (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    store_id uuid NOT NULL,
    serial_number integer NOT NULL,
    type character varying(100) DEFAULT 'sale'::character varying NOT NULL,
    party_id uuid NOT NULL,
    sub_total numeric(12,2) DEFAULT 0 NOT NULL,
    cash_discount numeric(12,2) DEFAULT 0 NOT NULL,
    discount numeric(5,2) DEFAULT 0 NOT NULL,
    tax numeric(5,2) DEFAULT 0 NOT NULL,
    total numeric(12,2) DEFAULT 0 NOT NULL,
    remark text,
    meta jsonb,
    created_at timestamp with time zone DEFAULT CURRENT_TIMESTAMP,
    updated_at timestamp with time zone DEFAULT CURRENT_TIMESTAMP,
    updated_by uuid,
    created_by uuid,
    additional_charges jsonb[] DEFAULT '{}'::jsonb[],
    date timestamp with time zone DEFAULT now() NOT NULL,
    is_editable boolean DEFAULT true NOT NULL,
    stock_transfer_id uuid,
    CONSTRAINT cc_transactions_type CHECK (((type)::text = ANY (ARRAY[('sale'::character varying)::text, ('sale_return'::character varying)::text, ('purchase'::character varying)::text, ('purchase_return'::character varying)::text, ('stock_send'::character varying)::text, ('stock_receive'::character varying)::text])))
);



CREATE TABLE public.user_permissions (
    user_id uuid NOT NULL,
    store_id uuid NOT NULL,
    permissions text[] DEFAULT '{}'::text[] NOT NULL,
    created_at timestamp with time zone DEFAULT CURRENT_TIMESTAMP,
    updated_at timestamp with time zone DEFAULT CURRENT_TIMESTAMP
);


CREATE TABLE public.users (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    name character varying(255) NOT NULL,
    phone_number character varying(15) NOT NULL,
    password character varying(255) NOT NULL,
    is_root_user boolean DEFAULT false NOT NULL,
    created_at timestamp with time zone DEFAULT CURRENT_TIMESTAMP,
    updated_at timestamp with time zone DEFAULT CURRENT_TIMESTAMP
);


CREATE TABLE public.whatsapps (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    name character varying(255) NOT NULL,
    meta jsonb DEFAULT '{}'::jsonb NOT NULL,
    created_at timestamp with time zone DEFAULT CURRENT_TIMESTAMP,
    updated_at timestamp with time zone DEFAULT CURRENT_TIMESTAMP
);


ALTER TABLE ONLY public.quotations ALTER COLUMN serial_number SET DEFAULT nextval('public.quotations_serial_number_seq'::regclass);

ALTER TABLE ONLY public.barcodes
    ADD CONSTRAINT pk_barcodes PRIMARY KEY (id);

ALTER TABLE ONLY public.inventories
    ADD CONSTRAINT pk_inventories PRIMARY KEY (store_id, product_id);

ALTER TABLE ONLY public.merge_transactions
    ADD CONSTRAINT pk_merge_transactions PRIMARY KEY (id);

ALTER TABLE ONLY public.meta
    ADD CONSTRAINT pk_meta PRIMARY KEY (id);

ALTER TABLE ONLY public.notes
    ADD CONSTRAINT pk_notes PRIMARY KEY (id);

ALTER TABLE ONLY public.parties
    ADD CONSTRAINT pk_parties PRIMARY KEY (id);

ALTER TABLE ONLY public.party_categories
    ADD CONSTRAINT pk_party_categories PRIMARY KEY (id);

ALTER TABLE ONLY public.product_categories
    ADD CONSTRAINT pk_product_categories PRIMARY KEY (id);

ALTER TABLE ONLY public.product_conversion_items
    ADD CONSTRAINT pk_product_conversion_items PRIMARY KEY (product_conversion_id, product_id);

ALTER TABLE ONLY public.product_conversions
    ADD CONSTRAINT pk_product_conversions PRIMARY KEY (id);

ALTER TABLE ONLY public.product_schema_items
    ADD CONSTRAINT pk_product_schema_items PRIMARY KEY (product_schema_id, product_id);

ALTER TABLE ONLY public.product_schemas
    ADD CONSTRAINT pk_product_schemas PRIMARY KEY (id);

ALTER TABLE ONLY public.products
    ADD CONSTRAINT pk_products PRIMARY KEY (id);

ALTER TABLE ONLY public.quotation_items
    ADD CONSTRAINT pk_quotation_items PRIMARY KEY (id);

ALTER TABLE ONLY public.quotations
    ADD CONSTRAINT pk_quotations PRIMARY KEY (id);

ALTER TABLE ONLY public.reminders
    ADD CONSTRAINT pk_reminders PRIMARY KEY (id);

ALTER TABLE ONLY public.sessions
    ADD CONSTRAINT pk_sessions PRIMARY KEY (id);

ALTER TABLE ONLY public.stock_transfers
    ADD CONSTRAINT pk_stock_transfers PRIMARY KEY (id);

ALTER TABLE ONLY public.account_transactions
    ADD CONSTRAINT pk_store_account_transactions PRIMARY KEY (id);

ALTER TABLE ONLY public.accounts
    ADD CONSTRAINT pk_store_accounts PRIMARY KEY (id);

ALTER TABLE ONLY public.stores
    ADD CONSTRAINT pk_stores PRIMARY KEY (id);

ALTER TABLE ONLY public.tokens
    ADD CONSTRAINT pk_tokens_token PRIMARY KEY (token);

ALTER TABLE ONLY public.transactions
    ADD CONSTRAINT pk_transactions PRIMARY KEY (id);

ALTER TABLE ONLY public.user_permissions
    ADD CONSTRAINT pk_user_permissions PRIMARY KEY (user_id, store_id);

ALTER TABLE ONLY public.users
    ADD CONSTRAINT pk_users PRIMARY KEY (id);

ALTER TABLE ONLY public.whatsapps
    ADD CONSTRAINT pk_whatsapps PRIMARY KEY (id);
ALTER TABLE ONLY public.barcodes
    ADD CONSTRAINT uk_barcodes_code UNIQUE (code);

ALTER TABLE ONLY public.barcodes
    ADD CONSTRAINT uk_barcodes_serial_number UNIQUE (serial_number);

ALTER TABLE ONLY public.inventories
    ADD CONSTRAINT uk_inventories_store_id_product_id UNIQUE (store_id, product_id);

ALTER TABLE ONLY public.meta
    ADD CONSTRAINT uk_meta_key UNIQUE (key);

ALTER TABLE ONLY public.parties
    ADD CONSTRAINT uk_parties_phone_number_store_id UNIQUE (phone_number, store_id);

ALTER TABLE ONLY public.parties
    ADD CONSTRAINT uk_parties_store_id_phone_number UNIQUE (store_id, phone_number);

ALTER TABLE ONLY public.party_categories
    ADD CONSTRAINT uk_party_categories_name UNIQUE (name);

ALTER TABLE ONLY public.product_categories
    ADD CONSTRAINT uk_product_categories_name UNIQUE (name);

ALTER TABLE ONLY public.products
    ADD CONSTRAINT uk_products_code UNIQUE (code);

ALTER TABLE ONLY public.products
    ADD CONSTRAINT uk_products_name UNIQUE (name);

ALTER TABLE ONLY public.account_transactions
    ADD CONSTRAINT uk_store_account_transactions_serial_number UNIQUE (serial_number);

ALTER TABLE ONLY public.accounts
    ADD CONSTRAINT uk_store_accounts_store_id_name UNIQUE (store_id, name);

ALTER TABLE ONLY public.stores
    ADD CONSTRAINT uk_stores_name UNIQUE (name);

ALTER TABLE ONLY public.stores
    ADD CONSTRAINT uk_stores_phone_number UNIQUE (phone_number);

ALTER TABLE ONLY public.users
    ADD CONSTRAINT uk_users_name UNIQUE (name);

ALTER TABLE ONLY public.users
    ADD CONSTRAINT uk_users_phone_number UNIQUE (phone_number);

ALTER TABLE ONLY public.product_schemas
    ADD CONSTRAINT uq_product_schemas_product_id UNIQUE (product_id);






CREATE UNIQUE INDEX uk_parties_store_id_associated_store_id_where_type_store ON public.parties USING btree (store_id, associated_store_id) WHERE ((type)::text = 'store'::text);






CREATE UNIQUE INDEX uk_parties_store_id_phone_number_where_type_party ON public.parties USING btree (store_id, phone_number) WHERE ((type)::text = 'party'::text);






CREATE TRIGGER handle_barcode_insert_trigger BEFORE INSERT ON public.barcodes FOR EACH ROW EXECUTE FUNCTION public.handle_barcode_insert();






CREATE TRIGGER handle_inventory_transactions_insert_trigger BEFORE INSERT ON public.inventory_transactions FOR EACH ROW EXECUTE FUNCTION public.handle_inventory_transactions_insert();






CREATE TRIGGER handle_store_insert_trigger AFTER INSERT ON public.stores FOR EACH ROW EXECUTE FUNCTION public.handle_store_insert();






CREATE TRIGGER update_user_permissions_in_session_trigger AFTER INSERT OR DELETE OR UPDATE ON public.user_permissions FOR EACH ROW EXECUTE FUNCTION public.update_user_permissions_in_session();

ALTER TABLE ONLY public.account_transactions
    ADD CONSTRAINT fk_account_transactions_account_id FOREIGN KEY (account_id) REFERENCES public.accounts(id);

ALTER TABLE ONLY public.account_transactions
    ADD CONSTRAINT fk_account_transactions_associated_party_id FOREIGN KEY (associated_party_id) REFERENCES public.parties(id);

ALTER TABLE ONLY public.barcodes
    ADD CONSTRAINT fk_barcodes_product_id FOREIGN KEY (product_id) REFERENCES public.products(id);

ALTER TABLE ONLY public.inventories
    ADD CONSTRAINT fk_inventories_created_by FOREIGN KEY (created_by) REFERENCES public.users(id);

ALTER TABLE ONLY public.inventories
    ADD CONSTRAINT fk_inventories_product_id FOREIGN KEY (product_id) REFERENCES public.products(id);

ALTER TABLE ONLY public.inventories
    ADD CONSTRAINT fk_inventories_store_id FOREIGN KEY (store_id) REFERENCES public.stores(id);

ALTER TABLE ONLY public.inventories
    ADD CONSTRAINT fk_inventories_updated_by FOREIGN KEY (updated_by) REFERENCES public.users(id);

ALTER TABLE ONLY public.inventory_transactions
    ADD CONSTRAINT fk_inventory_transactions_created_by FOREIGN KEY (created_by) REFERENCES public.users(id);

ALTER TABLE ONLY public.inventory_transactions
    ADD CONSTRAINT fk_inventory_transactions_product_id FOREIGN KEY (product_id) REFERENCES public.products(id);

ALTER TABLE ONLY public.inventory_transactions
    ADD CONSTRAINT fk_inventory_transactions_store_id FOREIGN KEY (store_id) REFERENCES public.stores(id);

ALTER TABLE ONLY public.merge_transactions
    ADD CONSTRAINT fk_merge_transactions_party_id FOREIGN KEY (party_id) REFERENCES public.parties(id);

ALTER TABLE ONLY public.notes
    ADD CONSTRAINT fk_notes_created_by FOREIGN KEY (created_by) REFERENCES public.users(id);

ALTER TABLE ONLY public.notes
    ADD CONSTRAINT fk_notes_party_id FOREIGN KEY (party_id) REFERENCES public.parties(id);

ALTER TABLE ONLY public.notes
    ADD CONSTRAINT fk_notes_store_id FOREIGN KEY (store_id) REFERENCES public.stores(id);

ALTER TABLE ONLY public.notes
    ADD CONSTRAINT fk_notes_updated_by FOREIGN KEY (updated_by) REFERENCES public.users(id);

ALTER TABLE ONLY public.parties
    ADD CONSTRAINT fk_parties_associated_store_id FOREIGN KEY (associated_store_id) REFERENCES public.stores(id);

ALTER TABLE ONLY public.parties
    ADD CONSTRAINT fk_parties_created_by FOREIGN KEY (created_by) REFERENCES public.users(id);

ALTER TABLE ONLY public.parties
    ADD CONSTRAINT fk_parties_store_id FOREIGN KEY (store_id) REFERENCES public.stores(id);

ALTER TABLE ONLY public.parties
    ADD CONSTRAINT fk_parties_updated_by FOREIGN KEY (updated_by) REFERENCES public.users(id);

ALTER TABLE ONLY public.product_conversion_items
    ADD CONSTRAINT fk_product_conversion_items_product_conversion_id FOREIGN KEY (product_conversion_id) REFERENCES public.product_conversions(id);

ALTER TABLE ONLY public.product_conversion_items
    ADD CONSTRAINT fk_product_conversion_items_product_id FOREIGN KEY (product_id) REFERENCES public.products(id);

ALTER TABLE ONLY public.product_conversions
    ADD CONSTRAINT fk_product_conversions_created_by FOREIGN KEY (created_by) REFERENCES public.users(id);

ALTER TABLE ONLY public.product_conversions
    ADD CONSTRAINT fk_product_conversions_product_id FOREIGN KEY (product_id) REFERENCES public.products(id);

ALTER TABLE ONLY public.product_conversions
    ADD CONSTRAINT fk_product_conversions_product_schema_id FOREIGN KEY (product_schema_id) REFERENCES public.product_schemas(id);

ALTER TABLE ONLY public.product_schemas
    ADD CONSTRAINT fk_product_conversions_store_id FOREIGN KEY (store_id) REFERENCES public.stores(id);

ALTER TABLE ONLY public.product_conversions
    ADD CONSTRAINT fk_product_conversions_updated_by FOREIGN KEY (updated_by) REFERENCES public.users(id);

ALTER TABLE ONLY public.product_schemas
    ADD CONSTRAINT fk_product_schemas_created_by FOREIGN KEY (created_by) REFERENCES public.users(id);

ALTER TABLE ONLY public.product_schemas
    ADD CONSTRAINT fk_product_schemas_product_id FOREIGN KEY (product_id) REFERENCES public.products(id);

ALTER TABLE ONLY public.product_schemas
    ADD CONSTRAINT fk_product_schemas_updated_by FOREIGN KEY (updated_by) REFERENCES public.users(id);

ALTER TABLE ONLY public.products
    ADD CONSTRAINT fk_products_category_id FOREIGN KEY (category_id) REFERENCES public.product_categories(id);

ALTER TABLE ONLY public.quotation_items
    ADD CONSTRAINT fk_quotation_items_product_id FOREIGN KEY (product_id) REFERENCES public.products(id);

ALTER TABLE ONLY public.quotation_items
    ADD CONSTRAINT fk_quotation_items_quotation_id FOREIGN KEY (quotation_id) REFERENCES public.quotations(id);

ALTER TABLE ONLY public.quotations
    ADD CONSTRAINT fk_quotations_party_id FOREIGN KEY (party_id) REFERENCES public.parties(id);

ALTER TABLE ONLY public.reminders
    ADD CONSTRAINT fk_reminders_created_by FOREIGN KEY (created_by) REFERENCES public.users(id);

ALTER TABLE ONLY public.reminders
    ADD CONSTRAINT fk_reminders_party_id FOREIGN KEY (party_id) REFERENCES public.parties(id);

ALTER TABLE ONLY public.reminders
    ADD CONSTRAINT fk_reminders_store_id FOREIGN KEY (store_id) REFERENCES public.stores(id);

ALTER TABLE ONLY public.reminders
    ADD CONSTRAINT fk_reminders_updated_by FOREIGN KEY (updated_by) REFERENCES public.users(id);

ALTER TABLE ONLY public.sessions
    ADD CONSTRAINT fk_sessions_user_id FOREIGN KEY (user_id) REFERENCES public.users(id);

ALTER TABLE ONLY public.stock_transfers
    ADD CONSTRAINT fk_stock_transfers_created_by FOREIGN KEY (created_by) REFERENCES public.users(id);

ALTER TABLE ONLY public.stock_transfers
    ADD CONSTRAINT fk_stock_transfers_public_transaction_id FOREIGN KEY (purchase_transaction_id) REFERENCES public.transactions(id);

ALTER TABLE ONLY public.stock_transfers
    ADD CONSTRAINT fk_stock_transfers_receiver_store_id FOREIGN KEY (receiver_store_id) REFERENCES public.stores(id);

ALTER TABLE ONLY public.stock_transfers
    ADD CONSTRAINT fk_stock_transfers_seal_transaction_id FOREIGN KEY (sale_transaction_id) REFERENCES public.transactions(id);

ALTER TABLE ONLY public.stock_transfers
    ADD CONSTRAINT fk_stock_transfers_sender_store_id FOREIGN KEY (sender_store_id) REFERENCES public.stores(id);

ALTER TABLE ONLY public.stock_transfers
    ADD CONSTRAINT fk_stock_transfers_updated_by FOREIGN KEY (updated_by) REFERENCES public.users(id);

ALTER TABLE ONLY public.account_transactions
    ADD CONSTRAINT fk_store_account_transactions_created_by FOREIGN KEY (created_by) REFERENCES public.users(id);

ALTER TABLE ONLY public.accounts
    ADD CONSTRAINT fk_store_accounts_created_by FOREIGN KEY (created_by) REFERENCES public.users(id);

ALTER TABLE ONLY public.accounts
    ADD CONSTRAINT fk_store_accounts_store_id FOREIGN KEY (store_id) REFERENCES public.stores(id);

ALTER TABLE ONLY public.accounts
    ADD CONSTRAINT fk_store_accounts_updated_by FOREIGN KEY (updated_by) REFERENCES public.users(id);

ALTER TABLE ONLY public.transaction_items
    ADD CONSTRAINT fk_transaction_items_product_id FOREIGN KEY (product_id) REFERENCES public.products(id);

ALTER TABLE ONLY public.transaction_items
    ADD CONSTRAINT fk_transaction_items_transaction_id FOREIGN KEY (transaction_id) REFERENCES public.transactions(id);

ALTER TABLE ONLY public.transactions
    ADD CONSTRAINT fk_transactions_created_by FOREIGN KEY (created_by) REFERENCES public.users(id);

ALTER TABLE ONLY public.transactions
    ADD CONSTRAINT fk_transactions_party_id FOREIGN KEY (party_id) REFERENCES public.parties(id);

ALTER TABLE ONLY public.transactions
    ADD CONSTRAINT fk_transactions_stock_transfer_id FOREIGN KEY (stock_transfer_id) REFERENCES public.stock_transfers(id);

ALTER TABLE ONLY public.transactions
    ADD CONSTRAINT fk_transactions_store_id FOREIGN KEY (store_id) REFERENCES public.stores(id);

ALTER TABLE ONLY public.transactions
    ADD CONSTRAINT fk_transactions_updated_by FOREIGN KEY (updated_by) REFERENCES public.users(id);

ALTER TABLE ONLY public.user_permissions
    ADD CONSTRAINT fk_user_permissions_store_id FOREIGN KEY (store_id) REFERENCES public.stores(id);

ALTER TABLE ONLY public.user_permissions
    ADD CONSTRAINT fk_user_permissions_user_id FOREIGN KEY (user_id) REFERENCES public.users(id);




-- migrate:down


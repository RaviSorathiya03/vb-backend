\restrict Ot91rDaQ1k3mhzs43ip039d2wVY4u3s5oMRfjzFTpv9ypuKnA7WrZHmyDanwOH0

-- Dumped from database version 16.11 (Debian 16.11-1.pgdg13+1)
-- Dumped by pg_dump version 16.11 (Homebrew)

SET statement_timeout = 0;
SET lock_timeout = 0;
SET idle_in_transaction_session_timeout = 0;
SET client_encoding = 'UTF8';
SET standard_conforming_strings = on;
SELECT pg_catalog.set_config('search_path', '', false);
SET check_function_bodies = false;
SET xmloption = content;
SET client_min_messages = warning;
SET row_security = off;

--
-- Name: public; Type: SCHEMA; Schema: -; Owner: -
--

-- *not* creating schema, since initdb creates it


--
-- Name: SCHEMA public; Type: COMMENT; Schema: -; Owner: -
--

COMMENT ON SCHEMA public IS '';


--
-- Name: handle_barcode_insert(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.handle_barcode_insert() RETURNS trigger
    LANGUAGE plpgsql
    AS $$
BEGIN
    NEW.serial_number := (SELECT COALESCE(max(serial_number), 0) + 1 FROM barcodes);
    NEW.code := lpad(NEW.serial_number::text, 6, '0');
    RETURN NEW;
END;
$$;


--
-- Name: update_user_permissions_in_session(); Type: FUNCTION; Schema: public; Owner: -
--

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

--
-- Name: account_transactions; Type: TABLE; Schema: public; Owner: -
--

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
    associated_employee_id uuid,
    CONSTRAINT cc_store_account_transactions_category CHECK (((category)::text = ANY (ARRAY[('party_payment'::character varying)::text, ('expense'::character varying)::text, ('other'::character varying)::text, ('employee_payment'::character varying)::text]))),
    CONSTRAINT cc_store_account_transactions_type CHECK (((type)::text = ANY (ARRAY[('debit'::character varying)::text, ('credit'::character varying)::text])))
);


--
-- Name: accounts; Type: TABLE; Schema: public; Owner: -
--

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


--
-- Name: barcodes; Type: TABLE; Schema: public; Owner: -
--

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


--
-- Name: cart_items; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.cart_items (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    cart_id uuid NOT NULL,
    product_id uuid NOT NULL,
    quantity integer DEFAULT 1 NOT NULL,
    price numeric(12,2) DEFAULT 0 NOT NULL,
    created_at timestamp with time zone DEFAULT now(),
    updated_at timestamp with time zone DEFAULT now()
);


--
-- Name: carts; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.carts (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    user_id uuid,
    store_id uuid NOT NULL,
    status character varying(20) DEFAULT 'active'::character varying NOT NULL,
    created_at timestamp with time zone DEFAULT now(),
    updated_at timestamp with time zone DEFAULT now(),
    party_id uuid,
    CONSTRAINT carts_user_or_party_check CHECK ((((user_id IS NOT NULL) AND (party_id IS NULL)) OR ((user_id IS NULL) AND (party_id IS NOT NULL))))
);


--
-- Name: employee_attendance; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.employee_attendance (
    employee_id uuid NOT NULL,
    date date NOT NULL,
    day_count numeric(3,2) DEFAULT 1 NOT NULL,
    day_salary numeric(12,2) DEFAULT 0 NOT NULL,
    remark text,
    created_at timestamp with time zone DEFAULT now(),
    created_by uuid NOT NULL
);


--
-- Name: employees; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.employees (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    store_id uuid NOT NULL,
    name character varying(255) NOT NULL,
    phone_number character varying(20) NOT NULL,
    address text,
    job_title character varying(255) NOT NULL,
    balance numeric(12,2) DEFAULT 0 NOT NULL,
    daily_salary numeric(12,2) DEFAULT 0 NOT NULL,
    created_at timestamp with time zone DEFAULT now(),
    updated_at timestamp with time zone DEFAULT now(),
    created_by uuid NOT NULL,
    updated_by uuid NOT NULL,
    opening_balance numeric(12,2) DEFAULT 0 NOT NULL
);


--
-- Name: inventories; Type: TABLE; Schema: public; Owner: -
--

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
    remark text,
    max_quantity numeric(12,2),
    max_order_quantity_percent numeric(5,2),
    booked numeric DEFAULT 0
);


--
-- Name: inventory_transactions; Type: TABLE; Schema: public; Owner: -
--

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


--
-- Name: merge_transactions; Type: TABLE; Schema: public; Owner: -
--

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


--
-- Name: meta; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.meta (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    key character varying(255) NOT NULL,
    value jsonb DEFAULT '{}'::jsonb NOT NULL,
    created_at timestamp with time zone DEFAULT CURRENT_TIMESTAMP,
    updated_at timestamp with time zone DEFAULT CURRENT_TIMESTAMP
);


--
-- Name: new_arrival; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.new_arrival (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    product_ids uuid[] NOT NULL,
    priority_type character(1) NOT NULL,
    title text NOT NULL,
    body text,
    visible_from timestamp with time zone NOT NULL,
    visible_upto timestamp with time zone NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    transaction_id uuid,
    store_id uuid,
    pushed_at timestamp with time zone,
    CONSTRAINT cc_new_arrival_priority_type CHECK ((priority_type = ANY (ARRAY['a'::bpchar, 'b'::bpchar, 'c'::bpchar])))
);


--
-- Name: notes; Type: TABLE; Schema: public; Owner: -
--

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


--
-- Name: notifications; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.notifications (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    product_launch_id uuid NOT NULL,
    priority_type character(1) NOT NULL,
    title text NOT NULL,
    body text,
    visible_from timestamp with time zone NOT NULL,
    visible_upto timestamp with time zone NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    pushed_at timestamp with time zone,
    store_id uuid,
    product_id uuid,
    CONSTRAINT cc_notifications_priority_type CHECK ((priority_type = ANY (ARRAY['a'::bpchar, 'b'::bpchar, 'c'::bpchar])))
);


--
-- Name: order_items; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.order_items (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    order_id uuid NOT NULL,
    product_id uuid NOT NULL,
    quantity numeric(12,2) DEFAULT 1 NOT NULL,
    price numeric(12,2) NOT NULL,
    created_at timestamp with time zone DEFAULT now(),
    updated_at timestamp with time zone DEFAULT now(),
    discount numeric(5,2) DEFAULT 0,
    total numeric(12,2) DEFAULT 0,
    remark text
);


--
-- Name: orders; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.orders (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    order_number character varying(50) NOT NULL,
    user_id uuid,
    store_id uuid NOT NULL,
    status character varying(20) DEFAULT 'processing'::character varying NOT NULL,
    subtotal numeric(10,2) DEFAULT 0 NOT NULL,
    discount numeric(10,2) DEFAULT 0 NOT NULL,
    total_amount numeric(10,2) DEFAULT 0 NOT NULL,
    payment_method character varying(50) NOT NULL,
    "from" character varying(20) DEFAULT 'web'::character varying NOT NULL,
    created_at timestamp with time zone DEFAULT now(),
    updated_at timestamp with time zone DEFAULT now(),
    party_id uuid,
    shipping_address text,
    sale_bill boolean DEFAULT false NOT NULL,
    type character varying(100) DEFAULT 'sale'::character varying,
    date timestamp with time zone DEFAULT now(),
    cash_discount numeric(12,2) DEFAULT 0,
    tax numeric(5,2) DEFAULT 0,
    additional_charges jsonb[] DEFAULT '{}'::jsonb[],
    remark text,
    created_by uuid,
    updated_by uuid,
    transaction_id uuid,
    CONSTRAINT orders_from_check CHECK ((("from")::text = ANY (ARRAY[('mobile'::character varying)::text, ('web'::character varying)::text]))),
    CONSTRAINT orders_owner_check CHECK (((user_id IS NOT NULL) OR (party_id IS NOT NULL))),
    CONSTRAINT orders_status_check CHECK (((status)::text = ANY (ARRAY[('accept'::character varying)::text, ('reject'::character varying)::text, ('processing'::character varying)::text, ('out_for_delivery'::character varying)::text, ('delivered'::character varying)::text, ('cancelled'::character varying)::text])))
);


--
-- Name: parties; Type: TABLE; Schema: public; Owner: -
--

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
    type character varying(50) DEFAULT 'customer'::character varying NOT NULL,
    associated_store_id uuid,
    balance numeric(12,2) DEFAULT 0 NOT NULL,
    priority_type character(1) NOT NULL,
    due_limit numeric(12,2) DEFAULT 0 NOT NULL,
    due_days integer DEFAULT 0 NOT NULL,
    pending_amount numeric(12,2) DEFAULT 0 NOT NULL,
    password character varying(255),
    application_open boolean DEFAULT false,
    app_allow boolean DEFAULT true,
    CONSTRAINT cc_parties_name CHECK ((((type)::text = 'store'::text) OR (name IS NOT NULL))),
    CONSTRAINT cc_parties_phone_number CHECK ((((type)::text = 'store'::text) OR (phone_number IS NOT NULL))),
    CONSTRAINT cc_parties_priority_type CHECK ((priority_type = ANY (ARRAY['a'::bpchar, 'b'::bpchar, 'c'::bpchar]))),
    CONSTRAINT cc_parties_type CHECK (((type)::text = ANY (ARRAY[('customer'::character varying)::text, ('supplier'::character varying)::text, ('store'::character varying)::text])))
);


--
-- Name: party_categories; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.party_categories (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    name character varying(255) NOT NULL,
    description text,
    created_at timestamp with time zone DEFAULT CURRENT_TIMESTAMP,
    updated_at timestamp with time zone DEFAULT CURRENT_TIMESTAMP
);


--
-- Name: party_numbers; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.party_numbers (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    number character varying(20) NOT NULL,
    name character varying(255),
    created_at timestamp with time zone DEFAULT now(),
    updated_at timestamp with time zone DEFAULT now(),
    party_id uuid NOT NULL,
    store_id uuid NOT NULL,
    password character varying(255)
);


--
-- Name: product_categories; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.product_categories (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    name character varying(255) NOT NULL,
    description text,
    created_at timestamp with time zone DEFAULT CURRENT_TIMESTAMP,
    updated_at timestamp with time zone DEFAULT CURRENT_TIMESTAMP
);


--
-- Name: product_conversion_items; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.product_conversion_items (
    product_conversion_id uuid NOT NULL,
    product_id uuid NOT NULL,
    quantity numeric(12,2) DEFAULT 0 NOT NULL,
    price numeric(12,2) DEFAULT 0 NOT NULL,
    total numeric(12,2) DEFAULT 0 NOT NULL,
    remark text
);


--
-- Name: product_conversions; Type: TABLE; Schema: public; Owner: -
--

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
    store_id uuid NOT NULL,
    additional_charges jsonb[] DEFAULT '{}'::jsonb[]
);


--
-- Name: product_images; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.product_images (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    product_id uuid NOT NULL,
    image text NOT NULL,
    is_primary boolean DEFAULT false NOT NULL
);


--
-- Name: product_launches; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.product_launches (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    product_id uuid NOT NULL,
    launched_at timestamp with time zone DEFAULT now() NOT NULL
);


--
-- Name: product_schema_items; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.product_schema_items (
    product_schema_id uuid NOT NULL,
    product_id uuid NOT NULL,
    quantity numeric(12,2) DEFAULT 0 NOT NULL,
    remark text
);


--
-- Name: product_schemas; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.product_schemas (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    product_id uuid NOT NULL,
    additional_charges jsonb[] DEFAULT '{}'::jsonb[] NOT NULL,
    description text,
    created_by uuid NOT NULL,
    updated_by uuid NOT NULL,
    created_at timestamp with time zone DEFAULT CURRENT_TIMESTAMP,
    updated_at timestamp with time zone DEFAULT CURRENT_TIMESTAMP
);


--
-- Name: products; Type: TABLE; Schema: public; Owner: -
--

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
    category_id uuid NOT NULL,
    is_raw_product boolean DEFAULT false NOT NULL,
    priority text[] DEFAULT ARRAY['a'::text, 'b'::text, 'c'::text]
);


--
-- Name: quotation_items; Type: TABLE; Schema: public; Owner: -
--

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


--
-- Name: quotations; Type: TABLE; Schema: public; Owner: -
--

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


--
-- Name: quotations_serial_number_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.quotations_serial_number_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: quotations_serial_number_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.quotations_serial_number_seq OWNED BY public.quotations.serial_number;


--
-- Name: reminders; Type: TABLE; Schema: public; Owner: -
--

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


--
-- Name: schema_migrations; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.schema_migrations (
    version character varying NOT NULL
);


--
-- Name: sessions; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.sessions (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    user_id uuid,
    ip_address character varying(255) NOT NULL,
    user_agent character varying(255) NOT NULL,
    permissions jsonb[] DEFAULT '{}'::jsonb[] NOT NULL,
    is_deleted boolean DEFAULT false NOT NULL,
    created_at timestamp with time zone DEFAULT CURRENT_TIMESTAMP,
    expires_at timestamp with time zone,
    deleted_at timestamp with time zone,
    party_id uuid,
    CONSTRAINT sessions_user_or_party_check CHECK (((user_id IS NOT NULL) OR (party_id IS NOT NULL)))
);


--
-- Name: stock_transfers; Type: TABLE; Schema: public; Owner: -
--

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
    is_requested boolean DEFAULT false,
    serial_number integer NOT NULL
);


--
-- Name: stores; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.stores (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    name character varying(255) NOT NULL,
    address text,
    meta jsonb,
    created_at timestamp with time zone DEFAULT CURRENT_TIMESTAMP,
    updated_at timestamp with time zone DEFAULT CURRENT_TIMESTAMP,
    phone_number character varying(15) NOT NULL,
    logo text,
    email text,
    whatsapp_id uuid
);


--
-- Name: tokens; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.tokens (
    token text NOT NULL,
    code text,
    created_at timestamp with time zone DEFAULT now(),
    expires_at timestamp with time zone,
    meta jsonb DEFAULT '{}'::jsonb NOT NULL,
    phone character varying(15),
    otp_hash text,
    status character varying(20) DEFAULT 'PENDING'::character varying,
    attempts integer DEFAULT 0,
    max_attempts integer DEFAULT 3,
    ip_address character varying(255),
    user_agent text,
    consumed_at timestamp with time zone
);


--
-- Name: transaction_items; Type: TABLE; Schema: public; Owner: -
--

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


--
-- Name: transactions; Type: TABLE; Schema: public; Owner: -
--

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


--
-- Name: user_permissions; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.user_permissions (
    user_id uuid NOT NULL,
    store_id uuid NOT NULL,
    permissions text[] DEFAULT '{}'::text[] NOT NULL,
    created_at timestamp with time zone DEFAULT CURRENT_TIMESTAMP,
    updated_at timestamp with time zone DEFAULT CURRENT_TIMESTAMP
);


--
-- Name: users; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.users (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    name character varying(255) NOT NULL,
    phone_number character varying(15) NOT NULL,
    password character varying(255) NOT NULL,
    is_root_user boolean DEFAULT false NOT NULL,
    created_at timestamp with time zone DEFAULT CURRENT_TIMESTAMP,
    updated_at timestamp with time zone DEFAULT CURRENT_TIMESTAMP,
    email character varying(50) NOT NULL
);


--
-- Name: whatsapps; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.whatsapps (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    name character varying(255) NOT NULL,
    meta jsonb DEFAULT '{}'::jsonb NOT NULL,
    created_at timestamp with time zone DEFAULT CURRENT_TIMESTAMP,
    updated_at timestamp with time zone DEFAULT CURRENT_TIMESTAMP
);


--
-- Name: quotations serial_number; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.quotations ALTER COLUMN serial_number SET DEFAULT nextval('public.quotations_serial_number_seq'::regclass);


--
-- Name: new_arrival new_arrival_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.new_arrival
    ADD CONSTRAINT new_arrival_pkey PRIMARY KEY (id);


--
-- Name: notifications notifications_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.notifications
    ADD CONSTRAINT notifications_pkey PRIMARY KEY (id);


--
-- Name: order_items order_items_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.order_items
    ADD CONSTRAINT order_items_pkey PRIMARY KEY (id);


--
-- Name: orders orders_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.orders
    ADD CONSTRAINT orders_pkey PRIMARY KEY (id);


--
-- Name: orders orders_store_id_order_number_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.orders
    ADD CONSTRAINT orders_store_id_order_number_key UNIQUE (store_id, order_number);


--
-- Name: orders orders_transaction_id_unique; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.orders
    ADD CONSTRAINT orders_transaction_id_unique UNIQUE (transaction_id);


--
-- Name: barcodes pk_barcodes; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.barcodes
    ADD CONSTRAINT pk_barcodes PRIMARY KEY (id);


--
-- Name: cart_items pk_cart_items; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.cart_items
    ADD CONSTRAINT pk_cart_items PRIMARY KEY (id);


--
-- Name: carts pk_carts; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.carts
    ADD CONSTRAINT pk_carts PRIMARY KEY (id);


--
-- Name: employee_attendance pk_employee_attendance; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.employee_attendance
    ADD CONSTRAINT pk_employee_attendance PRIMARY KEY (employee_id, date);


--
-- Name: employees pk_employees; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.employees
    ADD CONSTRAINT pk_employees PRIMARY KEY (id);


--
-- Name: inventories pk_inventories; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.inventories
    ADD CONSTRAINT pk_inventories PRIMARY KEY (store_id, product_id);


--
-- Name: merge_transactions pk_merge_transactions; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.merge_transactions
    ADD CONSTRAINT pk_merge_transactions PRIMARY KEY (id);


--
-- Name: meta pk_meta; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.meta
    ADD CONSTRAINT pk_meta PRIMARY KEY (id);


--
-- Name: notes pk_notes; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.notes
    ADD CONSTRAINT pk_notes PRIMARY KEY (id);


--
-- Name: parties pk_parties; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.parties
    ADD CONSTRAINT pk_parties PRIMARY KEY (id);


--
-- Name: party_categories pk_party_categories; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.party_categories
    ADD CONSTRAINT pk_party_categories PRIMARY KEY (id);


--
-- Name: party_numbers pk_party_numbers; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.party_numbers
    ADD CONSTRAINT pk_party_numbers PRIMARY KEY (id);


--
-- Name: product_categories pk_product_categories; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.product_categories
    ADD CONSTRAINT pk_product_categories PRIMARY KEY (id);


--
-- Name: product_conversion_items pk_product_conversion_items; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.product_conversion_items
    ADD CONSTRAINT pk_product_conversion_items PRIMARY KEY (product_conversion_id, product_id);


--
-- Name: product_conversions pk_product_conversions; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.product_conversions
    ADD CONSTRAINT pk_product_conversions PRIMARY KEY (id);


--
-- Name: product_images pk_product_images; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.product_images
    ADD CONSTRAINT pk_product_images PRIMARY KEY (id);


--
-- Name: product_schema_items pk_product_schema_items; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.product_schema_items
    ADD CONSTRAINT pk_product_schema_items PRIMARY KEY (product_schema_id, product_id);


--
-- Name: product_schemas pk_product_schemas; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.product_schemas
    ADD CONSTRAINT pk_product_schemas PRIMARY KEY (id);


--
-- Name: products pk_products; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.products
    ADD CONSTRAINT pk_products PRIMARY KEY (id);


--
-- Name: quotation_items pk_quotation_items; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.quotation_items
    ADD CONSTRAINT pk_quotation_items PRIMARY KEY (id);


--
-- Name: quotations pk_quotations; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.quotations
    ADD CONSTRAINT pk_quotations PRIMARY KEY (id);


--
-- Name: reminders pk_reminders; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.reminders
    ADD CONSTRAINT pk_reminders PRIMARY KEY (id);


--
-- Name: sessions pk_sessions; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.sessions
    ADD CONSTRAINT pk_sessions PRIMARY KEY (id);


--
-- Name: stock_transfers pk_stock_transfers; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.stock_transfers
    ADD CONSTRAINT pk_stock_transfers PRIMARY KEY (id);


--
-- Name: account_transactions pk_store_account_transactions; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.account_transactions
    ADD CONSTRAINT pk_store_account_transactions PRIMARY KEY (id);


--
-- Name: accounts pk_store_accounts; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.accounts
    ADD CONSTRAINT pk_store_accounts PRIMARY KEY (id);


--
-- Name: stores pk_stores; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.stores
    ADD CONSTRAINT pk_stores PRIMARY KEY (id);


--
-- Name: tokens pk_tokens_token; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.tokens
    ADD CONSTRAINT pk_tokens_token PRIMARY KEY (token);


--
-- Name: transactions pk_transactions; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.transactions
    ADD CONSTRAINT pk_transactions PRIMARY KEY (id);


--
-- Name: user_permissions pk_user_permissions; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.user_permissions
    ADD CONSTRAINT pk_user_permissions PRIMARY KEY (user_id, store_id);


--
-- Name: users pk_users; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.users
    ADD CONSTRAINT pk_users PRIMARY KEY (id);


--
-- Name: whatsapps pk_whatsapps; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.whatsapps
    ADD CONSTRAINT pk_whatsapps PRIMARY KEY (id);


--
-- Name: product_images product_images_image_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.product_images
    ADD CONSTRAINT product_images_image_key UNIQUE (image);


--
-- Name: product_launches product_launches_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.product_launches
    ADD CONSTRAINT product_launches_pkey PRIMARY KEY (id);


--
-- Name: schema_migrations schema_migrations_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.schema_migrations
    ADD CONSTRAINT schema_migrations_pkey PRIMARY KEY (version);


--
-- Name: barcodes uk_barcodes_code; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.barcodes
    ADD CONSTRAINT uk_barcodes_code UNIQUE (code);


--
-- Name: barcodes uk_barcodes_serial_number; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.barcodes
    ADD CONSTRAINT uk_barcodes_serial_number UNIQUE (serial_number);


--
-- Name: inventories uk_inventories_store_id_product_id; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.inventories
    ADD CONSTRAINT uk_inventories_store_id_product_id UNIQUE (store_id, product_id);


--
-- Name: meta uk_meta_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.meta
    ADD CONSTRAINT uk_meta_key UNIQUE (key);


--
-- Name: parties uk_parties_phone_number_store_id; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.parties
    ADD CONSTRAINT uk_parties_phone_number_store_id UNIQUE (phone_number, store_id);


--
-- Name: parties uk_parties_store_id_phone_number; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.parties
    ADD CONSTRAINT uk_parties_store_id_phone_number UNIQUE (store_id, phone_number);


--
-- Name: party_categories uk_party_categories_name; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.party_categories
    ADD CONSTRAINT uk_party_categories_name UNIQUE (name);


--
-- Name: product_categories uk_product_categories_name; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.product_categories
    ADD CONSTRAINT uk_product_categories_name UNIQUE (name);


--
-- Name: products uk_products_code; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.products
    ADD CONSTRAINT uk_products_code UNIQUE (code);


--
-- Name: stock_transfers uk_stock_transfers_serial_number; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.stock_transfers
    ADD CONSTRAINT uk_stock_transfers_serial_number UNIQUE (serial_number);


--
-- Name: account_transactions uk_store_account_transactions_serial_number; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.account_transactions
    ADD CONSTRAINT uk_store_account_transactions_serial_number UNIQUE (serial_number);


--
-- Name: accounts uk_store_accounts_store_id_name; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.accounts
    ADD CONSTRAINT uk_store_accounts_store_id_name UNIQUE (store_id, name);


--
-- Name: stores uk_stores_name; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.stores
    ADD CONSTRAINT uk_stores_name UNIQUE (name);


--
-- Name: stores uk_stores_phone_number; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.stores
    ADD CONSTRAINT uk_stores_phone_number UNIQUE (phone_number);


--
-- Name: users uk_users_name; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.users
    ADD CONSTRAINT uk_users_name UNIQUE (name);


--
-- Name: users uk_users_phone_number; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.users
    ADD CONSTRAINT uk_users_phone_number UNIQUE (phone_number);


--
-- Name: users unique_email; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.users
    ADD CONSTRAINT unique_email UNIQUE (email);


--
-- Name: party_numbers uq_party_numbers_party_number_store; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.party_numbers
    ADD CONSTRAINT uq_party_numbers_party_number_store UNIQUE (party_id, number, store_id);


--
-- Name: product_schemas uq_product_schemas_product_id; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.product_schemas
    ADD CONSTRAINT uq_product_schemas_product_id UNIQUE (product_id);


--
-- Name: idx_notifications_visibility; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_notifications_visibility ON public.notifications USING btree (priority_type, visible_from);


--
-- Name: idx_orders_party_id; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_orders_party_id ON public.orders USING btree (party_id);


--
-- Name: idx_orders_store_created_at; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_orders_store_created_at ON public.orders USING btree (store_id, created_at DESC);


--
-- Name: idx_orders_transaction_id; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_orders_transaction_id ON public.orders USING btree (transaction_id);


--
-- Name: idx_party_numbers_party_id; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_party_numbers_party_id ON public.party_numbers USING btree (party_id);


--
-- Name: idx_party_numbers_store_id; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_party_numbers_store_id ON public.party_numbers USING btree (store_id);


--
-- Name: idx_tokens_phone; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_tokens_phone ON public.tokens USING btree (phone);


--
-- Name: uk_parties_store_id_associated_store_id_where_type_store; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX uk_parties_store_id_associated_store_id_where_type_store ON public.parties USING btree (store_id, associated_store_id) WHERE ((type)::text = 'store'::text);


--
-- Name: uk_parties_store_id_phone_number_where_type_party; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX uk_parties_store_id_phone_number_where_type_party ON public.parties USING btree (store_id, phone_number) WHERE ((type)::text = 'party'::text);


--
-- Name: barcodes handle_barcode_insert_trigger; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER handle_barcode_insert_trigger BEFORE INSERT ON public.barcodes FOR EACH ROW EXECUTE FUNCTION public.handle_barcode_insert();


--
-- Name: user_permissions update_user_permissions_in_session_trigger; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER update_user_permissions_in_session_trigger AFTER INSERT OR DELETE OR UPDATE ON public.user_permissions FOR EACH ROW EXECUTE FUNCTION public.update_user_permissions_in_session();


--
-- Name: account_transactions fk_account_transactions_account_id; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.account_transactions
    ADD CONSTRAINT fk_account_transactions_account_id FOREIGN KEY (account_id) REFERENCES public.accounts(id);


--
-- Name: account_transactions fk_account_transactions_associated_employee_id; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.account_transactions
    ADD CONSTRAINT fk_account_transactions_associated_employee_id FOREIGN KEY (associated_employee_id) REFERENCES public.employees(id);


--
-- Name: account_transactions fk_account_transactions_associated_party_id; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.account_transactions
    ADD CONSTRAINT fk_account_transactions_associated_party_id FOREIGN KEY (associated_party_id) REFERENCES public.parties(id);


--
-- Name: barcodes fk_barcodes_product_id; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.barcodes
    ADD CONSTRAINT fk_barcodes_product_id FOREIGN KEY (product_id) REFERENCES public.products(id);


--
-- Name: cart_items fk_cart_items_cart; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.cart_items
    ADD CONSTRAINT fk_cart_items_cart FOREIGN KEY (cart_id) REFERENCES public.carts(id) ON DELETE CASCADE;


--
-- Name: cart_items fk_cart_items_product; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.cart_items
    ADD CONSTRAINT fk_cart_items_product FOREIGN KEY (product_id) REFERENCES public.products(id);


--
-- Name: carts fk_carts_parties; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.carts
    ADD CONSTRAINT fk_carts_parties FOREIGN KEY (party_id) REFERENCES public.parties(id);


--
-- Name: carts fk_carts_store; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.carts
    ADD CONSTRAINT fk_carts_store FOREIGN KEY (store_id) REFERENCES public.stores(id);


--
-- Name: carts fk_carts_user; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.carts
    ADD CONSTRAINT fk_carts_user FOREIGN KEY (user_id) REFERENCES public.users(id);


--
-- Name: employee_attendance fk_employee_attendance_created_by; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.employee_attendance
    ADD CONSTRAINT fk_employee_attendance_created_by FOREIGN KEY (created_by) REFERENCES public.users(id);


--
-- Name: employee_attendance fk_employee_attendance_employee_id; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.employee_attendance
    ADD CONSTRAINT fk_employee_attendance_employee_id FOREIGN KEY (employee_id) REFERENCES public.employees(id);


--
-- Name: employees fk_employees_created_by; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.employees
    ADD CONSTRAINT fk_employees_created_by FOREIGN KEY (created_by) REFERENCES public.users(id);


--
-- Name: employees fk_employees_store_id; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.employees
    ADD CONSTRAINT fk_employees_store_id FOREIGN KEY (store_id) REFERENCES public.stores(id);


--
-- Name: employees fk_employees_updated_by; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.employees
    ADD CONSTRAINT fk_employees_updated_by FOREIGN KEY (updated_by) REFERENCES public.users(id);


--
-- Name: inventories fk_inventories_created_by; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.inventories
    ADD CONSTRAINT fk_inventories_created_by FOREIGN KEY (created_by) REFERENCES public.users(id);


--
-- Name: inventories fk_inventories_product_id; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.inventories
    ADD CONSTRAINT fk_inventories_product_id FOREIGN KEY (product_id) REFERENCES public.products(id);


--
-- Name: inventories fk_inventories_store_id; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.inventories
    ADD CONSTRAINT fk_inventories_store_id FOREIGN KEY (store_id) REFERENCES public.stores(id);


--
-- Name: inventories fk_inventories_updated_by; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.inventories
    ADD CONSTRAINT fk_inventories_updated_by FOREIGN KEY (updated_by) REFERENCES public.users(id);


--
-- Name: inventory_transactions fk_inventory_transactions_created_by; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.inventory_transactions
    ADD CONSTRAINT fk_inventory_transactions_created_by FOREIGN KEY (created_by) REFERENCES public.users(id);


--
-- Name: inventory_transactions fk_inventory_transactions_product_id; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.inventory_transactions
    ADD CONSTRAINT fk_inventory_transactions_product_id FOREIGN KEY (product_id) REFERENCES public.products(id);


--
-- Name: inventory_transactions fk_inventory_transactions_store_id; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.inventory_transactions
    ADD CONSTRAINT fk_inventory_transactions_store_id FOREIGN KEY (store_id) REFERENCES public.stores(id);


--
-- Name: merge_transactions fk_merge_transactions_party_id; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.merge_transactions
    ADD CONSTRAINT fk_merge_transactions_party_id FOREIGN KEY (party_id) REFERENCES public.parties(id);


--
-- Name: notes fk_notes_created_by; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.notes
    ADD CONSTRAINT fk_notes_created_by FOREIGN KEY (created_by) REFERENCES public.users(id);


--
-- Name: notes fk_notes_party_id; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.notes
    ADD CONSTRAINT fk_notes_party_id FOREIGN KEY (party_id) REFERENCES public.parties(id);


--
-- Name: notes fk_notes_store_id; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.notes
    ADD CONSTRAINT fk_notes_store_id FOREIGN KEY (store_id) REFERENCES public.stores(id);


--
-- Name: notes fk_notes_updated_by; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.notes
    ADD CONSTRAINT fk_notes_updated_by FOREIGN KEY (updated_by) REFERENCES public.users(id);


--
-- Name: notifications fk_notifications_product_launch_id; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.notifications
    ADD CONSTRAINT fk_notifications_product_launch_id FOREIGN KEY (product_launch_id) REFERENCES public.product_launches(id) ON DELETE CASCADE;


--
-- Name: parties fk_parties_associated_store_id; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.parties
    ADD CONSTRAINT fk_parties_associated_store_id FOREIGN KEY (associated_store_id) REFERENCES public.stores(id);


--
-- Name: parties fk_parties_created_by; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.parties
    ADD CONSTRAINT fk_parties_created_by FOREIGN KEY (created_by) REFERENCES public.users(id);


--
-- Name: parties fk_parties_store_id; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.parties
    ADD CONSTRAINT fk_parties_store_id FOREIGN KEY (store_id) REFERENCES public.stores(id);


--
-- Name: parties fk_parties_updated_by; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.parties
    ADD CONSTRAINT fk_parties_updated_by FOREIGN KEY (updated_by) REFERENCES public.users(id);


--
-- Name: party_numbers fk_party_numbers_party_id; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.party_numbers
    ADD CONSTRAINT fk_party_numbers_party_id FOREIGN KEY (party_id) REFERENCES public.parties(id);


--
-- Name: party_numbers fk_party_numbers_store_id; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.party_numbers
    ADD CONSTRAINT fk_party_numbers_store_id FOREIGN KEY (store_id) REFERENCES public.stores(id);


--
-- Name: product_conversion_items fk_product_conversion_items_product_conversion_id; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.product_conversion_items
    ADD CONSTRAINT fk_product_conversion_items_product_conversion_id FOREIGN KEY (product_conversion_id) REFERENCES public.product_conversions(id);


--
-- Name: product_conversion_items fk_product_conversion_items_product_id; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.product_conversion_items
    ADD CONSTRAINT fk_product_conversion_items_product_id FOREIGN KEY (product_id) REFERENCES public.products(id);


--
-- Name: product_conversions fk_product_conversions_created_by; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.product_conversions
    ADD CONSTRAINT fk_product_conversions_created_by FOREIGN KEY (created_by) REFERENCES public.users(id);


--
-- Name: product_conversions fk_product_conversions_product_id; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.product_conversions
    ADD CONSTRAINT fk_product_conversions_product_id FOREIGN KEY (product_id) REFERENCES public.products(id);


--
-- Name: product_conversions fk_product_conversions_product_schema_id; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.product_conversions
    ADD CONSTRAINT fk_product_conversions_product_schema_id FOREIGN KEY (product_schema_id) REFERENCES public.product_schemas(id);


--
-- Name: product_conversions fk_product_conversions_store_id; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.product_conversions
    ADD CONSTRAINT fk_product_conversions_store_id FOREIGN KEY (store_id) REFERENCES public.stores(id);


--
-- Name: product_conversions fk_product_conversions_updated_by; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.product_conversions
    ADD CONSTRAINT fk_product_conversions_updated_by FOREIGN KEY (updated_by) REFERENCES public.users(id);


--
-- Name: product_images fk_product_images_product_id; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.product_images
    ADD CONSTRAINT fk_product_images_product_id FOREIGN KEY (product_id) REFERENCES public.products(id);


--
-- Name: product_launches fk_product_launches_product_id; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.product_launches
    ADD CONSTRAINT fk_product_launches_product_id FOREIGN KEY (product_id) REFERENCES public.products(id) ON DELETE CASCADE;


--
-- Name: product_schemas fk_product_schemas_created_by; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.product_schemas
    ADD CONSTRAINT fk_product_schemas_created_by FOREIGN KEY (created_by) REFERENCES public.users(id);


--
-- Name: product_schemas fk_product_schemas_product_id; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.product_schemas
    ADD CONSTRAINT fk_product_schemas_product_id FOREIGN KEY (product_id) REFERENCES public.products(id);


--
-- Name: product_schemas fk_product_schemas_updated_by; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.product_schemas
    ADD CONSTRAINT fk_product_schemas_updated_by FOREIGN KEY (updated_by) REFERENCES public.users(id);


--
-- Name: products fk_products_category_id; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.products
    ADD CONSTRAINT fk_products_category_id FOREIGN KEY (category_id) REFERENCES public.product_categories(id);


--
-- Name: quotation_items fk_quotation_items_product_id; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.quotation_items
    ADD CONSTRAINT fk_quotation_items_product_id FOREIGN KEY (product_id) REFERENCES public.products(id);


--
-- Name: quotation_items fk_quotation_items_quotation_id; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.quotation_items
    ADD CONSTRAINT fk_quotation_items_quotation_id FOREIGN KEY (quotation_id) REFERENCES public.quotations(id);


--
-- Name: quotations fk_quotations_party_id; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.quotations
    ADD CONSTRAINT fk_quotations_party_id FOREIGN KEY (party_id) REFERENCES public.parties(id);


--
-- Name: reminders fk_reminders_created_by; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.reminders
    ADD CONSTRAINT fk_reminders_created_by FOREIGN KEY (created_by) REFERENCES public.users(id);


--
-- Name: reminders fk_reminders_party_id; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.reminders
    ADD CONSTRAINT fk_reminders_party_id FOREIGN KEY (party_id) REFERENCES public.parties(id);


--
-- Name: reminders fk_reminders_store_id; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.reminders
    ADD CONSTRAINT fk_reminders_store_id FOREIGN KEY (store_id) REFERENCES public.stores(id);


--
-- Name: reminders fk_reminders_updated_by; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.reminders
    ADD CONSTRAINT fk_reminders_updated_by FOREIGN KEY (updated_by) REFERENCES public.users(id);


--
-- Name: sessions fk_sessions_user_id; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.sessions
    ADD CONSTRAINT fk_sessions_user_id FOREIGN KEY (user_id) REFERENCES public.users(id);


--
-- Name: stock_transfers fk_stock_transfers_created_by; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.stock_transfers
    ADD CONSTRAINT fk_stock_transfers_created_by FOREIGN KEY (created_by) REFERENCES public.users(id);


--
-- Name: stock_transfers fk_stock_transfers_public_transaction_id; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.stock_transfers
    ADD CONSTRAINT fk_stock_transfers_public_transaction_id FOREIGN KEY (purchase_transaction_id) REFERENCES public.transactions(id);


--
-- Name: stock_transfers fk_stock_transfers_receiver_store_id; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.stock_transfers
    ADD CONSTRAINT fk_stock_transfers_receiver_store_id FOREIGN KEY (receiver_store_id) REFERENCES public.stores(id);


--
-- Name: stock_transfers fk_stock_transfers_seal_transaction_id; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.stock_transfers
    ADD CONSTRAINT fk_stock_transfers_seal_transaction_id FOREIGN KEY (sale_transaction_id) REFERENCES public.transactions(id);


--
-- Name: stock_transfers fk_stock_transfers_sender_store_id; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.stock_transfers
    ADD CONSTRAINT fk_stock_transfers_sender_store_id FOREIGN KEY (sender_store_id) REFERENCES public.stores(id);


--
-- Name: stock_transfers fk_stock_transfers_updated_by; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.stock_transfers
    ADD CONSTRAINT fk_stock_transfers_updated_by FOREIGN KEY (updated_by) REFERENCES public.users(id);


--
-- Name: account_transactions fk_store_account_transactions_created_by; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.account_transactions
    ADD CONSTRAINT fk_store_account_transactions_created_by FOREIGN KEY (created_by) REFERENCES public.users(id);


--
-- Name: accounts fk_store_accounts_created_by; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.accounts
    ADD CONSTRAINT fk_store_accounts_created_by FOREIGN KEY (created_by) REFERENCES public.users(id);


--
-- Name: accounts fk_store_accounts_store_id; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.accounts
    ADD CONSTRAINT fk_store_accounts_store_id FOREIGN KEY (store_id) REFERENCES public.stores(id);


--
-- Name: accounts fk_store_accounts_updated_by; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.accounts
    ADD CONSTRAINT fk_store_accounts_updated_by FOREIGN KEY (updated_by) REFERENCES public.users(id);


--
-- Name: transaction_items fk_transaction_items_product_id; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.transaction_items
    ADD CONSTRAINT fk_transaction_items_product_id FOREIGN KEY (product_id) REFERENCES public.products(id);


--
-- Name: transaction_items fk_transaction_items_transaction_id; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.transaction_items
    ADD CONSTRAINT fk_transaction_items_transaction_id FOREIGN KEY (transaction_id) REFERENCES public.transactions(id);


--
-- Name: transactions fk_transactions_party_id; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.transactions
    ADD CONSTRAINT fk_transactions_party_id FOREIGN KEY (party_id) REFERENCES public.parties(id);


--
-- Name: transactions fk_transactions_stock_transfer_id; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.transactions
    ADD CONSTRAINT fk_transactions_stock_transfer_id FOREIGN KEY (stock_transfer_id) REFERENCES public.stock_transfers(id);


--
-- Name: transactions fk_transactions_store_id; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.transactions
    ADD CONSTRAINT fk_transactions_store_id FOREIGN KEY (store_id) REFERENCES public.stores(id);


--
-- Name: transactions fk_transactions_updated_by; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.transactions
    ADD CONSTRAINT fk_transactions_updated_by FOREIGN KEY (updated_by) REFERENCES public.users(id);


--
-- Name: user_permissions fk_user_permissions_store_id; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.user_permissions
    ADD CONSTRAINT fk_user_permissions_store_id FOREIGN KEY (store_id) REFERENCES public.stores(id);


--
-- Name: user_permissions fk_user_permissions_user_id; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.user_permissions
    ADD CONSTRAINT fk_user_permissions_user_id FOREIGN KEY (user_id) REFERENCES public.users(id);


--
-- Name: new_arrival new_arrival_store_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.new_arrival
    ADD CONSTRAINT new_arrival_store_id_fkey FOREIGN KEY (store_id) REFERENCES public.stores(id);


--
-- Name: new_arrival new_arrival_transaction_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.new_arrival
    ADD CONSTRAINT new_arrival_transaction_id_fkey FOREIGN KEY (transaction_id) REFERENCES public.transactions(id);


--
-- Name: notifications notifications_product_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.notifications
    ADD CONSTRAINT notifications_product_id_fkey FOREIGN KEY (product_id) REFERENCES public.products(id);


--
-- Name: notifications notifications_store_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.notifications
    ADD CONSTRAINT notifications_store_id_fkey FOREIGN KEY (store_id) REFERENCES public.stores(id);


--
-- Name: order_items order_items_order_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.order_items
    ADD CONSTRAINT order_items_order_id_fkey FOREIGN KEY (order_id) REFERENCES public.orders(id) ON DELETE CASCADE;


--
-- Name: order_items order_items_product_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.order_items
    ADD CONSTRAINT order_items_product_id_fkey FOREIGN KEY (product_id) REFERENCES public.products(id);


--
-- Name: orders orders_party_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.orders
    ADD CONSTRAINT orders_party_id_fkey FOREIGN KEY (party_id) REFERENCES public.parties(id) ON DELETE CASCADE;


--
-- Name: orders orders_store_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.orders
    ADD CONSTRAINT orders_store_id_fkey FOREIGN KEY (store_id) REFERENCES public.stores(id) ON DELETE CASCADE;


--
-- Name: orders orders_transaction_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.orders
    ADD CONSTRAINT orders_transaction_id_fkey FOREIGN KEY (transaction_id) REFERENCES public.transactions(id) ON DELETE SET NULL;


--
-- Name: orders orders_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.orders
    ADD CONSTRAINT orders_user_id_fkey FOREIGN KEY (user_id) REFERENCES public.users(id) ON DELETE CASCADE;


--
-- Name: sessions sessions_party_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.sessions
    ADD CONSTRAINT sessions_party_id_fkey FOREIGN KEY (party_id) REFERENCES public.parties(id);


--
-- PostgreSQL database dump complete
--

\unrestrict Ot91rDaQ1k3mhzs43ip039d2wVY4u3s5oMRfjzFTpv9ypuKnA7WrZHmyDanwOH0


--
-- Dbmate schema migrations
--

INSERT INTO public.schema_migrations (version) VALUES
    ('20240511164941'),
    ('20250516092322'),
    ('20250517092327'),
    ('20250519045718'),
    ('20250519062128'),
    ('20250520044633'),
    ('20250522042120'),
    ('20250526084845'),
    ('20250528104703'),
    ('20250529044038'),
    ('20250530123124'),
    ('20250531150442'),
    ('20250610035817'),
    ('20250703110832'),
    ('20250725051244'),
    ('20250827125621'),
    ('20250828101821'),
    ('20260131110000'),
    ('20260204123000'),
    ('20260210174024'),
    ('20260210180820'),
    ('20260211045022'),
    ('20260211084754'),
    ('20260211094426'),
    ('20260211153500'),
    ('20260211160500'),
    ('20260211165000'),
    ('20260211170000'),
    ('20260211181500'),
    ('20260211182000'),
    ('20260212105942'),
    ('20260212121300'),
    ('20260212123035'),
    ('20260218094000'),
    ('20260219093500'),
    ('20260220051349'),
    ('20260220062714'),
    ('20260223051500'),
    ('20260224103542'),
    ('20260224121500'),
    ('20260224122500'),
    ('20260224191000'),
    ('20260224201500'),
    ('20260224201600'),
    ('20260225012000'),
    ('20260227131112'),
    ('20260228012856'),
    ('20260228105944'),
    ('20260228112708'),
    ('20260303074500');

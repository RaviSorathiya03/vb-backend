-- migrate:up


create table employees (
  id uuid DEFAULT gen_random_uuid() NOT NULL,
  store_id uuid not null,
  name varchar(255) NOT NULL,
  phone_number varchar(20) NOT NULL,
  address text,
  job_title varchar(255) NOT NULL,
  balance numeric(12,2) DEFAULT 0 NOT NULL,
  daily_salary numeric(12,2) DEFAULT 0 NOT NULL,
  created_at timestamptz default now(),
  updated_at timestamptz default now(),
  created_by uuid not null,
  updated_by uuid not null,
  constraint pk_employees primary key (id),
  constraint fk_employees_created_by foreign key (created_by) references users(id),
  constraint fk_employees_updated_by foreign key (updated_by) references users(id),
  constraint fk_employees_store_id foreign key (store_id) references stores(id)
);

create table employee_attendance (
  employee_id uuid not null,
  date date not null,
  day_count numeric(3,2) default 1 not null,
  day_salary numeric(12,2) default 0 not null,
  remark text,
  created_at timestamptz default now(),
  created_by uuid not null,
  constraint pk_employee_attendance primary key (employee_id, date),
  constraint fk_employee_attendance_employee_id foreign key (employee_id) references employees(id),
  constraint fk_employee_attendance_created_by foreign key (created_by) references users(id)
);


alter table account_transactions add column associated_employee_id uuid;
alter table account_transactions add constraint fk_account_transactions_associated_employee_id foreign key (associated_employee_id) references employees(id);

alter table account_transactions drop constraint cc_store_account_transactions_category;
alter table account_transactions add constraint cc_store_account_transactions_category check (
  category in ('party_payment', 'expense', 'other', 'employee_payment')
);






-- migrate:down


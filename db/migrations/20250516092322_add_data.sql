-- migrate:up

insert into users (name, phone_number, password, is_root_user)
values ('root', '1234567890', '$2b$07$rpybFKUMA5wfGkTR4pdadORuIuzenGchgtMXbiLrvw9CbRGEGiZ/6', true);


-- migrate:down


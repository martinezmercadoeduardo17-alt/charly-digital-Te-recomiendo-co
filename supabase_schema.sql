-- CHarly Digital: esquema inicial para Supabase.
-- Ejecuta este archivo en Supabase > SQL Editor > New query.
-- Seguridad: los clientes solo pueden consultar sus propios datos.
-- El rol admin se asigna en Auth > Users > usuario > app_metadata: {"role":"admin"}.

create extension if not exists pgcrypto;

create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text not null,
  phone text not null,
  email text,
  whatsapp_consent boolean not null default false,
  current_stamps integer not null default 0 check (current_stamps between 0 and 3),
  created_at timestamptz not null default now()
);

create table if not exists public.visits (
  id uuid primary key default gen_random_uuid(),
  customer_id uuid not null references public.profiles(id) on delete cascade,
  services text[] not null,
  stamp_number integer not null check (stamp_number between 1 and 4),
  created_by uuid not null references auth.users(id),
  created_at timestamptz not null default now()
);

create table if not exists public.rewards (
  id uuid primary key default gen_random_uuid(),
  customer_id uuid not null references public.profiles(id) on delete cascade,
  code text not null unique,
  reward_name text not null default 'Sushi o ramen acompañado de una soda',
  partner_name text not null default 'Drive Back Coffee',
  status text not null default 'pending' check (status in ('pending','redeemed','expired')),
  created_at timestamptz not null default now(),
  redeemed_at timestamptz,
  redeemed_by uuid references auth.users(id)
);

create index if not exists visits_customer_created_idx on public.visits(customer_id, created_at desc);
create index if not exists rewards_customer_status_idx on public.rewards(customer_id, status);

-- Crear perfil automáticamente al registrarse.
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public
as $$
begin
  insert into public.profiles(id, full_name, phone, email, whatsapp_consent)
  values (
    new.id,
    coalesce(new.raw_user_meta_data->>'full_name','Cliente'),
    coalesce(new.raw_user_meta_data->>'phone',''),
    new.email,
    coalesce((new.raw_user_meta_data->>'whatsapp_consent')::boolean,false)
  );
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created after insert on auth.users
for each row execute procedure public.handle_new_user();

-- RLS
alter table public.profiles enable row level security;
alter table public.visits enable row level security;
alter table public.rewards enable row level security;

create policy "customer reads own profile or admin reads all"
on public.profiles for select to authenticated
using (id = auth.uid() or (auth.jwt()->'app_metadata'->>'role') = 'admin');

create policy "customer updates own contact details"
on public.profiles for update to authenticated
using (id = auth.uid())
with check (id = auth.uid());

create policy "customer reads own visits or admin reads all"
on public.visits for select to authenticated
using (customer_id = auth.uid() or (auth.jwt()->'app_metadata'->>'role') = 'admin');

create policy "customer reads own rewards or admin reads all"
on public.rewards for select to authenticated
using (customer_id = auth.uid() or (auth.jwt()->'app_metadata'->>'role') = 'admin');

-- Los clientes no pueden insertar visitas ni premios directamente.
-- Solo las funciones seguras de abajo pueden modificarlos.
revoke insert, update, delete on public.visits from anon, authenticated;
revoke insert, update, delete on public.rewards from anon, authenticated;
revoke update on public.profiles from anon, authenticated;
grant select on public.profiles, public.visits, public.rewards to authenticated;

create or replace function public.award_visit(p_customer_id uuid, p_services text[])
returns jsonb language plpgsql security definer set search_path = public
as $$
declare
  v_count integer;
  v_stamp integer;
  v_reward_code text;
  v_allowed constant text[] := array['Rotación de llantas','Parche','Inyección','Cambio de llanta','Compra de llanta','Sellado'];
begin
  if (auth.jwt()->'app_metadata'->>'role') <> 'admin' then
    raise exception 'No tienes permisos para otorgar sellos.';
  end if;
  if p_services is null or cardinality(p_services) = 0 then
    raise exception 'Selecciona al menos un servicio válido.';
  end if;
  if exists (select 1 from unnest(p_services) s where not (s = any(v_allowed))) then
    raise exception 'La visita contiene un servicio no participante.';
  end if;

  select current_stamps into v_count from profiles where id = p_customer_id for update;
  if not found then raise exception 'No se encontró al cliente.'; end if;

  v_stamp := v_count + 1;
  insert into visits(customer_id, services, stamp_number, created_by)
  values (p_customer_id, p_services, v_stamp, auth.uid());

  if v_stamp >= 4 then
    v_reward_code := 'CH-' || upper(substr(replace(gen_random_uuid()::text,'-',''),1,8));
    insert into rewards(customer_id, code) values (p_customer_id, v_reward_code);
    update profiles set current_stamps = 0 where id = p_customer_id;
    return jsonb_build_object('ok',true,'stamp_number',4,'reward_code',v_reward_code,'message','Premio desbloqueado');
  else
    update profiles set current_stamps = v_stamp where id = p_customer_id;
    return jsonb_build_object('ok',true,'stamp_number',v_stamp,'reward_code',null,'message','Sello registrado');
  end if;
end;
$$;

create or replace function public.redeem_reward(p_reward_id uuid)
returns jsonb language plpgsql security definer set search_path = public
as $$
begin
  if (auth.jwt()->'app_metadata'->>'role') <> 'admin' then
    raise exception 'No tienes permisos para canjear premios.';
  end if;
  update rewards set status='redeemed', redeemed_at=now(), redeemed_by=auth.uid()
  where id=p_reward_id and status='pending';
  if not found then raise exception 'El premio no existe o ya fue canjeado.'; end if;
  return jsonb_build_object('ok',true,'message','Premio canjeado');
end;
$$;

revoke all on function public.award_visit(uuid,text[]) from public;
revoke all on function public.redeem_reward(uuid) from public;
grant execute on function public.award_visit(uuid,text[]) to authenticated;
grant execute on function public.redeem_reward(uuid) to authenticated;

-- Removed members kept their app_metadata role, so their JWTs kept access.
-- Roles now come live from allowed_users; removal also ends their sessions.

-- Security definer: allowed_users' own policy calls this, so it can't use RLS.
create or replace function public.jwt_role()
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(
    (select a.role from public.allowed_users a where a.phone_number = public.jwt_phone()),
    ''
  );
$$;

create or replace function public.allowed_users_revoke_access()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op = 'UPDATE' then
    if new.phone_number is not distinct from old.phone_number then
      return new;
    end if;
  end if;

  update auth.users
    set raw_app_meta_data = coalesce(raw_app_meta_data, '{}'::jsonb) - 'role'
    where public.normalize_phone(phone) = old.phone_number;

  -- Best effort: jwt_role() already denies access, so never block the removal.
  begin
    delete from auth.sessions
      where user_id in (
        select id from auth.users where public.normalize_phone(phone) = old.phone_number
      );
  exception when others then
    raise warning 'Could not end sessions for %: %', old.phone_number, sqlerrm;
  end;

  if tg_op = 'DELETE' then
    return old;
  end if;
  return new;
end;
$$;

create trigger allowed_users_revoke_access_trigger
  after delete or update of phone_number on public.allowed_users
  for each row execute function public.allowed_users_revoke_access();

-- Clean up anyone already removed before this migration.
update auth.users u
  set raw_app_meta_data = u.raw_app_meta_data - 'role'
  where u.raw_app_meta_data ? 'role'
    and not exists (
      select 1 from public.allowed_users a where a.phone_number = public.normalize_phone(u.phone)
    );

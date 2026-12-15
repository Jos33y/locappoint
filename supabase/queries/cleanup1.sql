-- cleanup1: removes femtos-barbearia, trimline-grooming and trovarcis-repair with everything linked to them.
-- Copies every affected row into schema backup_20261215 first. Stops and changes nothing if the list differs from the preview.
begin;

create schema backup_20261215;

do $$
declare
  doomed uuid[];
  r record;
  n int;
  t text;
begin
  select array_agg(id) into doomed
  from public.businesses
  where not coalesce(is_review, false) and slug not in ('thebrickdev', 'aivideomafia');

  if (select array_agg(slug order by slug) from public.businesses where id = any(doomed))
     is distinct from array['femtos-barbearia', 'trimline-grooming', 'trovarcis-repair'] then
    raise exception 'cleanup1: the businesses to delete are not the three from the preview. Nothing was changed.';
  end if;

  execute format('create table backup_20261215.businesses as select * from public.businesses where id = any(%L::uuid[])', doomed);

  -- Tables that point at the three businesses.
  for r in
    select c.conrelid::regclass::text as child, a.attname::text as col
    from pg_constraint c
    join pg_attribute a on a.attrelid = c.conrelid and a.attnum = c.conkey[1]
    where c.contype = 'f' and c.connamespace = 'public'::regnamespace and c.confrelid = 'public.businesses'::regclass
  loop
    t := left(r.child || '__' || r.col, 63);
    execute format('create table backup_20261215.%I as select * from public.%I where %I = any(%L::uuid[])', t, r.child, r.col, doomed);
  end loop;

  -- Tables that point at those rows (bookings, chat, calls, payments and the rest).
  for r in
    select c2.conrelid::regclass::text as child, a2.attname::text as col,
           c1.conrelid::regclass::text as parent, a1.attname::text as parent_col, ar.attname::text as ref_col
    from pg_constraint c1
    join pg_attribute a1 on a1.attrelid = c1.conrelid and a1.attnum = c1.conkey[1]
    join pg_constraint c2 on c2.contype = 'f' and c2.confrelid = c1.conrelid and c2.connamespace = 'public'::regnamespace
    join pg_attribute a2 on a2.attrelid = c2.conrelid and a2.attnum = c2.conkey[1]
    join pg_attribute ar on ar.attrelid = c2.confrelid and ar.attnum = c2.confkey[1]
    where c1.contype = 'f' and c1.connamespace = 'public'::regnamespace and c1.confrelid = 'public.businesses'::regclass
      and c1.conrelid <> 'public.businesses'::regclass
  loop
    t := left(r.child || '__' || r.col || '__via_' || r.parent || '_' || r.parent_col, 63);
    execute format(
      'create table if not exists backup_20261215.%I as select * from public.%I where %I in (select %I from public.%I where %I = any(%L::uuid[]))',
      t, r.child, r.col, r.ref_col, r.parent, r.parent_col, doomed);
  end loop;

  delete from public.businesses where id = any(doomed);
  get diagnostics n = row_count;
  if n <> 3 then
    raise exception 'cleanup1: expected to delete 3 businesses, got %. Nothing was changed.', n;
  end if;

  if (select count(*) from public.businesses where slug in ('thebrickdev', 'aivideomafia') or is_review) < 3 then
    raise exception 'cleanup1: a business that should stay is missing. Nothing was changed.';
  end if;
end $$;

commit;

-- Verify: what is left, and what the backup holds.
select 'left' as what, slug as name, business_name as detail
from public.businesses
union all
select 'backup', table_name, ''
from information_schema.tables
where table_schema = 'backup_20261215'
order by 1 desc, 2;

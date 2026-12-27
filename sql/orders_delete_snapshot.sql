-- لقطة كاملة للطلب قبل أي حذف (طلب أو بنوده أو بيانات تواصله أو مدفوعاته).
-- المشكلة القديمة: اللقطة كانت في trigger AFTER DELETE على orders، والتنضيف بيمسح
-- order_items و sm_order_contact الأول، فكانت اللقطة بتطلع بنود فاضية وبيانات تواصل فاضية.
-- الحل: اللقطة بتتاخد BEFORE DELETE من أول جدول يتلمس، فأي ترتيب حذف بيدي نفس النتيجة.

create or replace function public.sm_order_snapshot(p_order text)
returns void
language plpgsql
security definer
set search_path to 'public'
as $fn$
declare
  v_row jsonb; v_items jsonb; v_contact jsonb; v_pays jsonb; v_email text; v_done boolean;
begin
  select to_jsonb(o) into v_row from public.orders o where o.id = p_order;
  if v_row is null then return; end if;

  -- نسخة واحدة بس لكل طلب في الدقايق العشر الأخيرة (البنود بتتحذف صف صف)
  select exists(
    select 1 from public.admin_audit a
     where a.action = 'order_delete_snapshot'
       and position(p_order in coalesce(a.detail,'')) > 0
       and a.created_at > now() - interval '10 minutes'
  ) into v_done;
  if v_done then return; end if;

  select coalesce(jsonb_agg(to_jsonb(i) order by i.position), '[]'::jsonb) into v_items
    from public.order_items i where i.order_id = p_order;
  select to_jsonb(c) into v_contact from public.sm_order_contact c where c.order_id = p_order limit 1;
  select coalesce(jsonb_agg(to_jsonb(p) order by p.paid_at), '[]'::jsonb) into v_pays
    from public.payments p where p.order_id = p_order;

  v_email := coalesce(
    (select email from public.sm_profiles where user_id = auth.uid()),
    nullif(current_setting('request.jwt.claims', true)::jsonb ->> 'email', '')
  );

  insert into public.admin_audit(actor, actor_email, action, target, detail)
  values (auth.uid(), v_email, 'order_delete_snapshot', null,
    'لقطة حذف ' || p_order || ': ' || jsonb_build_object(
      'at', now(),
      'order', v_row,
      'items', v_items,
      'contact', coalesce(v_contact, '{}'::jsonb),
      'payments', v_pays
    )::text);
end
$fn$;

create or replace function public.sm_order_snapshot_on_delete()
returns trigger language plpgsql security definer set search_path to 'public' as $fn$
begin
  perform public.sm_order_snapshot(old.id);
  return old;
end
$fn$;

create or replace function public.sm_order_child_snapshot_on_delete()
returns trigger language plpgsql security definer set search_path to 'public' as $fn$
begin
  if old.order_id is not null then
    perform public.sm_order_snapshot(old.order_id::text);
  end if;
  return old;
end
$fn$;

drop trigger if exists sm_order_snap_before_del on public.orders;
create trigger sm_order_snap_before_del before delete on public.orders
  for each row execute function public.sm_order_snapshot_on_delete();

drop trigger if exists sm_order_items_snap_before_del on public.order_items;
create trigger sm_order_items_snap_before_del before delete on public.order_items
  for each row execute function public.sm_order_child_snapshot_on_delete();

drop trigger if exists sm_order_contact_snap_before_del on public.sm_order_contact;
create trigger sm_order_contact_snap_before_del before delete on public.sm_order_contact
  for each row execute function public.sm_order_child_snapshot_on_delete();

drop trigger if exists sm_payments_snap_before_del on public.payments;
create trigger sm_payments_snap_before_del before delete on public.payments
  for each row execute function public.sm_order_child_snapshot_on_delete();

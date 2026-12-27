-- حذف طلبات المقاس المخصوص وطلبات الإعلانات — بصلاحية موظف، ومن غير أي تغيير في الجداول.
-- الاتنين SECURITY DEFINER زي sm_order_delete: بيتأكدوا من المستخدم وصلاحيته الأول، وبعدها يمسحوا الصف.
-- ملفات الطلب في التخزين بتتمسح من اللوحة قبل نداء الدالة (storage API مش متاح من SQL).

CREATE OR REPLACE FUNCTION public.sm_custom_request_delete(p_id text)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
declare
  v_role text;
  v_n int;
  v_exists boolean;
begin
  if auth.uid() is null then raise exception 'لازم تسجيل دخول'; end if;
  select role into v_role from public.profiles where id = auth.uid();
  if coalesce(v_role, '') <> 'owner' then
    if not public.has_perm('orders_delete') and not public.has_perm('orders_update') then
      raise exception 'مالكش صلاحية حذف طلبات المقاس المخصوص';
    end if;
  end if;
  select true into v_exists from public.sm_custom_requests where id::text = p_id for update;
  if v_exists is null then raise exception 'الطلب مش موجود'; end if;
  delete from public.sm_custom_requests where id::text = p_id;
  get diagnostics v_n = row_count;
  return jsonb_build_object('ok', true, 'deleted', v_n);
end
$function$;

CREATE OR REPLACE FUNCTION public.sm_ad_request_delete(p_id text)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
declare
  v_role text;
  v_n int;
  v_exists boolean;
begin
  if auth.uid() is null then raise exception 'لازم تسجيل دخول'; end if;
  select role into v_role from public.profiles where id = auth.uid();
  if coalesce(v_role, '') <> 'owner' then
    if not public.has_perm('orders_delete') and not public.has_perm('orders_update') then
      raise exception 'مالكش صلاحية حذف طلبات الإعلانات';
    end if;
  end if;
  select true into v_exists from public.sm_ad_requests where id::text = p_id for update;
  if v_exists is null then raise exception 'الطلب مش موجود'; end if;
  delete from public.sm_ad_requests where id::text = p_id;
  get diagnostics v_n = row_count;
  return jsonb_build_object('ok', true, 'deleted', v_n);
end
$function$;

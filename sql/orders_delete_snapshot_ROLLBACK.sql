-- تعريف ما كان منشورًا قبل التغيير (2026-12-28) — للرجوع لو احتجناه
CREATE OR REPLACE FUNCTION public.sm_audit_order_delete() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $function$
declare v_email text; v_items jsonb; v_contact jsonb; v_full jsonb;
begin
 v_email := coalesce((select email from public.sm_profiles where user_id=auth.uid()), nullif(current_setting('request.jwt.claims',true)::jsonb->>'email',''));
 begin
  select coalesce(jsonb_agg(jsonb_build_object('position',i.position,'product_id',i.product_id,'name',i.product_name,'qty',i.qty,'unit',i.qty_unit,'unit_price',case when coalesce(i.qty,0)>0 and coalesce(i.line_total,0)>0 then round(i.line_total/i.qty,2) end,'line_total',i.line_total,'print_on',i.print_on,'print_option',i.print_option_name,'print_faces',i.print_faces,'print_colors',i.print_colors,'file',i.file_name) order by i.position),'[]'::jsonb) into v_items from public.order_items i where i.order_id = old.id;
  select jsonb_build_object('phone',c.phone,'address',c.address) into v_contact from public.sm_order_contact c where c.order_id = old.id;
  v_full := jsonb_build_object('id',old.id,'status',old.status,'created_at',old.created_at,'user_id',old.user_id,'customer_name',old.customer_name,'customer_phone',old.customer_phone,'item_count',old.item_count,'subtotal',old.subtotal,'print_total',old.print_total,'design_total',old.design_total,'shipping_amount',old.shipping_amount,'contact',coalesce(v_contact,'{}'::jsonb),'items',coalesce(v_items,'[]'::jsonb));
  insert into public.admin_audit(actor, actor_email, action, target, detail) values (auth.uid(), v_email, 'order_delete', null, 'حذف أوردر '||old.id||' — '||coalesce(old.customer_name,'')||' — '||coalesce(old.status,'')||' — المجموع '||coalesce(old.subtotal,0)::text||' — نسخة كاملة قبل الحذف: '||v_full::text);
 exception when others then raise warning 'order_delete audit failed: %', sqlerrm; end;
 return old;
end $function$;

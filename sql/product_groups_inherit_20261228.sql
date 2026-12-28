-- 2026-12-28: أعمدة الوراثة على الأقسام (product_groups)
-- كلها NULL افتراضيًا، من غير أي default ومن غير backfill — عشان مفيش منتج موجود يتغيّر.
-- الأنواع مطابقة لأعمدة products عشان النقل يبقى مباشر:
--   print_option_ids على products من نوع text[] (مش jsonb)
--   print_min / print_faces_max على products من نوع integer
alter table public.product_groups
  add column if not exists print_enabled      boolean,
  add column if not exists print_mode         text,
  add column if not exists print_required     boolean,
  add column if not exists print_min          integer,
  add column if not exists print_color_names  boolean,
  add column if not exists print_faces_max    integer,
  add column if not exists print_option_ids   text[],
  add column if not exists min_qty            numeric,
  add column if not exists step               numeric,
  add column if not exists unit_kind          text,
  add column if not exists pricing_mode       text,
  add column if not exists tiers              jsonb,
  add column if not exists qty_discounts      jsonb,
  add column if not exists design_fee_layout  numeric,
  add column if not exists design_fee_logo    numeric,
  add column if not exists design_extra_price numeric,
  add column if not exists custom_size_enabled boolean;

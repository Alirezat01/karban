-- ═════════════════════════════════════════════════════════════════════════════
-- M320000 — اصلاح واحد و قیمت خدمات مشاوره تلفنی (جدول services)
-- ─────────────────────────────────────────────────────────────────────────────
-- مشکل گزارش‌شده:
--   ۱) کارت «مشاوره تلفنی روابط کار» عنوان/توضیح ۳۰ دقیقه دارد ولی unit آن
--      «20دقیقه» (بدون فاصله و با عدد نادرست) است.
--   ۲) کارت «مشاوره تلفنی مالی» با رقم انگلیسی «20 دقیقه» نمایش داده می‌شود.
--   ۳) ستون price متنی است و ممکن است قیمت خراب (مثل «۸۹۰۰ ریال» — سه صفر
--      جاافتاده) در دیتابیس باقی مانده باشد.
--
-- منبع مقادیر مرجع: servicePlans در src/data/config.ts (priceIrr — ریال):
--   «مشاوره تلفنی روابط کار ۳۰ دقیقه» → 8,900,000 ریال
--   «مشاوره تلفنی مالی و مالیاتی ۲۰ دقیقه» → 10,000,000 ریال
--
-- این فایل idempotent است (IS DISTINCT FROM؛ اجرای مکرر تغییری اعمال نمی‌کند).
-- WHERE با ILIKE روی عنوان نوشته شده تا به id وابسته نباشد.
-- اجرا: Supabase SQL Editor توسط مالک.
-- ═════════════════════════════════════════════════════════════════════════════

-- ۱) پیش‌نمایش ردیف‌های هدف
select id, title, unit, price
  from public.services
 where title ilike '%مشاوره تلفنی روابط کار%'
    or title ilike '%مشاوره تلفنی مالی%';

-- ۲) اصلاح unit — ارقام فارسی با فاصلهٔ استاندارد، هم‌راستا با عنوان هر سرویس
update public.services
   set unit = '۳۰ دقیقه'
 where title ilike '%مشاوره تلفنی روابط کار%'
   and unit is distinct from '۳۰ دقیقه';

update public.services
   set unit = '۲۰ دقیقه'
 where title ilike '%مشاوره تلفنی مالی%'
   and unit is distinct from '۲۰ دقیقه';

-- ۳) هماهنگ‌سازی قیمت با مرجع servicePlans در src/data/config.ts
--    (قیمت خراب «۸۹۰۰ ریال» → 8,900,000 ریال و ...)
--    اگر مالک عمداً قیمت جدیدی در پنل ادمین ثبت کرده و با config.ts فرق دارد،
--    این دو UPDATE را اجرا نکند یا مقدار هدف را ویرایش کند.
update public.services
   set price = '8,900,000'
 where title ilike '%مشاوره تلفنی روابط کار%'
   and price is distinct from '8,900,000';

update public.services
   set price = '10,000,000'
 where title ilike '%مشاوره تلفنی مالی%'
   and price is distinct from '10,000,000';

-- ۴) POSTCHECK — وضعیت نهایی هر دو سرویس
do $$
declare
  r record;
  v_bad int;
begin
  for r in
    select title, unit, price
      from public.services
     where title ilike '%مشاوره تلفنی روابط کار%'
        or title ilike '%مشاوره تلفنی مالی%'
  loop
    raise notice 'POSTCHECK: % | unit=% | price=%', r.title, r.unit, r.price;
  end loop;

  select count(*) into v_bad
    from public.services
   where (title ilike '%مشاوره تلفنی روابط کار%' and (unit is distinct from '۳۰ دقیقه' or price is distinct from '8,900,000'))
      or (title ilike '%مشاوره تلفنی مالی%' and (unit is distinct from '۲۰ دقیقه' or price is distinct from '10,000,000'));

  if v_bad = 0 then
    raise notice 'POSTCHECK OK: unit و قیمت هر دو سرویس هماهنگ است.';
  else
    raise warning 'POSTCHECK FAIL: % ردیف هنوز ناهماهنگ است', v_bad;
  end if;
end $$;

-- ═════════════════════════════════════════════════════════════════════════════
-- M310000 — هماهنگ‌سازی تنظیمات نسخهٔ آزمایشی حسابداری (app_settings → acc_config)
-- ─────────────────────────────────────────────────────────────────────────────
-- مشکل گزارش‌شده:
--   کارت پلن آزمایشی سقف صورتحساب را از cfg.trial_invoice_limit می‌خواند، ولی
--   مقدار واقعی در دیتابیس نامشخص است و جدول مقایسه/متن‌های ثابت عدد دیگری
--   نشان می‌دادند. روز آزمایشی هم از ۱۴ به ۱۰ تغییر کرده است (DEFAULT_ACC_CONFIG).
--
-- منبع حقیقت UI: src/lib/acc/config.ts → fetchAccConfig()
--   جدول: app_settings | کلید: acc_config | ستون: value (jsonb)
-- مقادیر هدف (هماهنگ با DEFAULT_ACC_CONFIG):
--   trial_days = 10
--   trial_invoice_limit = 20
--
-- این فایل idempotent است؛ اجرای مکرر همان مقادیر را بازنویسی می‌کند و تغییری
-- اعمال نمی‌کند. اگر ردیف acc_config اصلاً وجود نداشته باشد، UPDATE ردیفی
-- نمی‌بیند و اپ به‌طور خودکار از DEFAULT همان اعداد استفاده می‌کند.
-- اجرا: Supabase SQL Editor توسط مالک.
-- ═════════════════════════════════════════════════════════════════════════════

-- ۱) پیش‌نمایش مقدار فعلی (قبل از تغییر)
select key,
       value ->> 'trial_days'           as trial_days_now,
       value ->> 'trial_invoice_limit'  as trial_invoice_limit_now
  from public.app_settings
 where key = 'acc_config';

-- ۲) تنظیم مقادیر هدف با jsonb_set (بدون دست‌زدن به بقیهٔ کلیدهای value)
update public.app_settings
   set value = jsonb_set(
                 jsonb_set(
                   coalesce(value, '{}'::jsonb),
                   '{trial_days}',
                   '10'::jsonb,
                   true
                 ),
                 '{trial_invoice_limit}',
                 '20'::jsonb,
                 true
               )
 where key = 'acc_config'
   and (value ->> 'trial_days' is distinct from '10'
        or value ->> 'trial_invoice_limit' is distinct from '20');

-- ۳) POSTCHECK — مقدار نهایی باید دقیقاً هدف باشد
do $$
declare
  v_days text;
  v_limit text;
  v_rows int;
begin
  select count(*) into v_rows from public.app_settings where key = 'acc_config';
  if v_rows = 0 then
    raise notice 'POSTCHECK: ردیف acc_config در app_settings وجود ندارد — اپ از DEFAULT_ACC_CONFIG (trial_days=10، trial_invoice_limit=20) استفاده می‌کند؛ مشکلی نیست.';
  else
    select value ->> 'trial_days', value ->> 'trial_invoice_limit'
      into v_days, v_limit
      from public.app_settings
     where key = 'acc_config';
    if v_days = '10' and v_limit = '20' then
      raise notice 'POSTCHECK OK: trial_days=% ، trial_invoice_limit=%', v_days, v_limit;
    else
      raise warning 'POSTCHECK FAIL: trial_days=% ، trial_invoice_limit=% — انتظار 10 و 20 بود', v_days, v_limit;
    end if;
  end if;
end $$;

-- ۴) یادآوری برای مالک:
--   تابع RPC «acc_start_trial» (که لایسنس آزمایشی می‌سازد) در مایگریشن‌های این
--   ریپو تعریف نشده — احتمالاً مستقیم در دیتابیس ساخته شده است. مالک باید
--   بررسی کند مدت لایسنسی که آن تابع می‌سازد از acc_config.trial_days خوانده
--   می‌شود یا عدد ثابت است (اگر ثابت «14 days» است، با تنظیم جدید ۱۰ روزه
--   ناسازگار می‌شود و باید به acc_config متصل شود).

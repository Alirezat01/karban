-- ═════════════════════════════════════════════════════════════════════════════
-- تشخیصی — خروجی‌های لازم برای مایگریت بعدی (رفع MD1 و PRM-6)
-- ─────────────────────────────────────────────────────────────────────────────
-- در SQL Editor سوپابیس اجرا کنید و «هر چهار ستون خروجی» را کپی و ارسال کنید.
-- نکته: SQL Editor فقط نتیجهٔ آخرین دستور را نمایش می‌دهد؛ پس دستورها را
-- یکی‌یکی اجرا کنید (یا همه را انتخاب و اجرا و هر بار خروجی را ذخیره کنید).
-- هیچ‌کدام داده‌ای تغییر نمی‌دهند — فقط گزارش.
-- ═════════════════════════════════════════════════════════════════════════════

-- ۱) تعریف تریگر تولید کد طرف‌حساب (برای رفع رقابت MD1 — ۲۰ درج هم‌زمان → کد تکراری)
select tgname, pg_get_triggerdef(t.oid) as trigger_def
from pg_trigger t
where t.tgrelid = 'public.acc_partners'::regclass
  and not t.tgisinternal;

-- ۲) تعریف زندهٔ توابع مجوز و صدور فاکتور (برای تشخیص PRM-6)
select proname, pg_get_functiondef(oid) as function_def
from pg_proc
where pronamespace = 'public'::regnamespace
  and proname in ('acc_issue_invoice', 'acc_perm_ok');

-- ۳) ساختار شمارندهٔ کدها (برای طراحی نسخهٔ قفل‌شدهٔ تولید کد)
select * from public.acc_code_counters limit 15;

-- ۴) ستون‌های جدول طرف‌حساب‌ها (ستون کد و مقدار پیش‌فرضش)
select column_name, data_type, column_default, is_nullable
from information_schema.columns
where table_schema = 'public' and table_name = 'acc_partners'
order by ordinal_position;

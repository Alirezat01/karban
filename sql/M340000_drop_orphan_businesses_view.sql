-- ════════════════════════════════════════════════════════════════════════════
-- M340000_drop_orphan_businesses_view.sql — کاربان، 2026-12-15
-- رفع هشدار Critical امنیتی Supabase — لینت 0010 «auth_users_exposed»
-- (ایمیل Supabase: «Critical issue: User data exposed through a view»)
-- اجرا: Dashboard پروژهٔ «کاربان» → SQL Editor → paste → Run
-- ════════════════════════════════════════════════════════════════════════════
--
-- علت هشدار: viewهای public در Postgres با سطح دسترسی «مالکِ view» اجرا می‌شوند
-- و عملاً RLS جدول‌های زیرین را دور می‌زنند. view زیر با LEFT JOIN روی auth.users
-- ستون owner_email (ایمیل مالک کسب‌وکار) را برمی‌گرداند و در M260000 با
-- «GRANT SELECT ... TO authenticated» به همهٔ کاربران لاگین‌کرده داده شده بود —
-- یعنی هر کاربر عادی می‌توانست ایمیل همهٔ مالکان کسب‌وکار را بخواند.
--
-- چرا DROP و نه اصلاح؟
--   • هیچ کدی در ریپو (فرانت، APIها، موتور حسابرسی، ورک‌فلوهای گیت‌هاب) از این
--     view استفاده نمی‌کند — grep کل مخزن فقط تعریفش در M260000 را نشان می‌دهد.
--   • حسابرسی C4 در lib-audit/audit-core.js خودش با service_role اسکن می‌کند و
--     گزارش کامل برای ادمین در site_secrets.acc_audit_report ذخیره می‌شود.
--   • اگر روزی پنل ادمین به این گزارش نیاز شد، باید با
--     «ALTER VIEW ... SET (security_invoker = on)» و GRANT فقط به نقش ادمین
--     بازساخته شود — نه با GRANT عمومی به authenticated.
--
-- اگر (که نباید) object دیگری به این view وابسته شده باشد، خطای dependency
-- می‌گیرید؛ فقط در همان حالت از «DROP VIEW ... CASCADE» استفاده کنید.

BEGIN;

DROP VIEW IF EXISTS public.acc_orphan_businesses;

-- ────────────────────────────────────────────────────────────────────────────
-- POSTCHECK — اگر view هنوز وجود داشته باشد، کل تراکنش برمی‌گردد
-- ────────────────────────────────────────────────────────────────────────────
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM pg_views
    WHERE schemaname = 'public' AND viewname = 'acc_orphan_businesses'
  ) THEN
    RAISE EXCEPTION 'POSTCHECK FAILED: view public.acc_orphan_businesses هنوز وجود دارد';
  END IF;
  RAISE NOTICE 'POSTCHECK: ✅ view public.acc_orphan_businesses حذف شد — نشتی ایمیل مالکان بسته شد';
END $$;

-- ────────────────────────────────────────────────────────────────────────────
-- DIAGNOSTIC — اگر هشدار auth_users_exposed بعد از این اجرا در داشبورد تکرار
-- شد، یعنی view دیگری (مثلاً مستقیم از داشبورد ساخته‌شده) auth.users را expose
-- می‌کند. خروجی زیر همان‌ها را نشان می‌دهد (همان منطق لینتر Supabase):
-- ────────────────────────────────────────────────────────────────────────────
DO $$
DECLARE r record;
BEGIN
  FOR r IN
    SELECT viewname FROM pg_views
    WHERE schemaname = 'public' AND definition ILIKE '%auth.users%'
  LOOP
    RAISE NOTICE 'DIAGNOSTIC: view «%» هنوز به auth.users اشاره می‌کند — باید بازبینی و حذف/امن‌سازی شود', r.viewname;
  END LOOP;
  RAISE NOTICE 'DIAGNOSTIC پایان — اگر NOTICEای دربارهٔ view بالا نیامد، دیگر view مشکل‌داری وجود ندارد';
END $$;

COMMIT;

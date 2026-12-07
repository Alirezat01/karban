-- ════════════════════════════════════════════════════════════════════════════
-- M330000_supabase_advisors_fix.sql — کاربان، 2026-12-07
-- رفع هشدارهای Security/Performance Advisor داشبورد Supabase (پنل اعلان‌ها)
-- اجرا: Dashboard پروژهٔ «کاربان» → SQL Editor → paste → Run
--
-- بخش ۱ و ۲ مکانیکی و کم‌ریسک‌اند و همین‌جا اجرا می‌شوند.
-- بخش ۳ و ۴ فقط DIAGNOSTIC هستند (خروجی را ببینید و طبق کامنت، الگوی اصلاح را
-- بعد از بازبینی دستی اعمال کنید — به‌صورت خودکار اجرا نمی‌شوند تا ریسک نباشد).
-- ════════════════════════════════════════════════════════════════════════════

-- ────────────────────────────────────────────────────────────────────────────
-- ۱) Function Search Path Mutable — public.set_updated_at
--    (هشدار لینکر: هر تابع باید search_path صریح داشته باشد)
--    چون امضای تابع را نمی‌دانیم، روی همهٔ overloadهای آن اعمال می‌شود.
--    search_path خالی امن است: pg_catalog همیشه ضمنی جست‌وجو می‌شود، پس
--    now() در بدنهٔ تابع بی‌تأثیر می‌ماند. رفتار تریگر تغییری نمی‌کند.
-- ────────────────────────────────────────────────────────────────────────────
DO $$
DECLARE r record;
BEGIN
  FOR r IN
    SELECT pg_get_function_identity_arguments(p.oid) AS args
    FROM pg_proc p
    JOIN pg_namespace n ON n.oid = p.pronamespace
    WHERE n.nspname = 'public' AND p.proname = 'set_updated_at'
  LOOP
    EXECUTE format('ALTER FUNCTION public.set_updated_at(%s) SET search_path = ''''', r.args);
    RAISE NOTICE 'search_path fixed for set_updated_at(%)', r.args;
  END LOOP;
END $$;

-- ────────────────────────────────────────────────────────────────────────────
-- ۲) Public Can Execute SECURITY DEFINER Function — public.handle_new_user()
--    این تابع فقط باید با تریگر روی auth.users اجرا شود؛ فراخوانی مستقیم از
--    anon/authenticated/PUBLIC لازم نیست. حذف EXECUTE فقط فراخوانی مستقیم را
--    می‌بندد و خود تریگر (که با مالک تابع اجرا می‌شود) بی‌تأثیر می‌ماند.
--    ⚠️ بعد از اجرا، یک‌بار ثبت‌نام تستی بزنید تا ساخت پروفایل چک شود.
-- ────────────────────────────────────────────────────────────────────────────
DO $$
DECLARE r record;
BEGIN
  FOR r IN
    SELECT pg_get_function_identity_arguments(p.oid) AS args
    FROM pg_proc p
    JOIN pg_namespace n ON n.oid = p.pronamespace
    WHERE n.nspname = 'public' AND p.proname = 'handle_new_user'
  LOOP
    EXECUTE format(
      'REVOKE EXECUTE ON FUNCTION public.handle_new_user(%s) FROM PUBLIC, anon, authenticated',
      r.args
    );
    RAISE NOTICE 'EXECUTE revoked from handle_new_user(%)', r.args;
  END LOOP;
END $$;

-- ────────────────────────────────────────────────────────────────────────────
-- ۳) DIAGNOSTIC — Auth RLS Initialization Plan (public.profiles)
--    پالیسی‌های profiles را می‌دهد؛ اگر داخل qual/with_check، auth.uid()
--    بدون پرانتزِ select آمده، الگوی زیر را اعمال کنید (بازنویسی پالیسی):
--
--      قبل:  using (exists (select 1 from public.profiles p where p.id = auth.uid() ...))
--      بعد:  using (exists (select 1 from public.profiles p where p.id = (select auth.uid()) ...))
--
--    یعنی auth.uid() داخل (select ...) بپیچد تا در init plan فقط یک‌بار محاسبه
--    شود نه به‌ازای هر ردیف. بعد از اعمال با EXPLAIN ANALYZE چک کنید.
--    (اگر خروجی این بخش را برایمان بفرستید، SQL دقیق بازنویسی پالیسی‌ها را می‌نویسیم.)
-- ────────────────────────────────────────────────────────────────────────────
SELECT schemaname, tablename, policyname, permissive, roles, cmd, qual, with_check
FROM pg_policies
WHERE schemaname = 'public' AND tablename = 'profiles';

-- ────────────────────────────────────────────────────────────────────────────
-- ۴) DIAGNOSTIC — Public Bucket Allows Listing (storage.media)
--    اگر «فهرست‌کردن همهٔ فایل‌ها» برای عموم لازم نیست (فقط نمایش تک‌فایل
--    با URL عمومی)، پالیسی SELECT عمومی باید روی پیشوند مسیر محدود شود.
--    تصمیم با مالک؛ بعد از تصمیم، خروجی زیر را مبنا بگذارید.
-- ────────────────────────────────────────────────────────────────────────────
SELECT name, public, file_size_limit, allowed_mime_types
FROM storage.buckets
WHERE name = 'media';

SELECT policyname, cmd, roles, qual, with_check
FROM pg_policies
WHERE schemaname = 'storage' AND tablename = 'objects'
  AND (qual LIKE '%media%' OR with_check LIKE '%media%');

-- الگوی اصلاح (نمونه — فقط بعد از بازبینی پالیسی فعلی اجرا شود):
--   DROP POLICY IF EXISTS "<نام پالیسی عمومی فعلی>" ON storage.objects;
--   CREATE POLICY "media public read (no listing)"
--     ON storage.objects FOR SELECT TO anon, authenticated
--     USING (bucket_id = 'media'
--            AND (storage.foldername(name))[1] = 'public');
--   (با این کار فقط اشیای داخل پوشهٔ public/ قابل خواندن‌اند و ریشه قابل فهرست نیست)
-- ════════════════════════════════════════════════════════════════════════════
-- پایان M330000

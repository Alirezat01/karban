-- ════════════════════════════════════════════════════════════════════════════
-- M350000_relock_direct_writes.sql — کاربان، 2026-12-15
-- بازاعمال قفل M150000: نوشتن مستقیم کلاینتی روی جداول دفتر/دوره فقط از RPC
-- اجرا: Dashboard پروژهٔ «کاربان» → SQL Editor → paste → Run
-- ════════════════════════════════════════════════════════════════════════════
--
-- چرا؟ سوئیت زندهٔ حسابداری (tests/acc) در اجرای ۱۵ دسامبر ۲۰۲۶ نشان داد که
-- قفلِ M150000 روی دیتابیس تولیدی اثر ندارد:
--   • JAT-5: INSERT مستقیم روی acc_journal پذیرفته شد (سرِسند آزمایشی #99990)
--   • FIS-4: UPSERT مستقیم روی acc_periods پذیرفته شد
--   • LGI-2: همان سرِسند بدونِ ردیف به‌عنوان یتیم گزارش شد
-- تشخیص: گرانت‌های نوشتن باز بودند و فقط RLS جلوی anon را می‌گرفت؛ کاربر
-- لاگین‌کردهٔ مالکِ کسب‌وکار می‌توانست مستقیم بنویسد. خطای anon هم «RLS policy»
-- بود نه «permission denied» — یعنی REVOKEهای خط ۱۵۸-۱۶۲ مایگریشن M150000
-- دیگر برقرار نیستند. محتمل‌ترین علت: بازسازی/رستور دیتابیس گرانت‌های
-- پیش‌فرض Supabase را برگردانده است (هیچ مایگریشن دیگری از این زنجیره GRANT
-- معکوسی ندارد — grep شده).
--
-- امن بودن revoke: هیچ کد فرانت به این جداول نمی‌نویسد (همهٔ ارجاع‌های
-- src/ به acc_journal/acc_journal_lines فقط .select هستند — بررسی ۱۵ دسامبر)
-- و سوئیت تست هم به‌جز پروب‌های انتظار-رد، مستقیم نمی‌نویسد؛ DELETE روی
-- acc_journal(_lines) عمداً باز می‌ماند چون backup-restore و deletion از آن
-- استفاده می‌کنند (ماتریس دقیقاً همان M150000 است).

BEGIN;

-- ────────────────────────────────────────────────────────────────────────────
-- ۱) بازاعمال قفل نوشتن مستقیم — همان ماتریس M150000 (+ anon برای دفاع دولایه)
-- ────────────────────────────────────────────────────────────────────────────
REVOKE INSERT, UPDATE ON public.acc_journal        FROM authenticated;
REVOKE INSERT, UPDATE ON public.acc_journal_lines  FROM authenticated;
REVOKE INSERT, UPDATE ON public.acc_entry_counters FROM authenticated;
REVOKE INSERT, UPDATE, DELETE ON public.acc_fiscal_years FROM authenticated;
REVOKE INSERT, UPDATE ON public.acc_periods        FROM authenticated;

REVOKE INSERT, UPDATE ON public.acc_journal        FROM anon;
REVOKE INSERT, UPDATE ON public.acc_journal_lines  FROM anon;
REVOKE INSERT, UPDATE ON public.acc_entry_counters FROM anon;
REVOKE INSERT, UPDATE, DELETE ON public.acc_fiscal_years FROM anon;
REVOKE INSERT, UPDATE ON public.acc_periods        FROM anon;

REVOKE INSERT, UPDATE ON public.acc_journal, public.acc_journal_lines,
  public.acc_entry_counters, public.acc_fiscal_years, public.acc_periods
FROM PUBLIC;

-- ────────────────────────────────────────────────────────────────────────────
-- ۲) پاکسازی هدفمند سرِسند یتیمِ حاصل از پروب JAT-5
--    نشان پروب همیشه entry_no = 99990 است و چون درج پذیرفته شده بود، یک
--    سرِسند بدونِ ردیف در دیتابیس مانده (یافتهٔ LGI-2). فقط سرِسندهای
--    بدونِ ردیف با همین نشان حذف می‌شوند — هیچ سرِسند دارای ردیف (دادهٔ
--    واقعی) دست نمی‌خورد.
-- ────────────────────────────────────────────────────────────────────────────
DO $$
DECLARE n int; r record;
BEGIN
  DELETE FROM public.acc_journal j
   WHERE j.entry_no = 99990
     AND NOT EXISTS (SELECT 1 FROM public.acc_journal_lines l WHERE l.entry_id = j.id);
  GET DIAGNOSTICS n = ROW_COUNT;
  RAISE NOTICE 'پاکسازی نشان پروب JAT-5 (سرِسند #99990 بدون ردیف): % ردیف حذف شد', n;

  FOR r IN
    SELECT j.id, j.entry_no, j.business_id
      FROM public.acc_journal j
     WHERE NOT EXISTS (SELECT 1 FROM public.acc_journal_lines l WHERE l.entry_id = j.id)
  LOOP
    RAISE NOTICE 'DIAGNOSTIC: سرِسند بدون ردیف باقی‌مانده: id=% entry_no=#% business=%', r.id, r.entry_no, r.business_id;
  END LOOP;
  RAISE NOTICE 'DIAGNOSTIC پایان — اگر NOTICEای بالا نیامد، دیگر سرِسند یتیمی نیست';
END $$;

-- ────────────────────────────────────────────────────────────────────────────
-- ۳) POSTCHECK — اگر هنوز گرانت نوشتن برای کلاینت‌ها باز باشد، تراکنش برمی‌گردد
-- ────────────────────────────────────────────────────────────────────────────
DO $$
DECLARE bad text := ''; t text;
BEGIN
  FOREACH t IN ARRAY ARRAY[
    'acc_journal','acc_journal_lines','acc_entry_counters',
    'acc_fiscal_years','acc_periods'
  ] LOOP
    IF has_table_privilege('authenticated', 'public.' || t, 'INSERT')
       OR has_table_privilege('authenticated', 'public.' || t, 'UPDATE') THEN
      bad := bad || format(' authenticated:%s(INSERT/UPDATE)', t);
    END IF;
    IF has_table_privilege('anon', 'public.' || t, 'INSERT') THEN
      bad := bad || format(' anon:%s(INSERT)', t);
    END IF;
  END LOOP;
  IF bad <> '' THEN
    RAISE EXCEPTION 'POSTCHECK FAILED: گرانت نوشتن هنوز باز است:%', bad;
  END IF;
  RAISE NOTICE 'POSTCHECK: ✅ نوشتن مستقیم کلاینتی روی هر ۵ جدول بسته شد — همه‌چیز فقط از RPC می‌گذرد';
END $$;

COMMIT;

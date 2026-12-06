-- ═════════════════════════════════════════════════════════════════════════════
-- M300000 — اصلاح مقالهٔ خراب دانشنامه (در دیتابیس — مقاله‌ها از جدول articles می‌آیند)
-- ─────────────────────────────────────────────────────────────────────────────
-- مشکل گزارش‌شده:
--   ۱) کلمهٔ غیر فارسی «제출» (کره‌ای) داخل متن مقاله مالیات مشاغل.
--   ۲) عنوان ناقص «مالیات مشاغل ۱۴:» (شکل شکستهٔ «مالیات مشاغل ۱۴۰۵»).
--
-- این فایل idempotent است؛ اجرای مکرر تغییری اعمال نمی‌کند. مقاله‌ها در
-- ریپو نیستند (محتوای دانشنامه در جدول articles سوپابیس است) و باید همین‌جا
-- در SQL Editor اجرا شود.
-- ═════════════════════════════════════════════════════════════════════════════

-- ۱) پیش‌نمایش ردیف‌های دارای اشکال
select id, title, category,
       (body like '%제출%')      as has_korean,
       (title like '%مالیات مشاغل ۱۴:%') as has_broken_title
from public.articles
where body like '%제출%'
   or title like '%مالیات مشاغل ۱۴:%'
   or meta_title like '%مالیات مشاغل ۱۴:%'
   or meta_description like '%مالیات مشاغل ۱۴:%';

-- ۲) اصلاح عنوان‌ها و متاها: «مالیات مشاغل ۱۴:» → «مالیات مشاغل ۱۴۰۵»
update public.articles
   set title = replace(title, 'مالیات مشاغل ۱۴:', 'مالیات مشاغل ۱۴۰۵'),
       meta_title = case when meta_title like '%مالیات مشاغل ۱۴:%'
                         then replace(meta_title, 'مالیات مشاغل ۱۴:', 'مالیات مشاغل ۱۴۰۵')
                         else meta_title end,
       meta_description = case when meta_description like '%مالیات مشاغل ۱۴:%'
                               then replace(meta_description, 'مالیات مشاغل ۱۴:', 'مالیات مشاغل ۱۴۰۵')
                               else meta_description end,
       updated_at = now()
 where title like '%مالیات مشاغل ۱۴:%'
    or meta_title like '%مالیات مشاغل ۱۴:%'
    or meta_description like '%مالیات مشاغل ۱۴:%';

-- ۳) حذف کلمهٔ کره‌ای از بدنه — «제출» (به معنی «ارائه/ارسال») → «ارسال»
update public.articles
   set body = replace(body, '제출', 'ارسال'),
       updated_at = now()
 where body like '%제출%';

-- ۴) بررسی نهایی — باید صفر ردیف برگرداند
select id, title from public.articles
where body like '%제출%'
   or title like '%مالیات مشاغل ۱۴:%'
   or meta_title like '%مالیات مشاغل ۱۴:%'
   or meta_description like '%مالیات مشاغل ۱۴:%';

-- ۵) سرکشی اضافه: هیچ کاراکتر کره‌ای دیگری در مقاله‌ها نباشد (گزارش‌دهی، بدون تغییر)
select id, title from public.articles
where body ~ '[\uac00-\ud7af]' or title ~ '[\uac00-\ud7af]';

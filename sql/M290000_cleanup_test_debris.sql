-- ═════════════════════════════════════════════════════════════════════════════
-- M290000 — پاک‌سازی کسب‌وکارهای آزمایشیِ بدون لایسنس (بر اساس خروجی کوئری ۴-۳)
-- ─────────────────────────────────────────────────────────────────────────────
-- دسته‌بندی ۳۹ کسب‌وکارِ فهرست‌شده در خروجی:
--
--   • ۳۲ کسب‌وکار با مالک karban.audit.*@gmail.com و بدون هیچ رکورد لایسنس
--     (last_expiry = null) — زبالهٔ نسخهٔ قدیمی حسابرسی خودکار. حذف کامل.
--   • ۲ کسب‌وکار با ایمیل موقت *@guerrillamailblock.com — حذف کامل.
--   • ۲ کسب‌وکار با مالک acc-test-b-* و acc-test-d-* — بقایای مسیر ثبت‌نام
--     قدیمی سوئیت تست. حذف کامل.
--   ──────────────────────────────────────────────────────────────────────────
--   • ★ ۲ کسب‌وکار با مالک test-002@karbanapp.ir و test-test@karbanapp.ir —
--     حفظ می‌شوند: همین دو کسب‌وکار «استفادهٔ مجدد» سوئیت زندهٔ acc-test هستند
--     و از این به بعد در شروع هر اجرا لایسنس‌شان به‌طور خودکار تمدید می‌شود.
--   • ۱ کسب‌وکار aydin.atadokht@gmail.com و ۱ کسب‌وکار 09351077947@karbanapp.ir —
--     به‌احتمال زیاد انسان‌اند. پیش‌فرض حفظ می‌شوند؛ یا از بخش «اختیاری» پایین
--     فایل لایسنس می‌گیرند یا بعداً دستی تصمیم‌گیری می‌شود.
--
-- چگونه اجرا کنم:
--   ۱) کل فایل را در SQL Editor اجرا کنید → فقط «پیش‌نمایش» می‌بینید و هیچ
--      ردیفی حذف نمی‌شود (v_execute = false).
--   ۲) بعد از بازبینی پیش‌نمایش، خط v_execute را true کنید و دوباره اجرا کنید.
--   ۳) در پایان، SELECT پایانی باید فقط ۲ کسب‌وکار (یا صفر، اگر بخش اختیاری
--      تمدید لایسنس را هم اجرا کرده باشید) نشان بدهد.
-- ═════════════════════════════════════════════════════════════════════════════

-- ─── پیش‌نمایش (همیشه اجرا می‌شود — فقط گزارش) ───────────────────────────────
with debris as (
  select b.id as business_id, b.owner_id, u.email
  from public.acc_businesses b
  join auth.users u on u.id = b.owner_id
  where (u.email ilike 'karban.audit.%'
      or u.email ilike '%@guerrillamailblock.com'
      or u.email ilike 'acc-test-%@karbanapp.ir')
    and b.id <> all (array[
      '0aaec2ea-44d8-4c80-ba0a-0d3a060ba411',  -- test-test@karbanapp.ir — نگه داشته می‌شود
      'a8b3dc18-570a-42e3-8098-6d6ef7777cc1'   -- test-002@karbanapp.ir  — نگه داشته می‌شود
    ]::uuid[])
)
select business_id, owner_id, email, 'حذف می‌شود' as action from debris
union all
select b.id, b.owner_id, u.email, 'نگه داشته می‌شود (کسب‌وکار سوئیت زنده)'
from public.acc_businesses b join auth.users u on u.id = b.owner_id
where b.id in ('0aaec2ea-44d8-4c80-ba0a-0d3a060ba411','a8b3dc18-570a-42e3-8098-6d6ef7777cc1'::uuid)
union all
select b.id, b.owner_id, u.email, 'نگه داشته می‌شود (احتمالاً انسان — تصمیم با شما)'
from public.acc_businesses b join auth.users u on u.id = b.owner_id
where u.email in ('aydin.atadokht@gmail.com', '09351077947@karbanapp.ir')
order by action, email;

-- ─── اجرای حذف (با کلید v_execute) ──────────────────────────────────────────
do $$
declare
  v_execute boolean := false;   -- ←←← بعد از بازبینی پیش‌نمایش، true کنید
  v_keep_biz uuid[] := array[
    '0aaec2ea-44d8-4c80-ba0a-0d3a060ba411',
    'a8b3dc18-570a-42e3-8098-6d6ef7777cc1'
  ]::uuid[];
  /* ترتیب لایه‌به‌لایه برعکس FK — همان فهرست purge هَرنِس (tests/acc/_harness.mjs) */
  v_data_tables text[] := array[
    'acc_journal_lines','acc_journal','acc_invoice_items','acc_invoices','acc_transactions',
    'acc_expenses','acc_checks','acc_petty_ops','acc_petty','acc_prepayments','acc_bank_lines',
    'acc_fiscal_years','acc_periods','acc_attachments','acc_details','acc_partner_roles',
    'acc_cost_centers','acc_partners','acc_items','acc_accounts','acc_projects',
    'acc_expense_categories','acc_reconciliations','acc_entry_counters','acc_code_counters'
  ];
  v_biz record; v_u record; v_t text;
  v_deleted_biz int := 0; v_deleted_users int := 0;
  v_errors text[] := array[]::text[];
  v_uid uuid;
begin
  if not v_execute then
    raise notice '═══ حالت پیش‌نمایش — هیچ ردیفی حذف نشد ═══';
    raise notice 'برای اجرای واقعی: v_execute را true کنید و دوباره اجرا کنید';
    return;
  end if;

  -- ۱) کسب‌وکارها + داده‌ها + ردیف دسترسی، لایه‌به‌لایه
  for v_biz in
    select b.id, b.owner_id, u.email
    from public.acc_businesses b
    join auth.users u on u.id = b.owner_id
    where (u.email ilike 'karban.audit.%'
        or u.email ilike '%@guerrillamailblock.com'
        or u.email ilike 'acc-test-%@karbanapp.ir')
      and b.id <> all (v_keep_biz)
  loop
    begin
      foreach v_t in array v_data_tables loop
        begin
          execute format('delete from public.%I where business_id = $1', v_t) using v_biz.id;
        exception when others then
          if sqlerrm not like '%does not exist%' and sqlerrm not like '%Could not find%' then
            v_errors := v_errors || (v_t || ' برای ' || left(v_biz.id::text, 8) || ': ' || sqlerrm);
          end if;
        end;
      end loop;

      begin
        delete from public.acc_access where business_id = v_biz.id;
      exception when others then
        v_errors := v_errors || ('acc_access برای ' || left(v_biz.id::text, 8) || ': ' || sqlerrm);
      end;

      begin
        delete from public.acc_businesses where id = v_biz.id;
        v_deleted_biz := v_deleted_biz + 1;
      exception when others then
        v_errors := v_errors || ('acc_businesses برای ' || left(v_biz.id::text, 8) || ': ' || sqlerrm);
      end;
    end;
  end loop;

  -- ۲) کاربران آزمایشی حذف‌شده از auth + جدول‌های کاربر-محور
  for v_u in
    select id from auth.users
    where (email ilike 'karban.audit.%'
        or email ilike '%@guerrillamailblock.com'
        or email ilike 'acc-test-%@karbanapp.ir')
      and id <> all (v_keep_biz)   -- فقط احتیاط؛ مالکان حفظ‌شده جزو الگوها نیستند
  loop
    v_uid := v_u.id;
    begin delete from public.profiles        where id      = v_uid; exception when others then v_errors := v_errors || ('profiles: ' || sqlerrm); end;
    begin delete from public.notifications   where user_id = v_uid; exception when others then v_errors := v_errors || ('notifications: ' || sqlerrm); end;
    begin delete from public.vault_documents where user_id = v_uid; exception when others then v_errors := v_errors || ('vault_documents: ' || sqlerrm); end;
    begin
      delete from auth.users where id = v_uid;
      v_deleted_users := v_deleted_users + 1;
    exception when others then
      v_errors := v_errors || ('auth.users برای ' || left(v_uid::text, 8) || ': ' || sqlerrm);
    end;
  end loop;

  raise notice '═══ نتیجه: % کسب‌وکار و % کاربر حذف شد ═══', v_deleted_biz, v_deleted_users;
  if array_length(v_errors, 1) > 0 then
    raise notice '⚠️ % مورد با خطا مواجه شد (فهرست در NOTICEهای بعدی):', array_length(v_errors, 1);
    for i in 1 .. least(array_length(v_errors, 1), 20) loop
      raise notice '   %', v_errors[i];
    end loop;
  else
    raise notice 'بدون هیچ خطایی';
  end if;
end $$;

-- ─── گزارش پس از اجرا ───────────────────────────────────────────────────────
-- بعد از اجرای واقعی، این باید فقط ۲ کسب‌وکار انسانی (یا صفر با بخش اختیاری) باشد:
select b.id, b.owner_id, u.email, max(a.expires_at) as last_expiry
from public.acc_businesses b
left join public.acc_access a on a.business_id = b.id
left join auth.users u on u.id = b.owner_id
where not exists (
  select 1 from public.acc_access a2
  where a2.business_id = b.id
    and a2.status in ('active','trial')
    and (a2.expires_at is null or a2.expires_at > now())
)
group by b.id, b.owner_id, u.email
order by last_expiry desc nulls first;

-- ─────────────────────────────────────────────────────────────────────────────
-- اختیاری) تمدید لایسنس آزمایشی برای ۲ کسب‌وکار انسانیِ باقی‌مانده —
-- با اجرای این بخش، C4 حسابرسی کامل سبز می‌شود. اگر نمی‌خواهید، کامنت بماند
-- (acc-audit تا آن موقع روی همین مورد قرمز می‌ماند — رفتار درست است).
-- ─────────────────────────────────────────────────────────────────────────────
-- update public.acc_access
--    set status = 'trial', expires_at = now() + interval '14 days'
--  where status = 'trial' and expires_at <= now()
--    and business_id in (
--      select b.id from public.acc_businesses b
--      join auth.users u on u.id = b.owner_id
--      where u.email in ('aydin.atadokht@gmail.com', '09351077947@karbanapp.ir')
--    );

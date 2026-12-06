-- ═════════════════════════════════════════════════════════════════════════════
-- M280000 — اصلاحات امنیتی و یکتایی پس از گزارش بررسی ورک‌فلوها (آذر ۱۴۰۵)
-- ─────────────────────────────────────────────────────────────────────────────
-- ۱) بستن خواندن مستقیم جدول‌های پرداخت (pay_accounts / pay_account_access_log):
--    تست زنده نشتی را دیده است (PAY-1/2/3 — «anon جدول کارت را می‌بیند»).
--    همان تثبیت M250000 دوباره اعمال می‌شود: RLS فعال، بدون هیچ پالیسی، بدون هیچ
--    امتیازی برای anon/authenticated. مسیر مجاز فقط RPCهای امن است.
-- ۲) پالیسی‌های RLS جدول acc_checks: تا امروز در هیچ مایگریتی پالیسی نداشت؛
--    درج عضو شکست می‌خورد (SAY-1/SAY-3). الگو همان الگوی acc_details در
--    supabase/migrations/20260920120000_acc_core_hardening.sql است.
-- ۳) ستون و شاخص یکتا برای عدم درج تکراری یادآورها (notifications.dedup_key) —
--    همراه نسخهٔ تازهٔ api/cron-reminders.js که با on_conflict درج می‌کند.
-- ۴) کوئری‌های تشخیصی (بدون تغییر داده): تعریف زندهٔ تریگر کد طرف‌حساب (رقاب MD1)،
--    تعریف زندهٔ acc_issue_invoice / acc_perm_ok و گزارش کسب‌وکارهای بدون لایسنس.
-- اجرا: Supabase Dashboard → SQL Editor → کل این فایل → Run
-- این فایل idempotent است — چند بار اجرا هم اشکالی ندارد.
-- ═════════════════════════════════════════════════════════════════════════════

BEGIN;

-- ─────────────────────────────────────────────────────────────────────────────
-- بخش ۱) بستن خواندن مستقیم جدول‌های پرداخت (تثبیت دوبارهٔ M250000)
-- ─────────────────────────────────────────────────────────────────────────────
alter table public.pay_accounts            enable row level security;
alter table public.pay_account_access_log  enable row level security;

do $$
declare r record;
begin
  for r in
    select tablename, policyname from pg_policies
     where schemaname = 'public' and tablename in ('pay_accounts','pay_account_access_log')
  loop
    execute format('drop policy if exists %I on public.%I', r.policyname, r.tablename);
    raise notice 'پالیسی حذف شد (deny-all): %.%', r.tablename, r.policyname;
  end loop;
end $$;

revoke all on public.pay_accounts           from anon, authenticated;
revoke all on public.pay_account_access_log from anon, authenticated;

-- ─────────────────────────────────────────────────────────────────────────────
-- بخش ۲) پالیسی‌های RLS جدول acc_checks — خواندن برای عضو، نوشتن برای مالک/حسابدار
-- ─────────────────────────────────────────────────────────────────────────────
alter table public.acc_checks enable row level security;

drop policy if exists "acc checks member all"    on public.acc_checks;
drop policy if exists "acc checks member select" on public.acc_checks;
drop policy if exists "acc checks member write"  on public.acc_checks;

create policy "acc checks member select" on public.acc_checks
  for select to authenticated
  using (public.acc_is_member(business_id));

create policy "acc checks member write" on public.acc_checks
  for all to authenticated
  using (public.acc_role_of(business_id) in ('owner','accountant'))
  with check (public.acc_role_of(business_id) in ('owner','accountant'));

grant select, insert, update, delete on public.acc_checks to authenticated;

-- ─────────────────────────────────────────────────────────────────────────────
-- بخش ۳) کلید یکتای یادآورها — جلوگیری از درج تکراری روزانه (همراه api/cron-reminders.js)
-- ─────────────────────────────────────────────────────────────────────────────
alter table public.notifications add column if not exists dedup_key text;

create unique index if not exists notifications_user_dedup_uniq
  on public.notifications (user_id, dedup_key);

-- ردیف‌های قدیمی dedup_key = null دارند و در شاخص یکتا با هم تداخل ندارند
-- (Postgres مقدار null را در شاخص یکتا «متمایز» می‌شمارد).

-- ─────────────────────────────────────────────────────────────────────────────
-- بخش ۴) کوئری‌های تشخیصی — فقط گزارش، بدون تغییر داده
-- ─────────────────────────────────────────────────────────────────────────────

-- ۴-۱) تعریف تریگر تولید کد طرف‌حساب در دیتابیس زنده:
--    تست MD1 نشان داد ۲۰ درج هم‌زمان همه کد یکسان گرفتند (ok=20 uniq=1) — رقابت
--    خواندن/نوشتن شمارنده. تریگر در این ریپو نیست و در دیتابیس زنده تعریف شده؛
--    خروجی ستون trigger_def را برای نوشتن نسخهٔ قفل‌شده (pg_advisory_xact_lock) لازم داریم.
select tgname, pg_get_triggerdef(t.oid) as trigger_def
from pg_trigger t
where t.tgrelid = 'public.acc_partners'::regclass
  and not t.tgisinternal;

-- ۴-۲) تعریف زندهٔ توابع مجوز و صدور فاکتور:
--    تست PRM-6 گذشته «صدور پذیرفته شد!» گزارش می‌کرد؛ تعریف M120000 مجوز
--    'invoices.issue' را چک می‌کند. خروجی این کوئری نشان می‌دهد نسخهٔ زندهٔ دیتابیس
--    با کانونی M120000 یکی است یا نه.
select proname, pg_get_functiondef(oid) as function_def
from pg_proc
where pronamespace = 'public'::regnamespace
  and proname in ('acc_issue_invoice', 'acc_perm_ok');

-- ۴-۳) کسب‌وکارهای بدون لایسنس معتبر (مبنای یافتهٔ بحرانی C4 حسابرسی):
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
-- اختیاری) تمدید لایسنس آزمایشی کسب‌وکارهایی که به‌تازگی منقضی شده‌اند —
-- تصمیم کسب‌وکاری است؛ عمداً کامنت است. بعد از تصمیم، کامنت را بردارید و اجرا کنید.
-- ─────────────────────────────────────────────────────────────────────────────
-- update public.acc_access
--    set status = 'trial', expires_at = now() + interval '14 days'
--  where status = 'trial'
--    and expires_at <= now()
--    and expires_at >  now() - interval '30 days';

COMMIT;

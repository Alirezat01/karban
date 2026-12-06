/* ═════════════════════════════════════════════════════════════════════
   کاربان — یادآور خودکار ضرب‌الاجل (Phase 4.1 — Vercel Cron)
   ─────────────────────────────────────────────────────────────────
   اجرای روزانه ساعت ۷:۳۰ صبح به وقت تهران (۰۴:۰۰ UTC — vercel.json).
   ۱. سررسید چک‌های ۷ روز آینده (از acc_checks)
   ۲. پایان قراردادها در ۱۴ روز آینده (از acc_contracts)
   ۳. موعد اظهارنامه فصلی (هر فصل)
   ۴. انقضای اشتراک حسابداری (از acc_access)
   ۵. اسناد گاوصندوق با expires_at در ۷ روز آینده

   برای هر مورد، یک ردیف در جدول notifications برای کاربر می‌سازد.

   ── تغییرهای نسخهٔ بازنویسی‌شده (پس از گزارش بررسی ورک‌فلوها) ──
   • احراز هویت بسته‌بهخطا: بدون CRON_SECRET پاسخ ۵۰۳ — قبلاً مقایسه با undefined
     باعث می‌شد هر درخواستی با هدر «Bearer undefined» پذیرفته شود.
   • مقایسهٔ توکن با timingSafeEqual (بدون نشت زمانی).
   • کوئری دسته‌ای: مالک همهٔ کسب‌وکارها در یک درخواست خوانده می‌شود؛
     قبلاً به‌ازای هر چک/قرارداد یک درخواست جداگانه بود (الگوی N+1).
   • عدم درج تکراری: هر یادآور کلید یکتا (dedup_key) دارد و درج با
     ignore-duplicates انجام می‌شود. مایگریت مربوطه: sql/M280000_notifications_dedup.sql؛
     اگر مایگریت هنوز اجرا نشده باشد، درج بدون کلید انجام می‌گیرد (رفتار قبلی).
   • شمارش واقعی نتیجه در summary (قبلاً همیشه صفر می‌ماند) و جدا بودن شکست هر بخش؛
     شکست یک بخش بقیه را متوقف نمی‌کند.
   ═════════════════════════════════════════════════════════════════════ */
import { timingSafeEqual } from 'node:crypto';

const supabaseUrl = process.env.SUPABASE_URL;
const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
const cronSecret = process.env.CRON_SECRET;

async function supabaseFetch(path, opts = {}) {
  const res = await fetch(`${supabaseUrl}/rest/v1/${path}`, {
    ...opts,
    headers: { apikey: serviceKey, Authorization: `Bearer ${serviceKey}`, ...(opts.headers || {}) },
  });
  if (!res.ok) {
    const text = await res.text().catch(() => '');
    throw new Error(`Supabase ${path.split('?')[0]} → HTTP ${res.status}: ${text.slice(0, 140)}`);
  }
  return res;
}

async function supabaseSelect(table, qs) {
  const res = await supabaseFetch(`${table}?${qs}`);
  return res.json();
}

/* درج دسته‌ای؛ خروجی = شمار ردیف‌های واقعاً درج‌شده (تکراری‌ها با ignore-duplicates رد می‌شوند) */
async function supabaseInsertBatch(table, rows) {
  if (!rows.length) return 0;
  try {
    const res = await supabaseFetch(`${table}?on_conflict=user_id,dedup_key`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Prefer: 'resolution=ignore-duplicates,return=representation' },
      body: JSON.stringify(rows),
    });
    const data = await res.json();
    return Array.isArray(data) ? data.length : 0;
  } catch (e) {
    /* مایگریت M280000 هنوز اجرا نشده (ستون/شاخص dedup_key نیست) → درج ساده مثل قبل */
    if (!/dedup_key|on_conflict|PGRST20/i.test(e.message)) throw e;
    const res = await supabaseFetch(table, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Prefer: 'return=representation' },
      body: JSON.stringify(rows),
    });
    const data = await res.json();
    return Array.isArray(data) ? data.length : 0;
  }
}

function tehranNow() {
  return new Date(new Date().toLocaleString('en-US', { timeZone: 'Asia/Tehran' }));
}

function addDays(d, n) {
  const x = new Date(d);
  x.setDate(x.getDate() + n);
  return x;
}

function dateStr(d) {
  return d.toISOString().slice(0, 10);
}

/* مالک همهٔ کسب‌وکارها در یک درخواست — قبلاً به‌ازای هر ردیف یک کوئری بود */
async function ownersOf(businessIds) {
  const ids = [...new Set((businessIds || []).filter(Boolean))];
  if (!ids.length) return {};
  const rows = await supabaseSelect('acc_access', `select=user_id,business_id&role=eq.owner&business_id=in.(${ids.join(',')})`);
  const map = {};
  for (const r of rows || []) map[r.business_id] = r.user_id;
  return map;
}

async function collectChecks(now) {
  const rows = await supabaseSelect(
    'acc_checks',
    `select=id,business_id,due_date_g,amount&due_date_g=gte.${dateStr(now)}&due_date_g=lte.${dateStr(addDays(now, 7))}&status=eq.in_hand`,
  );
  const owners = await ownersOf((rows || []).map(c => c.business_id));
  return (rows || [])
    .filter(c => owners[c.business_id])
    .map(c => ({
      user_id: owners[c.business_id],
      title: 'یادآور سررسید چک',
      body: `چک به مبلغ ${c.amount} ریال سررسید نزدیک است.`,
      href: '/حسابداری/پنل/چک‌ها',
      dedup_key: `check-due:${c.id}:${c.due_date_g}`,
    }));
}

async function collectContracts(now) {
  const rows = await supabaseSelect(
    'acc_contracts',
    `select=id,business_id,title,end_date_g&end_date_g=gte.${dateStr(now)}&end_date_g=lte.${dateStr(addDays(now, 14))}&status=eq.active`,
  );
  const owners = await ownersOf((rows || []).map(c => c.business_id));
  return (rows || [])
    .filter(c => owners[c.business_id])
    .map(c => ({
      user_id: owners[c.business_id],
      title: 'پایان نزدیک قرارداد',
      body: `قرارداد «${c.title}» در دو هفته آینده پایان می‌یابد.`,
      href: '/حسابداری/پنل/قراردادها',
      dedup_key: `contract-end:${c.id}`,
    }));
}

async function collectVaultExpiry(now) {
  const rows = await supabaseSelect(
    'vault_documents',
    `select=id,user_id,title,expires_at&expires_at=gte.${dateStr(now)}T00:00:00Z&expires_at=lte.${dateStr(addDays(now, 7))}T23:59:59Z`,
  );
  return (rows || []).map(v => ({
    user_id: v.user_id,
    title: 'انقضای سند',
    body: `سند «${v.title}» در گاوصندوق در ۷ روز آینده منقضی می‌شود.`,
    href: '/گاوصندوق',
    dedup_key: `vault-exp:${v.id}:${String(v.expires_at).slice(0, 10)}`,
  }));
}

async function collectSubscriptionExpiry(now) {
  const rows = await supabaseSelect(
    'acc_access',
    `select=user_id,plan,expires_at&expires_at=gte.${dateStr(now)}T00:00:00Z&expires_at=lte.${dateStr(addDays(now, 14))}T23:59:59Z`,
  );
  return (rows || []).map(a => ({
    user_id: a.user_id,
    title: 'انقضای اشتراک حسابداری',
    body: `اشتراک ${a.plan} شما در دو هفته آینده منقضی می‌شود.`,
    href: '/حسابداری',
    dedup_key: `sub-exp:${a.user_id}:${String(a.expires_at).slice(0, 10)}`,
  }));
}

async function collectTaxQuarter(now) {
  /* اظهارنامه معاملات فصلی: ۱۵ روز قبل از پایان فصل */
  const month = now.getMonth() + 1;
  const day = now.getDate();
  /* ۳۱/۳، ۳۰/۶، ۳۰/۹، ۳۰/۱۲ شمسی — تقریب میلادی موجود در نسخهٔ قبلی */
  const taxQuarterEnd = {
    3: { m: 6, d: 15 }, 6: { m: 9, d: 15 }, 9: { m: 12, d: 15 }, 12: { m: 3, d: 15 },
  };
  const end = taxQuarterEnd[Math.ceil(month / 3) * 3];
  if (!end || month !== end.m || day !== end.d) return [];
  const users = await supabaseSelect('profiles', 'select=id&user_role=eq.employer');
  return (users || []).map(u => ({
    user_id: u.id,
    title: 'یادآوری اظهارنامه فصلی',
    body: 'مهلت ارائه اظهارنامه معاملات فصلی نزدیک است.',
    href: '/حسابداری/پنل/گزارش‌ها',
    dedup_key: `tax-quarter:${now.getFullYear()}:${end.m}`,
  }));
}

function tokenOk(provided) {
  if (!cronSecret || !provided) return false;
  const a = Buffer.from(String(provided));
  const b = Buffer.from(cronSecret);
  return a.length === b.length && timingSafeEqual(a, b);
}

export default async function handler(req, res) {
  /* احراز هویت بسته‌بهخطا — بدون CRON_SECRET هیچ مسیری باز نیست */
  if (!cronSecret) {
    return res.status(503).json({ ok: false, error: 'CRON_SECRET تنظیم نشده است — تابع عمداً پاسخ نمی‌دهد' });
  }
  const authHeader = req.headers['authorization'] || '';
  const queryKey = req.query.key || '';
  const provided = authHeader.startsWith('Bearer ') ? authHeader.slice(7) : queryKey;
  if (!tokenOk(provided)) {
    return res.status(401).json({ ok: false, error: 'Unauthorized' });
  }
  if (!supabaseUrl || !serviceKey) {
    return res.status(503).json({ ok: false, error: 'SUPABASE_URL یا SUPABASE_SERVICE_ROLE_KEY تنظیم نشده است' });
  }

  const now = tehranNow();
  const summary = { checks: 0, contracts: 0, vault: 0, subs: 0, tax: 0, found: 0, inserted: 0, errors: [] };

  const parts = [
    ['checks', () => collectChecks(now)],
    ['contracts', () => collectContracts(now)],
    ['vault', () => collectVaultExpiry(now)],
    ['subs', () => collectSubscriptionExpiry(now)],
    ['tax', () => collectTaxQuarter(now)],
  ];
  let failed = 0;
  for (const [key, collect] of parts) {
    try {
      const rows = await collect();
      summary.found += rows.length;
      summary[key] = rows.length;
      if (rows.length) summary.inserted += await supabaseInsertBatch('notifications', rows);
    } catch (e) {
      failed++;
      summary.errors.push(`${key}: ${e.message.slice(0, 120)}`);
      console.error(`cron-reminders [${key}] failed:`, e.message);
    }
  }

  const ok = failed === 0 ? true : failed === parts.length ? false : 'partial';
  return res.status(ok === false ? 500 : 200).json({ ok, ran_at: now.toISOString(), summary });
}

export const config = { maxDuration: 60 };

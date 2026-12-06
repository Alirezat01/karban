/* ═══════════════════════════════════════════════════════════════════
   کاربان — بستر تست زندهٔ حسابداری (Runtime Test Harness)
   اجرا با کلید anon + کاربران آزمایشی واقعی (دقیقاً مسیر اپ واقعی)
   نشانی و کلید عمومی فقط از متغیر محیطی خوانده می‌شود و در ریپو هاردکد
   نمی‌شود؛ بدون env، تست با پیام روشن متوقف می‌شود.
   ═══════════════════════════════════════════════════════════════════ */
import { createClient } from '@supabase/supabase-js';
import { writeFileSync, mkdirSync } from 'node:fs';
import { randomBytes } from 'node:crypto';

export const SUPABASE_URL = process.env.SUPABASE_URL || '';
export const ANON_KEY = process.env.SUPABASE_ANON_KEY || '';

if (!SUPABASE_URL || !ANON_KEY) {
  console.error('خطا: اجرای تست زندهٔ حسابداری به env نیاز دارد — SUPABASE_URL و SUPABASE_ANON_KEY را تنظیم کنید.');
  console.error('کلید anon عمداً در ریپو هاردکد نمی‌شود (قبلاً به‌عنوان fallback جاگذاری شده بود و حذف شد).');
  process.exit(1);
}

export const RID = randomBytes(3).toString('hex');
const PW = 'Kb!' + randomBytes(8).toString('hex');

export function client() {
  return createClient(SUPABASE_URL, ANON_KEY, { auth: { persistSession: false, autoRefreshToken: false, flowType: 'implicit' } });
}
export function authed(session) {
  return createClient(SUPABASE_URL, ANON_KEY, {
    auth: { persistSession: false, autoRefreshToken: false, flowType: 'implicit' },
    global: { headers: { Authorization: `Bearer ${session.access_token}` } },
  });
}

export async function makeUser(tag) {
  /* مسیر ۰: کاربران از پیش‌ساخته با متغیر محیطی — برای اجراهای مکرر بدون سهمیهٔ ایمیل
     ACC_TEST_USER_1 / ACC_TEST_PASS_1 و ACC_TEST_USER_2 / ACC_TEST_PASS_2
     (قبلاً یک فهرست ثابت از حساب‌های حسابرسی قدیمی با رمز قابل حدس هم اینجا بود که حذف شد) */
  const envUser = process.env[`ACC_TEST_USER_${tag === 'a' ? 1 : 2}`];
  const envPass = process.env[`ACC_TEST_PASS_${tag === 'a' ? 1 : 2}`];
  if (envUser && envPass) {
    const { data, error } = await client().auth.signInWithPassword({ email: envUser, password: envPass });
    if (!error && data?.session) return { email: envUser, password: envPass, session: data.session, sb: authed(data.session), userId: data.user.id };
    console.error(`  ╰─ ورود کاربر آزمایشی ${tag} (env) ناموفق: ${error?.message?.slice(0, 60)}`);
  }
  const email = `acc-test-${tag}-${RID}@karbanqa.site`;
  let { data, error } = await client().auth.signUp({ email, password: PW });
  if (error || !data?.session) {
    const { data: s2, error: e2 } = await client().auth.signInWithPassword({ email, password: PW });
    if (e2 || !s2?.session) throw new Error(`ساخت کاربر ${tag} ناموفق: ${error?.message || e2?.message}`);
    return { email, password: PW, session: s2.session, sb: authed(s2.session), userId: s2.user.id };
  }
  return { email, password: PW, session: data.session, sb: authed(data.session), userId: data.user.id };
}

export async function makeBusiness(user, name) {
  const { data: bizId, error } = await user.sb.rpc('acc_start_trial', {
    p_form: { name, person_type: 'legal', default_vat_rate: '10' },
  });
  if (error) throw new Error('acc_start_trial ناموفق: ' + error.message);
  return bizId;
}

/* کلاینت سرویس — فقط برای نگهداشت زیرساخت تست (تمدید لایسنس)، نه برای خودِ سناریوها.
   سناریوها همچنان کامل از مسیر کاربر واقعی (anon + سشن) می‌گذرند. */
export function serviceClient() {
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!key) return null;
  return createClient(SUPABASE_URL, key, { auth: { persistSession: false, autoRefreshToken: false } });
}

/* تمدید لایسنس آزمایشی کسب‌وکار تست — ریشهٔ الگوی «۱۴ روز سبز، بعد قرمز»:
   کسب‌وکارهای استفادهٔ مجدد در acc_access منقضی می‌شوند و آن‌وقت پالیسی‌های RLS و
   acc_perm_ok همهٔ مسیرهای نوشتن را می‌بندند و تقریباً همهٔ سناریوها شکست می‌خورند.
   این تابع با کلید سرویس ردیف acc_access مالک را تمدید می‌کند؛ خودش هیچ داده‌ای
   نمی‌نویسد و در نبود کلید سرویس فقط هشدار می‌دهد. */
export async function ensureTrialLicence(user, bizId, days = 30) {
  const svc = serviceClient();
  if (!svc) return { ok: false, detail: 'SUPABASE_SERVICE_ROLE_KEY تنظیم نیست — تمدید انجام نشد' };
  const expires = new Date(Date.now() + days * 86400000).toISOString();
  const { data, error } = await svc.from('acc_access')
    .update({ status: 'trial', expires_at: expires })
    .eq('business_id', bizId).eq('user_id', user.userId)
    .select('id, status, expires_at');
  if (error) return { ok: false, detail: 'تمدید ناموفق: ' + error.message.slice(0, 80) };
  if (!data || !data.length) return { ok: false, detail: 'ردیف acc_access این کسب‌وکار/کاربر پیدا نشد' };
  return { ok: true, detail: `لایسنس تا ${expires.slice(0, 10)} معتبر شد` };
}

/* ── نتیجه‌ها ── */
export const RESULTS = [];
export function record(id, name, status, detail, evidence = null) {
  RESULTS.push({ id, name, status, detail, evidence });
  const icon = status === 'PASS' ? '✅' : status === 'FAIL' ? '❌' : status === 'EXPECTED-FAIL' ? '🟧' : '⏭️';
  console.log(`${icon} [${id}] ${name} → ${status}${detail ? ' — ' + detail : ''}`);
}
export function saveResults(file) {
  mkdirSync(new URL('./out/', import.meta.url).pathname, { recursive: true });
  writeFileSync(new URL(`./out/${file}`, import.meta.url).pathname, JSON.stringify({ runId: RID, at: new Date().toISOString(), results: RESULTS }, null, 2));
}
export function summarize() {
  const c = (s) => RESULTS.filter(r => r.status === s).length;
  console.log(`\n═══ جمع‌بندی: ${c('PASS')} PASS / ${c('FAIL')} FAIL / ${c('EXPECTED-FAIL')} EXPECTED-FAIL / ${c('SKIP')} SKIP ═══`);
  return { pass: c('PASS'), fail: c('FAIL'), expFail: c('EXPECTED-FAIL'), skip: c('SKIP') };
}

/* ── پاکسازی داده (لایسنس acc_access و خود کسب‌وکار حفظ می‌شود تا اجرای بعدی reuse کند) ── */
const DATA_TABLES = ['acc_journal_lines', 'acc_journal', 'acc_invoice_items', 'acc_invoices', 'acc_transactions', 'acc_expenses', 'acc_checks',
  'acc_petty_ops', 'acc_petty', 'acc_prepayments', 'acc_bank_lines', 'acc_fiscal_years', 'acc_periods', 'acc_attachments',
  'acc_details', 'acc_partner_roles', 'acc_cost_centers', 'acc_partners', 'acc_items', 'acc_accounts', 'acc_projects', 'acc_expense_categories', 'acc_reconciliations', 'acc_entry_counters', 'acc_code_counters'];
export async function cleanup(sb, bizIds) {
  const failed = [];
  for (const b of bizIds) {
    if (!b) continue;
    /* مسیر ترجیحی: پاک‌سازی مالک-محور از RPC (M170000) — لایه‌به‌لایه برعکس FK،
       بنگاه/دسترسی/کدینگ حفظ می‌شود؛ دقیقاً همان قرارداد پاکسازی تست */
    const { error: purgeErr } = await sb.rpc('acc_purge_business_data', { p_business: b });
    if (!purgeErr) continue;
    if (!/could not find the function|schema cache|PGRST202/i.test(purgeErr.message)) {
      failed.push(`purge: ${purgeErr.message.slice(0, 50)}`);
    }
    /* مسیر قدیمی (پیش از M170000) — حذف جدول‌به‌جدول */
    for (const t of DATA_TABLES) {
      const { error } = await sb.from(t).delete().eq('business_id', b);
      if (error && !/Could not find the table|does not exist/i.test(error.message)) {
        failed.push(`${t}: ${error.message.slice(0, 50)}`);
      }
    }
  }
  return failed;
}

/* درج سند آزمایشی — از مسیر موتور اتمیک acc_create_journal.
   (پیش از M150000 این کمکی درج مستقیم دو مرحله‌ای بود؛ از آن تاریخ نوشتن مستقیم
   دفتر از سمت کلاینت بسته است و هر سند آزمایشی هم باید از همان دروازهٔ اپ بگذرد.)
   ورودی نامتعادل/خالی مثل خود اپ رد می‌شود (throw). */
export async function insertJournalLegacy(sb, businessId, { entry_no, date_g, ref_type = 'manual', ref_action = 'post', ref_id = null, reversal_of = null, description = 'تست', lines = [] }) {
  const rpcLines = lines.map(l => ({
    account_code: l.code, account_title: l.title || l.code,
    debit: l.debit || 0, credit: l.credit || 0,
    detail_id: l.detail_id ?? null, cost_center_id: l.cost_center_id ?? null,
    project_id: l.project_id ?? null, line_desc: l.line_desc ?? null,
  }));
  const { data: entryId, error } = await sb.rpc('acc_create_journal', {
    p_business: businessId, p_date: date_g, p_description: description,
    p_ref_type: ref_type, p_ref_action: ref_action,
    p_ref_id: ref_id, p_reversal_of: reversal_of,
    p_lines: rpcLines,
  });
  if (error) throw new Error(error.message);
  return entryId;
}

/* محاسبهٔ تراز یک سند */
export async function entrySums(sb, entryId) {
  const { data } = await sb.from('acc_journal_lines').select('debit, credit').eq('entry_id', entryId);
  const d = (data || []).reduce((s, l) => s + Number(l.debit || 0), 0);
  const c = (data || []).reduce((s, l) => s + Number(l.credit || 0), 0);
  return { d, c, lines: (data || []).length };
}

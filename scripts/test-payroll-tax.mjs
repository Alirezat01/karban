/* ═══════════════════════════════════════════════════════════════════════════
 * تست دستی موتور واحد مالیات حقوق (src/lib/payrollTax.ts)
 * اجرا: node scripts/test-payroll-tax.mjs
 * سناریوها:
 *   ۱) درآمد کمتر از معافیت → مالیات صفر
 *   ۲) درآمد کمی بالاتر از معافیت → فقط پله اول (۱۰٪)
 *   ۳) درآمد خیلی بالا → چند پله فعال شود
 *   ۴) اعتبارسنجی مقدار ادمین (خطای واحد ۲۴٬۰۰۰٬۰۰۰ → مقدار رسمی)
 *   ۵) خروجی یکسان از payrollTaxConfig1405 و payrollTaxConfigFromAdmin
 * ═══════════════════════════════════════════════════════════════════════════ */
import { build } from 'esbuild';
import { mkdirSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { tmpdir } from 'node:os';

const here = dirname(fileURLToPath(import.meta.url));
const outfile = resolve(tmpdir(), 'karban-payroll-tax-bundle.mjs');
mkdirSync(tmpdir(), { recursive: true });

await build({
  entryPoints: [resolve(here, '../src/lib/payrollTax.ts')],
  outfile,
  bundle: true,
  format: 'esm',
  alias: { '@': resolve(here, '../src') },
  logLevel: 'silent',
});

const {
  calculatePayrollTax,
  payrollTaxConfig1405,
  payrollTaxConfigFromAdmin,
  sanitizeAdminExemption,
  DEFAULT_MONTHLY_EXEMPTION_1405,
} = await import(outfile);

let failed = 0;
const check = (name, cond, detail = '') => {
  console.log(`${cond ? '✓' : '✗'} ${name}${cond ? '' : ` — ${detail}`}`);
  if (!cond) failed++;
};

/* ── ۱) درآمد کمتر از معافیت ── */
const low = calculatePayrollTax(200_000_000, payrollTaxConfig1405, 0);
check('درآمد ۲۰۰م < معافیت ۲۴۰م → مالیات صفر', low.monthlyTax === 0 && low.taxableIncome === 0, `tax=${low.monthlyTax}`);

/* ── ۲) کمی بالاتر از معافیت → فقط پله اول ── */
const mid = calculatePayrollTax(300_000_000, payrollTaxConfig1405, 0);
const midExpect = Math.round((300_000_000 - DEFAULT_MONTHLY_EXEMPTION_1405) * 0.1);
check('درآمد ۳۰۰م → فقط پله اول ۱۰٪', mid.bracketBreakdown.length === 1 && mid.monthlyTax === midExpect, `rows=${mid.bracketBreakdown.length} tax=${mid.monthlyTax} expect=${midExpect}`);

/* ── ۳) درآمد خیلی بالا → چند پله فعال ── */
const high = calculatePayrollTax(900_000_000, payrollTaxConfig1405, 0);
/* پله‌های ماهانه: ۳۰۰م@۱۰٪ + ۱۰۰م@۱۵٪ + ۲۰۰م@۲۰٪ + ۶۰م@۳۰٪ */
const highExpect = Math.round(300_000_000 * 0.1) + Math.round(100_000_000 * 0.15) + Math.round(200_000_000 * 0.2) + Math.round(60_000_000 * 0.3);
check('درآمد ۹۰۰م → هر ۴ پله فعال', high.bracketBreakdown.length === 4, `rows=${high.bracketBreakdown.length}`);
check('جمع پله‌ای = مقدار مورد انتظار ۱۰۳٬۰۰۰٬۰۰۰', high.monthlyTax === highExpect, `tax=${high.monthlyTax} expect=${highExpect}`);
check('مالیات سالانه = ماهانه × ۱۲', high.annualTax === high.monthlyTax * 12, `annual=${high.annualTax}`);

/* ── ۴) اعتبارسنجی مقدار ادمین (۲۴٬۰۰۰٬۰۰۰ مشکوک → ۲۴۰٬۰۰۰٬۰۰۰ رسمی) ── */
check('sanitize(24000000) → 240000000', sanitizeAdminExemption(24000000) === DEFAULT_MONTHLY_EXEMPTION_1405, `got=${sanitizeAdminExemption(24000000)}`);
check('sanitize(undefined) → مقدار رسمی', sanitizeAdminExemption(undefined) === DEFAULT_MONTHLY_EXEMPTION_1405);
check('sanitize(240000000) → دست‌نخورده', sanitizeAdminExemption(240000000) === 240000000);
const viaAdmin = calculatePayrollTax(900_000_000, payrollTaxConfigFromAdmin(24000000), 0);
check('موتور با مقدار خراب ادمین → همان خروجی مقدار رسمی', viaAdmin.monthlyTax === high.monthlyTax, `tax=${viaAdmin.monthlyTax} vs ${high.monthlyTax}`);

/* ── ۵) هماهنگی دو ماشین‌حساب ── */
const a = calculatePayrollTax(500_000_000, payrollTaxConfig1405, 10_000_000);
const b = calculatePayrollTax(500_000_000, payrollTaxConfigFromAdmin(240000000), 10_000_000);
check('config1405 و configFromAdmin → monthlyTax یکسان', a.monthlyTax === b.monthlyTax, `${a.monthlyTax} vs ${b.monthlyTax}`);
check('payrollTaxConfig1405 از legalConfig می‌آید', payrollTaxConfig1405.monthlyExemption === DEFAULT_MONTHLY_EXEMPTION_1405 && DEFAULT_MONTHLY_EXEMPTION_1405 === 240000000);

console.log(failed === 0 ? '\nهمه تست‌ها پاس شد ✓' : `\n${failed} تست شکست خورد ✗`);
process.exit(failed === 0 ? 0 : 1);

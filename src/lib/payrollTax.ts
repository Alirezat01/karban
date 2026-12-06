/**
 * ════════════════════════════════════════════════════════════════════════════
 * موتور واحد مالیات حقوق — مصرف‌کننده: ماشین‌حساب «حقوق و دستمزد» و
 * ماشین‌حساب «مالیات حقوق». هر دو صفحه از همین تابع استفاده می‌کنند تا
 * برای ورودی مشابه، هرگز دو عدد متفاوت نمایش داده نشود.
 * ════════════════════════════════════════════════════════════════════════════
 * واحد پول: ریال. همه خروجی‌ها به ریال گرد می‌شوند.
 */
import { legalConfig } from '@/data/config';

export interface PayrollTaxBracket {
  /** سقف تجمعی پله بر درآمد مشمول «ماهانه» به ریال؛ undefined یعنی بی‌نهایت (پله آخر) */
  upTo?: number;
  /** نرخ پله به‌صورت کسر؛ 0.10 یعنی ۱۰٪ */
  rate: number;
}

export interface PayrollTaxConfig {
  /** معافیت ماهانه حقوق (ماده ۸۴) به ریال — در کاربان از پنل ادمین (calc_1405) قابل به‌روزرسانی است */
  monthlyExemption: number;
  brackets: PayrollTaxBracket[];
}

export interface PayrollTaxBreakdownRow {
  from: number;
  to: number | null;
  rate: number;
  taxableAmount: number;
  tax: number;
}

export interface PayrollTaxResult {
  monthlyGrossIncome: number;
  monthlyExemption: number;
  /** مبلغ کسرشده پیش از محاسبه پله‌ها (مثل بیمه سهم کارگر) */
  preTaxDeduction: number;
  taxableIncome: number;
  monthlyTax: number;
  annualTax: number;
  effectiveRate: number;
  bracketBreakdown: PayrollTaxBreakdownRow[];
}

/**
 * محاسبه مالیات حقوق به‌صورت ماهانه:
 *  ۱) کسور پیش از مالیات (مثل بیمه سهم کارگر) از ناخالص کسر می‌شود.
 *  ۲) معافیت ماهانه از باقی‌مانده کسر می‌شود (ماده ۸۴).
 *  ۳) مازاد مشمول، پله‌پله (نه با نرخ ثابت) مالیات می‌شود؛ سقف پله‌ها
 *     «تجمعی» روی درآمد مشمول است.
 *  ۴) مالیات سالانه = مالیات ماهانه × ۱۲ (پلکانی ماهانه در طول سال تکرار می‌شود).
 */
export function calculatePayrollTax(
  monthlyGrossIncome: number,
  config: PayrollTaxConfig,
  preTaxDeduction = 0,
): PayrollTaxResult {
  const gross = Math.max(0, Math.round(monthlyGrossIncome || 0));
  const deduction = Math.max(0, Math.round(preTaxDeduction || 0));
  const exemption = Math.max(0, Math.round(config.monthlyExemption || 0));

  const taxableIncome = Math.max(0, gross - deduction - exemption);

  let rest = taxableIncome;
  let prevCeiling = 0;
  let monthlyTax = 0;
  const bracketBreakdown: PayrollTaxBreakdownRow[] = [];

  for (const bracket of config.brackets) {
    if (rest <= 0) break;
    const ceiling = bracket.upTo === undefined ? Number.POSITIVE_INFINITY : Math.max(prevCeiling, bracket.upTo);
    const width = ceiling === Number.POSITIVE_INFINITY ? Number.POSITIVE_INFINITY : ceiling - prevCeiling;
    const slice = Math.min(rest, width);
    if (slice > 0) {
      const tax = Math.round(slice * bracket.rate);
      bracketBreakdown.push({
        from: prevCeiling,
        to: bracket.upTo === undefined ? null : ceiling,
        rate: bracket.rate,
        taxableAmount: slice,
        tax,
      });
      monthlyTax += tax;
      rest -= slice;
    }
    prevCeiling = ceiling;
  }

  const annualTax = monthlyTax * 12;
  const effectiveRate = gross > 0 ? monthlyTax / gross : 0;

  return {
    monthlyGrossIncome: gross,
    monthlyExemption: exemption,
    preTaxDeduction: deduction,
    taxableIncome,
    monthlyTax,
    annualTax,
    effectiveRate,
    bracketBreakdown,
  };
}

/* ════════════════════════════════════════════════════════════════════════════
 * پیکربندی پله‌های مالیات حقوق ۱۴۰۵ — از legalConfig (منبع واحد پنل ادمین).
 * سقف‌های legalConfig سالانه‌اند؛ برای موتور ماهانه بر ۱۲ تقسیم شده‌اند.
 *
 * ⚠️ این مقادیر باید هر سال با بخشنامه رسمی سازمان امور مالیاتی (ماده ۸۴
 * قانون مالیات‌های مستقیم و قانون بودجه) تطبیق داده شوند؛ معافیت ماهانه در
 * زمان اجرا از تنظیمات ادمین (calc_1405) خوانده می‌شود و می‌تواند بدون
 * تغییر کد به‌روزرسانی شود.
 * ════════════════════════════════════════════════════════════════════════════ */
export const PAYROLL_TAX_BRACKETS_1405: PayrollTaxBracket[] = legalConfig.taxBrackets.map((b) => ({
  upTo: b.max === Number.POSITIVE_INFINITY ? undefined : b.max / 12,
  rate: b.rate,
}));

/** ساخت پیکربندی برای موتور — معافیت ماهانه از پارامترهای ادمین می‌آید */
export const payrollTaxConfigFromAdmin = (monthlyExemption: number): PayrollTaxConfig => ({
  monthlyExemption,
  brackets: PAYROLL_TAX_BRACKETS_1405,
});

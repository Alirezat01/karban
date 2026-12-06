const numberFormatter = new Intl.NumberFormat('fa-IR');

export const formatFaNumber = (value: number | string) => {
  const parsed = typeof value === 'number' ? value : Number(String(value).replace(/[^\d.-]/g, ''));
  if (!Number.isFinite(parsed)) return '۰';
  return numberFormatter.format(Math.round(parsed));
};

export const formatRial = (value: number | string) => `${formatFaNumber(value)} ریال`;

export const formatPercentage = (value: number) => `${formatFaNumber(value * 100)}٪`;

export const formatFaDate = (value: string | Date) =>
  new Intl.DateTimeFormat('fa-IR', { dateStyle: 'medium', timeStyle: 'short' }).format(
    typeof value === 'string' ? new Date(value) : value,
  );

/* ارقام فارسی/عربی قبل از پارس عددی نرمال می‌شوند تا قیمت‌های فارسی‌نویس‌شده
   (مثلاً «۸٬۹۰۰٬۰۰۰») هم در محاسبات و checkout درست خوانده شوند */
export const toNumericValue = (value: string) => Number(normalizeDigits(String(value)).replace(/[^\d.-]/g, '')) || 0;

export const formatEditableAmount = (value: string) => {
  const numeric = String(value).replace(/[^\d]/g, '');
  if (!numeric) return '';
  return formatFaNumber(Number(numeric));
};

export const normalizeDigits = (value: string) =>
  value
    .replace(/[۰-۹]/g, (digit) => String('۰۱۲۳۴۵۶۷۸۹'.indexOf(digit)))
    .replace(/[٠-٩]/g, (digit) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(digit)));


/* ───────────── تومان — نمایش فروش و قیمت‌ها ───────────── */

/** تبدیل ریال به تومان (۱ تومان = ۱۰ ریال) */
export const rialToToman = (value: number | string): number => {
  const rial = toNumericValue(typeof value === 'number' ? String(value) : value);
  return Math.round(rial / 10);
};

/** «۲۹۰٬۰۰۰ تومان» — نمایش دقیق تومانی */
export const formatToman = (tomanValue: number | string): string => `${formatFaNumber(tomanValue)} تومان`;

/**
 * نمایش خوانا و «بدون گردکردن» تومانی برای قیمت فروش — هیچ‌وقت به میلیون کامل
 * گرد نمی‌شود تا قیمت واقعی به مشتری نشان داده شود.
 * ورودی ریال است؛ اول تومان دقیق (round(rial/10)) حساب می‌شود و بعد:
 *   - زیر ۱٬۰۰۰ تومان              → «X تومان»
 *   - ۱٬۰۰۰ تا ۹۹۹٬۹۹۹ تومان       → بخش‌پذیر بر ۱٬۰۰۰؟ «X هزار تومان» : «X٬XXX تومان» (عدد کامل)
 *   - ۱٬۰۰۰٬۰۰۰ تومان و بیشتر      → میلیون و باقی‌مانده:
 *       باقی صفر                   → «X میلیون تومان»
 *       باقی بخش‌پذیر بر ۱٬۰۰۰     → «X میلیون و Y هزار تومان»
 *       غیر آن                     → عدد کامل تومان با جداکننده فارسی
 * مثال‌ها:
 *   ۲٬۹۰۰٬۰۰۰ ریال  → «۲۹۰ هزار تومان»
 *   ۱۵٬۰۰۰٬۰۰۰ ریال → «۱ میلیون و ۵۰۰ هزار تومان»  (نه «۲ میلیون تومان»!)
 *   ۲۳٬۷۵۰٬۰۰۰ ریال → «۲ میلیون و ۳۷۵ هزار تومان»
 *   ۲۴۱٬۵۳۰٬۰۰۰ ریال → «۲۴ میلیون و ۱۵۳ هزار تومان»
 */
export const formatHumanToman = (rialValue: number | string): string => {
  const toman = rialToToman(rialValue);
  if (toman < 1_000) return formatToman(toman);
  if (toman < 1_000_000) {
    if (toman % 1_000 === 0) return `${formatFaNumber(toman / 1_000)} هزار تومان`;
    return formatToman(toman);
  }
  const millions = Math.floor(toman / 1_000_000);
  const rest = toman % 1_000_000;
  if (rest === 0) return `${formatFaNumber(millions)} میلیون تومان`;
  if (rest % 1_000 === 0) return `${formatFaNumber(millions)} میلیون و ${formatFaNumber(rest / 1_000)} هزار تومان`;
  return formatToman(toman);
};

/** واحد خدمات (مثلاً «۳۰ دقیقه») — ارقام فارسی و فاصلهٔ استاندارد بین عدد و واحد
    («20دقیقه» → «۲۰ دقیقه») */
export const formatServiceUnit = (unit: string): string => {
  const fa = (unit ?? '')
    .replace(/[٠-٩]/g, (d) => '۰۱۲۳۴۵۶۷۸۹'['٠١٢٣٤٥٦٧٨٩'.indexOf(d)])
    .replace(/[0-9]/g, (d) => '۰۱۲۳۴۵۶۷۸۹'[Number(d)]);
  return fa.trim().replace(/([۰-۹])\s*دقیقه/, '$1 دقیقه');
};

/** معادل ریالی برای نمایش ثانویه (زیر قیمت تومانی) */
export const formatRialNote = (rialValue: number | string): string => `معادل ${formatFaNumber(rialValue)} ریال`;

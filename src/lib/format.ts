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
 * نمایش خوانا: مبالغ بزرگ با واحد میلیون/هزار تومان.
 *   ۲۹۰٬۰۰۰ تومان  → «۲۹۰ هزار تومان»
 *   ۲٬۹۰۰٬۰۰۰ تومان → «۲٫۹ میلیون تومان»
 * زیر یک میلیون تومان، عدد دقیق نمایش داده می‌شود.
 */
export const formatHumanToman = (rialValue: number | string): string => {
  const toman = rialToToman(rialValue);
  if (toman >= 1_000_000) {
    const millions = toman / 1_000_000;
    const rounded = Math.round(millions * 10) / 10;
    return `${formatFaNumber(rounded)} میلیون تومان`;
  }
  if (toman >= 10_000) {
    const thousands = Math.round(toman / 1_000);
    return `${formatFaNumber(thousands)} هزار تومان`;
  }
  return formatToman(toman);
};

/** معادل ریالی برای نمایش ثانویه (زیر قیمت تومانی) */
export const formatRialNote = (rialValue: number | string): string => `معادل ${formatFaNumber(rialValue)} ریال`;

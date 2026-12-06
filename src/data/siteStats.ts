/**
 * ════════════════════════════════════════════════════════════════════════════
 * siteStats — منبع واحد آمارهای منتشرشده سایت
 * ════════════════════════════════════════════════════════════════════════════
 * همه صفحات باید اعداد عمومی را از همین فایل بخوانند تا متناقض نشود.
 * اگر عددی در دیتابیس/قانون تغییر کرد، فقط همین‌جا اصلاح شود.
 *
 * نکته‌های دقت:
 *  - «۱۰۶ قرارداد آماده» = شمار بانک قراردادهای آماده (نمونه‌های دانلودی).
 *  - «۲۳ × ۶۴ = ۱۴۷۲» = نسخه‌های تخصصیِ قابل تولید از ترکیب نوع قرارداد و صنف؛
 *    این عدد با «۱۰۶ قرارداد آماده» یک معنا ندارد و نباید قاطی شود.
 *  - «۸ مقاله عمومی» = مقاله‌های عمومی ایندکس‌شدنی (sitemap)؛ مجموع مقاله‌های
 *    دیتابیس می‌تواند بیشتر باشد و نباید به‌جای این عدد منتشر شود.
 */
import { CONTRACT_TYPES, INDUSTRIES, contractCatalog } from '@/data/config';
import { formatFaNumber } from '@/lib/format';

const contractTypes = CONTRACT_TYPES.length;
const industries = INDUSTRIES.length;

export const siteStats = {
  /** بانک قراردادهای آماده (نمونه‌های دانلودی) */
  readyContractTemplates: 106,
  contractTypes,
  industries,
  /** نسخه‌های تخصصی قابل تولید = نوع قرارداد × صنف */
  specializedContractVariants: contractCatalog.length,
  calculatorsCount: 13,
  /** مقاله‌های عمومی منتشرشده و ایندکس‌شدنی — هماهنگ با تعداد URLهای مقاله در sitemap (عدد زنده در LiveStats نمایش داده می‌شود) */
  publicArticlesCount: 53,
  /** دوره آزمایشی نرم‌افزار حسابداری — هماهنگ با acc_start_trial در دیتابیس */
  accountingTrialDays: 14,
  /** سقف صورتحساب رسمی در دوره آزمایشی حسابداری — هماهنگ با trial_invoice_limit */
  accountingTrialInvoiceLimit: 20,
  /** امکانات پیشرفته نسخه پیشرفته حسابداری — هماهنگ با PRO_FEATURES */
  accountingProExtraFeatures: 17,
} as const;

/** متن استاندارد ارجاع به نسخه‌های تخصصی — هر جا به ۱۴۷۲ اشاره می‌شود از این استفاده شود */
export const specializedVariantsText = (): string =>
  `${formatFaNumber(siteStats.contractTypes)} نوع قرارداد در ${formatFaNumber(siteStats.industries)} صنف؛ تا ${formatFaNumber(siteStats.specializedContractVariants)} نسخه تخصصی قابل تولید`;

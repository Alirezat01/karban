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
import { DEFAULT_ACC_CONFIG } from '@/lib/acc/config';
import { PRO_FEATURES } from '@/lib/acc/plan';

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
  // تعداد مقاله‌های public واقعی از Supabase خوانده می‌شود (LiveStats component)؛
  // این مقدار فقط برای fallback استاتیک است و نباید در UI اصلی استفاده شود.
  publicArticlesCount: 0,
  /** دوره آزمایشی نرم‌افزار حسابداری — از منبع واحد DEFAULT_ACC_CONFIG.trial_days (src/lib/acc/config.ts) */
  accountingTrialDays: DEFAULT_ACC_CONFIG.trial_days,
  /** سقف صورتحساب رسمی در دوره آزمایشی حسابداری — از منبع واحد DEFAULT_ACC_CONFIG.trial_invoice_limit */
  accountingTrialInvoiceLimit: DEFAULT_ACC_CONFIG.trial_invoice_limit,
  /** امکانات پیشرفته نسخه پیشرفته حسابداری — شمارش واقعی PRO_FEATURES در src/lib/acc/plan.ts */
  accountingProExtraFeatures: PRO_FEATURES.length,
} as const;

/** متن استاندارد ارجاع به نسخه‌های تخصصی — هر جا به ۱۴۷۲ اشاره می‌شود از این استفاده شود */
export const specializedVariantsText = (): string =>
  `${formatFaNumber(siteStats.contractTypes)} نوع قرارداد در ${formatFaNumber(siteStats.industries)} صنف؛ تا ${formatFaNumber(siteStats.specializedContractVariants)} نسخه تخصصی قابل تولید`;

import { useEffect, useMemo, useState } from 'react';
import { ArrowLeft, Calculator, Clock, Coins, FileText, HeartHandshake, Scale, Sun, BriefcaseBusiness, TrendingUp } from 'lucide-react';
import { contractCatalog, calculatorItems, CONTRACT_TYPES, INDUSTRIES } from '@/data/config';
import { supabase } from '@/lib/supabase';
import { applySEO } from '@/lib/seo';
import { formatFaNumber, formatHumanToman, formatRialNote, formatServiceUnit, toNumericValue } from '@/lib/format';
import { fetchAccConfig, DEFAULT_ACC_CONFIG, type AccConfig } from '@/lib/acc/config';
import routeMeta from '@/data/route-meta.json';
import { categorySlug, KNOWLEDGE_CATEGORIES } from '@/lib/slug';
import KarbanLoader from '@/components/KarbanLoader';

const SERVICES_META = (routeMeta.routes as Record<string, { title: string; description: string; image?: string }>)['/خدمات'];

const icons = [Scale, FileText, BriefcaseBusiness, Calculator, Sun, HeartHandshake];
const toolIcons: Record<string, typeof Calculator> = { file: FileText, calculator: Calculator, sun: Sun, heart: HeartHandshake, briefcase: BriefcaseBusiness, scale: Scale, clock: Clock, chart: TrendingUp, coins: Coins };

/* توضیح یکتای هر دسته دانشنامه — نباید بین دسته‌ها کپی شود */
const CATEGORY_CARD_TEXT: Record<string, string> = {
  'حقوقی و قانون کار': 'قرارداد کار، دوره آزمایشی، اضافه‌کاری، سنوات و تسویه‌حساب — مواد کلیدی قانون کار با مثال عملی.',
  'مالیات': 'مهلت‌ها، نرخ‌ها و معافیت‌های مالیات حقوق، مشاغل و ارزش افزوده به زبان ساده.',
  'حسابداری': 'اسناد قابل‌قبول، کنترل‌های پایه و مستندسازی درست برای پرونده مالیاتی قابل دفاع.',
  'منابع انسانی': 'هزینه واقعی استخدام، آیین‌نامه انضباطی، محرمانگی و راه‌های نگهداشت نیرو.',
  'مدیریت': 'تصمیم‌های پرتکرار مدیریتی — از نوع همکاری و قرارداد تا سلامت کسب‌وکار — با نگاه حقوقی و مالی.',
};

type Props = { kind: 'knowledge' | 'contracts' | 'tools' | 'simple'; title: string; description: string; eyebrow?: string };
type Service = { id: string; title: string; price: string; description: string; domain: 'financial' | 'labor'; unit: string; featured: boolean; kind: string | null; discount_percent?: number | null };

type ContractItem = {
  id: string;
  type?: string;
  industry?: string;
  title: string;
  description?: string;
  icon?: number;
  body?: string;
};

type PriceView = { final: string; rial: string; original?: string };

const priceText = (value: string, discountPercent?: number | null): PriceView | string => {
  const base = toNumericValue(value);
  if (!base) return value;
  if (!discountPercent || discountPercent <= 0) return { final: formatHumanToman(base), rial: formatRialNote(base) };
  const discounted = Math.max(0, Math.round(base * (1 - discountPercent / 100)));
  const finalText = formatHumanToman(discounted);
  const originalText = formatHumanToman(base);
  /* اگر قیمت با تخفیف و قیمت اصلی بعد از فرمت یکی شدند، قیمت خط‌خورده معنا ندارد */
  return { final: finalText, rial: formatRialNote(discounted), original: originalText === finalText ? undefined : originalText };
};

export default function ContentPage({ kind, title, description, eyebrow = 'کاربان' }: Props) {
  const [typeFilter, setTypeFilter] = useState('همه انواع قرارداد');
  const [searchQuery, setSearchQuery] = useState('');
  const [industryFilter, setIndustryFilter] = useState('همه صنف‌ها');
  const [dbContracts, setDbContracts] = useState<ContractItem[]>([]);
  const [loadingContracts, setLoadingContracts] = useState(true);

  useEffect(() => {
    if (kind !== 'contracts') {
      setLoadingContracts(false);
      return;
    }

    let active = true;
    supabase
      .from('contracts')
           .select('id,title,type,industry,summary,body,pdf_url')
      .order('id', { ascending: false })
      .then(({ data, error }) => {
        if (!active) return;
        if (error || !data || data.length === 0) {
          setDbContracts(contractCatalog as ContractItem[]);
        } else {
          setDbContracts(
            data.map((item: Record<string, unknown>, index: number) => ({
              id: item.id as string,
              title: item.title as string,
              type: (item.type as string) || '',
              industry: (item.industry as string) || '',
              description: (item.summary as string) || (item.description as string) || '',
              body: (item.body as string) || '',
              icon: index % icons.length,
            })),
          );
        }
        setLoadingContracts(false);
      });

    return () => {
      active = false;
    };
  }, [kind]);

  const filteredContracts = useMemo(
    () =>
      dbContracts.filter((item) => {
        const matchType = typeFilter === 'همه انواع قرارداد' || item.type === typeFilter;
        const matchInd = industryFilter === 'همه صنف‌ها' || item.industry === industryFilter;
        const term = searchQuery.trim().toLowerCase();
        const matchSearch =
          term === '' ||
          item.title.toLowerCase().includes(term) ||
          (item.description || '').toLowerCase().includes(term) ||
          (item.body || '').toLowerCase().includes(term);
        return matchType && matchInd && matchSearch;
      }),
    [dbContracts, typeFilter, industryFilter, searchQuery],
  );

  return (
    <section className={`inner-page ${kind === 'tools' ? 'tools-page' : ''}`}>
      <div className={`container ${kind === 'contracts' || kind === 'tools' ? '' : 'narrow-content'}`}>
        <span className="eyebrow">{eyebrow}</span>
        <h1>{title}</h1>
        <p className="lead">{description}</p>

        {kind === 'knowledge' && (
          <div className="category-grid">
            {KNOWLEDGE_CATEGORIES.map((item, index) => {
              const Icon = icons[index];
              return (
                <a href={`/دانشنامه/${categorySlug(item)}`} className="category-card" key={item}>
                  <Icon />
                  <h2>{item}</h2>
                  <p>{CATEGORY_CARD_TEXT[item] || 'راهنماها و مقاله‌های کاربردی برای تصمیم‌های مطمئن‌تر.'}</p>
                  <ArrowLeft size={16} />
                </a>
              );
            })}
          </div>
        )}

        {kind === 'contracts' && (
          <>
            <div className="filter-panel">
              <strong>جست‌وجو و فیلتر قراردادها</strong>
              <div className="filter-row">
                <input type="text" placeholder="جست‌وجو در قراردادها..." value={searchQuery} onChange={(e) => setSearchQuery(e.target.value)} style={{ flex: 1 }} />
                <select value={typeFilter} onChange={(event) => setTypeFilter(event.target.value)} aria-label="نوع قرارداد">
                  <option>همه انواع قرارداد</option>
                  {CONTRACT_TYPES.map((item) => (
                    <option key={item}>{item}</option>
                  ))}
                </select>
                <select value={industryFilter} onChange={(event) => setIndustryFilter(event.target.value)} aria-label="صنف یا شغل">
                  <option>همه صنف‌ها</option>
                  {INDUSTRIES.map((item) => (
                    <option key={item}>{item}</option>
                  ))}
                </select>
              </div>
              <small>{filteredContracts.length.toLocaleString('fa-IR')} قرارداد متناسب با انتخاب شما</small>
            </div>

            {loadingContracts ? (
              <KarbanLoader label="در حال دریافت قراردادها…" />
            ) : (
              <div className="contract-grid">
                {filteredContracts.map((item) => {
                  const Icon = icons[item.icon || 0];
                  return (
                    <article className="contract-card" key={item.id}>
                      <div className="contract-card-top">
                        <Icon />
                        <div>
                          <small>{item.industry}</small>
                          <h2>{item.title}</h2>
                          <p>{item.description}</p>
                        </div>
                      </div>
                      <div className="contract-tiers">
                        <span>عمومی <b>رایگان</b></span>
                        <span>تخصصی <b>قیمت ثابت</b></span>
                        <span>اختصاصی <b>متخصص</b></span>
                      </div>
                      <a className="button button-small" href={`/قراردادها/${item.id}`}>
                        مشاهده <ArrowLeft size={15} />
                      </a>
                    </article>
                  );
                })}
              </div>
            )}
          </>
        )}

        {kind === 'tools' && (
          <>
           
            <div className="tool-grid">
              {calculatorItems.map((item) => {
                const Icon = toolIcons[item.icon] || Calculator;
                return (
                  <a className="tool-card" href={item.href} key={item.title}>
                    <div className="tool-icon"><Icon size={22} /></div>
                    <h3>{item.title}</h3>
                    <p>{item.description}</p>
                    <span>ورود به ابزار <ArrowLeft size={15} /></span>
                  </a>
                );
              })}
                        </div>

            <div className="faq-section">
              <h2>پرسش‌های پرتکرار</h2>
              <details><summary>آیا نتایج ماشین‌حساب‌ها مبنای قانونی دارد؟</summary><p>محاسبات بر اساس قانون کار، قانون تأمین اجتماعی و قانون مالیات‌های مستقیم و مصوبات ۱۴۰۵ است؛ برای موارد اختلافی، ملاک نهایی فیش رسمی سازمان‌هاست.</p></details>
              <details><summary>پارامترهای حقوق ۱۴۰۵ از کجا می‌آید؟</summary><p>اعداد پایه، بن و مسکن مطابق بخشنامه سالانه شورای عالی کار است و از پنل مدیریت کاربان قابل به‌روزرسانی است.</p></details>
              <details><summary>سنوات پایان خدمت چگونه محاسبه می‌شود؟</summary><p>به ازای هر سال سابقه، معادل یک ماه آخرین حقوق، مطابق ماده ۲۴ قانون کار؛ برای کمتر از سال، به نسبت ماه‌ها.</p></details>
              <details><summary>نرخ ارزش افزوده سال ۱۴۰۵ چقدر است؟</summary><p>۱۰٪؛ ماشین‌حساب کاربان هر دو حالت «افزودن به پایه» و «استخراج از داخل فاکتور» را محاسبه می‌کند.</p></details>
              <details><summary>مالیات مشاغل چند درصد است؟</summary><p>پلکانی از ۱۵٪ تا ۳۵٪ مطابق ماده ۱۳۱، پس از کسر معافیت سالانه که هر سال در قانون بودجه اعلام می‌شود.</p></details>
            </div>
          </>
        )}

        {kind === 'simple' && (
          <div className="simple-panels">
            <h2>همه‌چیز برای یک تصمیم بهتر</h2>
            <p>{description}</p>
            <a className="button" href="/تماس-با-ما">با ما در تماس باشید <ArrowLeft size={17} /></a>
          </div>
        )}
      </div>
    </section>
  );
}

export function ServicesPage() {
  const [services, setServices] = useState<Service[]>([]);
  /* تنظیمات حسابداری — متن بنر از همان منبع واحد (cfg.trial_days) ساخته می‌شود */
  const [cfg, setCfg] = useState<AccConfig>(DEFAULT_ACC_CONFIG);

  useEffect(() => {
    fetchAccConfig().then(setCfg).catch(() => {});
  }, []);

  useEffect(() => {
    let active = true;
    supabase
      .from('services')
      .select('id,title,price,description,domain,unit,featured,kind,discount_percent')
      .order('created_at')
      .then(({ data, error }) => {
        if (!active) return;
        if (error) {
          console.error('services load failed', error);
          return;
        }
        const list = (data || []) as Service[];
        setServices(list);
        /* Service JSON-LD + breadcrumb — هماهنگ با prerender services block */
        if (list.length) {
          const u = (p: string) => `https://karbanapp.ir${encodeURI(p)}`;
          applySEO({
            title: SERVICES_META.title,
            description: SERVICES_META.description,
            path: '/خدمات',
            image: SERVICES_META.image,
            jsonLd: [
              {
                '@context': 'https://schema.org',
                '@type': 'BreadcrumbList',
                itemListElement: [
                  { '@type': 'ListItem', position: 1, name: 'خانه', item: u('/') },
                  { '@type': 'ListItem', position: 2, name: 'خدمات', item: u('/خدمات') },
                ],
              },
              {
                '@context': 'https://schema.org',
                '@type': 'ItemList',
                name: 'خدمات تخصصی کاربان',
                itemListElement: list.map((s, i) => ({
                  '@type': 'ListItem',
                  position: i + 1,
                  item: {
                    '@type': 'Service',
                    name: s.title,
                    description: s.description || '',
                    url: u(`/سفارش/${s.id}`),
                    provider: { '@type': 'Organization', '@id': 'https://karbanapp.ir/#organization', name: 'کاربان' },
                  },
                })),
              },
            ],
          });
        }
      });
    return () => {
      active = false;
    };
  }, []);

  const consultationServices = services.filter((s) => !s.kind);
  const laborItems = consultationServices.filter((s) => s.domain === 'labor');
  const financialItems = consultationServices.filter((s) => s.domain === 'financial');
  const contractItems = services.filter((s) => s.kind);

  const renderPrice = (value: string, discountPercent?: number | null) => {
    const result = priceText(value, discountPercent);
    if (typeof result === 'string') {
      return <strong>{result}</strong>;
    }
    return (
      <div className="service-price-group">
        <strong>{result.final}</strong>
        {result.original && <del>{result.original}</del>}
        <small>{result.rial}</small>
      </div>
    );
  };

  const renderServiceCard = (plan: Service) => {
    const discounted = plan.discount_percent || 0;
    return (
      <a className={`plan-card plan-link ${plan.featured ? 'plan-featured' : ''}`} href={`/سفارش/${plan.id}`} key={plan.id}>
        {plan.featured && <span className="plan-badge">پیشنهاد کاربان</span>}
        {discounted > 0 && <span className="discount-ribbon">قیمت فعلی</span>}
        <h2>{plan.title}</h2>
        <p>{plan.description}</p>
        {renderPrice(plan.price, discounted)}
        <small>{formatServiceUnit(plan.unit)}</small>
        <span className="plan-cta">{plan.kind ? 'درخواست تنظیم قرارداد' : 'ثبت درخواست مشاوره'} <ArrowLeft size={15} /></span>
      </a>
    );
  };

  return (
    <section className="inner-page">
      <div className="container">
        <div className="narrow-content">
          <span className="eyebrow">خدمات تخصصی کاربان</span>
          <h1>خدمات قراردادی و تخصصی</h1>
          <p className="lead">روی هر خدمت بزنید تا توضیح کامل را ببینید و همان‌جا سفارش بدهید.</p>
        </div>

        <section>
          <h2>نرم‌افزار حسابداری هوشمند کاربان</h2>
          <div className="plans-grid">
            <a className="plan-card plan-featured" href="/حسابداری">
              <span className="plan-badge">تازه در کاربان</span>
              <h2>حسابداری هوشمند کاربان — فاکتور رسمی مطابق قوانین مالیاتی</h2>
              <p>صدور فاکتور رسمی با ساختار صورتحساب الکترونیکی مودیان، دفتر روزنامه و کل خودکار، گزارش ارزش افزوده و معاملات فصلی ماده ۱۶۹، لوگو و امضای اختصاصی شرکت. نسخه آزمایشی {formatFaNumber(cfg.trial_days)} روزه رایگان.</p>
              <span className="plan-cta">شروع حسابداری آزمایشی <ArrowLeft size={15} /></span>
            </a>
          </div>
        </section>

        {laborItems.length > 0 && (
          <section>
            <h2>مشاوره روابط کار</h2>
            <div className="plans-grid">{laborItems.map(renderServiceCard)}</div>
          </section>
        )}

        {financialItems.length > 0 && (
          <section>
            <h2>مشاوره مالی، مالیاتی و حسابرسی</h2>
            <div className="plans-grid">{financialItems.map(renderServiceCard)}</div>
          </section>
        )}

        {contractItems.length > 0 && (
          <section>
            <h2>خدمات قراردادی</h2>
            <div className="plans-grid">{contractItems.map(renderServiceCard)}</div>
          </section>
        )}

        <div className="guarantee">
          <Scale size={23} />
          <span><strong>پیش از هر سفارش،</strong> قوانین و شرایط کاربان را در صفحه «قوانین» بخوانید؛ شفافیت، اصل اول ماست.</span>
        </div>

        <div className="related-box">
          <FileText size={18} />
          <div>
            <strong>صفحات مرتبط</strong>
            <div className="related-links">
              <a href="/قراردادها">بانک قراردادها <ArrowLeft size={14} /></a>
              <a href="/ابزارهای-هوش-مصنوعی/ساخت-قرارداد">ساخت قرارداد هوشمند <ArrowLeft size={14} /></a>
              <a href="/دانشنامه">دانشنامه حقوقی <ArrowLeft size={14} /></a>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

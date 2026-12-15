import { ArrowLeft, BadgeCheck, Calculator, FileSignature, Scale, WalletCards } from 'lucide-react';

const pillars = [
  { icon: Scale, title: 'حقوق و امور قانونی', text: 'قوانین کار، مشاوره تخصصی و پیگیری امور حقوقی', href: '/خدمات' },
  { icon: FileSignature, title: 'قراردادها و اسناد', text: 'تنظیم، بررسی و ساخت قراردادهای تخصصی', href: '/قراردادها' },
  { icon: WalletCards, title: 'حسابداری و حسابرسی', text: 'مدیریت مالی، اسناد حسابداری و گزارش‌های دقیق', href: '/حسابداری' },
  { icon: Calculator, title: 'مالیات و محاسبات', text: 'ابزارهای کاربردی و راهکارهای مالیاتی', href: '/ماشین-حساب' },
];

export default function HomePage() {
  return (
    <div className="home-page karban-editorial-home">
      <section className="kh-hero">
        <div className="kh-hero-image" aria-hidden="true">
          <picture>
            <source type="image/webp" srcSet="/assets/images/hero-main.webp" />
            <img src="/assets/images/hero-main.png" alt="" fetchPriority="high" />
          </picture>
        </div>
        <div className="kh-hero-shade" />
        <div className="container kh-hero-content">
          <div className="kh-hero-copy">
            <span className="kh-kicker"><span /> راهکارهای حقوقی، مالی و مدیریتی</span>
            <h1>پشتوانه‌ای مطمئن<br /><em>برای تصمیم‌های مهم</em></h1>
            <p>کاربان، همراه تخصصی کسب‌وکار شما در امور حقوقی، قراردادها، حسابداری و حسابرسی؛ از تصمیم‌سازی تا اجرای دقیق.</p>
            <div className="kh-actions">
              <a className="kh-primary" href="/خدمات">آشنایی با راهکارهای کاربان <ArrowLeft size={17} /></a>
              <a className="kh-secondary" href="/حسابداری">ورود به نرم‌افزار حسابداری</a>
            </div>
            <div className="kh-trust-note"><BadgeCheck size={17} /> دانش تخصصی، ابزار کاربردی، همراهی قابل اتکا</div>
          </div>
          <div className="kh-hero-caption">
            <span>کاربان</span>
            <b>دانش و اطمینان، در کنار کسب‌وکار شما</b>
          </div>
        </div>
        <div className="kh-scroll-mark" aria-hidden="true"><span /></div>
      </section>

      <section className="kh-pillars">
        <div className="container">
          <div className="kh-section-heading">
            <div><span className="kh-overline">خدمات تخصصی کاربان</span><h2>هر آنچه برای اداره مطمئن کسب‌وکار نیاز دارید</h2></div>
            <a href="/خدمات">مشاهده همه خدمات <ArrowLeft size={16} /></a>
          </div>
          <div className="kh-pillar-grid">
            {pillars.map(({ icon: Icon, title, text, href }, i) => (
              <a className="kh-pillar" href={href} key={title}>
                <span className="kh-pillar-index">۰{i + ۱}</span>
                <span className="kh-pillar-icon"><Icon size={25} strokeWidth={1.5} /></span>
                <h3>{title}</h3><p>{text}</p>
                <span className="kh-pillar-link">ورود به بخش <ArrowLeft size={15} /></span>
              </a>
            ))}
          </div>
        </div>
      </section>
      <section className="kh-bottom-band">
        <div className="container">
          <div><span className="kh-overline">یک نقطه شروع مطمئن</span><h2>مسیر درست را با کاربان آغاز کنید.</h2></div>
          <a href="/تماس-با-ما">ارتباط با کارشناسان <ArrowLeft size={17} /></a>
        </div>
      </section>
    </div>
  );
}

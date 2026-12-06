import { useState } from 'react';
import { CheckCircle2, Instagram, Mail, Phone } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { isIranianMobile } from '@/lib/validation';
import { normalizeMobile } from '@/lib/normalize';
import { notifyAdmin } from '@/lib/notify';

const toEnDigits = (value: string) => value.replace(/[۰-۹]/g, (d) => String('۰۱۲۳۴۵۶۷۸۹'.indexOf(d)));

export default function SiteFooter() {
  const [mobile, setMobile] = useState('');
  const [state, setState] = useState<'idle' | 'loading' | 'ok' | 'dup' | 'err' | 'net'>('idle');

  async function subscribe(e: React.FormEvent) {
    e.preventDefault();
    if (state === 'loading') return; /* جلوگیری از submit چندباره */
    const cleaned = toEnDigits(mobile).trim();
    if (!isIranianMobile(cleaned)) {
      setState('err');
      return;
    }
    setState('loading');
    const { error } = await supabase.from('newsletter').insert({ mobile: normalizeMobile(cleaned) });
    if (error) {
      setState(error.code === '23505' ? 'dup' : 'net');
      return;
    }
    setState('ok');
    void notifyAdmin(`📰 عضویت جدید خبرنامه: ${normalizeMobile(cleaned)}`);
    setMobile('');
  }

  return (
    <footer className="site-footer">
      <div className="footer-pattern" />
      <div className="container footer-grid">
        <div className="footer-brand">
          <picture>
            <source type="image/webp" srcSet="/assets/images/Gemini_Generated_Image_3xp4kz3xp4kz3xp4-removebg-preview.webp" />
            <img src="/assets/images/Gemini_Generated_Image_3xp4kz3xp4kz3xp4-removebg-preview.png" alt="کاربان" width={669} height={373} />
          </picture>
          <p>مرجع هوشمند مدیریت کسب‌وکار برای کارفرمایان، کارمندان و فریلنسرها؛ از قرارداد تا آرامش.</p>
          <div className="socials">
            <a href="https://www.instagram.com/karbanapp" target="_blank" rel="noopener" aria-label="اینستاگرام کاربان"><Instagram size={18} /></a>
            <a href="/تماس-با-ما" aria-label="راه‌های تماس با کاربان"><Phone size={18} /></a>
          </div>
        </div>
        <div>
          <h3>دسترسی سریع</h3>
          <a href="/فاکتورساز">فاکتورساز آنلاین</a>
          <a href="/دانشنامه">دانشنامه</a>
          <a href="/قراردادها">قراردادها</a>
          <a href="/خدمات">خدمات</a>
          <a href="/ابزارهای-هوش-مصنوعی">ماشین‌حساب‌ها و ابزارها</a>
                    <a href="/درخواست‌های-اداری">درخواست‌های اداری</a>
        </div>
        <div>
          <h3>کاربان</h3>
          <a href="/درباره-ما">درباره ما</a>
          <a href="/تماس-با-ما">تماس با ما</a>
          <a href="/قوانین">قوانین و شرایط</a>
          <a href="/حریم-خصوصی">حریم خصوصی</a>
        </div>
        <div>
          <h3>تماس</h3>
          <p className="contact-line"><Phone size={16} /> ۰۲۱-۸۸۳۴۲۶۷۹</p>
          <p className="contact-line"><Mail size={16} /> hello@karbanapp.ir</p>
          <p className="footer-address">تهران، خیابان کریمخان، خیابان سنایی، پلاک ۶۱، طبقه سوم</p>
        </div>
      </div>

      <div className="container footer-news-strip">
        <div className="news-copy">
          <h3>خبرنامه کاربان</h3>
          <p>تغییرات قوانین، مهلت‌های مالیاتی و ابزارهای جدید؛ ماهی یک پیام، بدون اسپم.</p>
        </div>
        <form className="news-form" onSubmit={subscribe}>
          <input type="tel" inputMode="tel" value={mobile} onChange={(e) => { setMobile(e.target.value); if (state !== 'loading') setState('idle'); }} placeholder="شماره موبایل" aria-label="شماره موبایل برای خبرنامه" disabled={state === 'loading'} />
          <button className="button" type="submit" disabled={state === 'loading'}>{state === 'loading' ? 'در حال ثبت…' : 'عضویت'}</button>
        </form>
        <div className="news-msg">
          {state === 'ok' && <small className="news-ok"><CheckCircle2 size={14} /> عضویت شما در خبرنامه ثبت شد.</small>}
          {state === 'dup' && <small className="news-ok">این شماره قبلاً عضو شده است.</small>}
          {state === 'err' && <small className="news-err">شماره معتبر وارد کنید؛ نمونه: ۰۹۱۲۳۴۵۶۷۸۹</small>}
          {state === 'net' && <small className="news-err">خطا در ارتباط با سرور؛ چند لحظه بعد دوباره تلاش کن.</small>}
        </div>
      </div>

      <div className="container footer-bottom">
        <span>© ۱۴۰۵ کاربان. تمام حقوق محفوظ است.</span>
        <a
          referrerPolicy="origin"
          target="_blank"
          rel="noopener"
          href="https://trustseal.enamad.ir/?id=7297333&Code=m8Vg4QZHpHJK5T6xbE0MeUFlG3eSJU74"
          aria-label="نماد اعتماد الکترونیکی"
          title="نماد اعتماد الکترونیکی"
        >
          <img
            referrerPolicy="origin"
            src="https://trustseal.enamad.ir/logo.aspx?id=7297333&Code=m8Vg4QZHpHJK5T6xbE0MeUFlG3eSJU74"
            alt="نماد اعتماد الکترونیکی"
            loading="lazy"
            style={{ width: '54px', height: '54px', objectFit: 'contain', background: '#fff', borderRadius: '10px', padding: '4px', display: 'block' }}
          />
        </a>
        <span>ساخته‌شده برای رشد کسب‌وکارهای ایرانی</span>
      </div>
    </footer>
  );
}

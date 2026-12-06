import { createClient } from '@supabase/supabase-js';

/* نشانی و کلید عمومی (anon) از env خوانده می‌شود — کلید در ریپو هاردکد نمی‌شود.
   در Vercel باید VITE_SUPABASE_URL و VITE_SUPABASE_ANON_KEY تنظیم شود؛
   نشانی پروژه عمومی است و به‌عنوان fallback محلی می‌ماند */
const supabaseUrl = import.meta.env.VITE_SUPABASE_URL || 'https://rocjeanizzhfvhnuhnms.supabase.co';
const supabaseAnonKey: string = import.meta.env.VITE_SUPABASE_ANON_KEY || '';

export const supabase = createClient(supabaseUrl, supabaseAnonKey || 'MISSING_VITE_SUPABASE_ANON_KEY', {
  auth: {
    persistSession: true,
    autoRefreshToken: true,
    /* خواندن ?code= (PKCE) یا #access_token (legacy) پس از برگشت OAuth گوگل */
    detectSessionInUrl: true,
    /* فلوی PKCE (توصیهٔ supabase-js v2): کد یک‌بارمصرف به‌جای توکن در fragment —
       نشست با exchangeCodeForSession در سرور ساپابیس مبادله می‌شود و توکن
       دیگر در تاریخچهٔ مرورگر/ریفرر دیده نمی‌شود */
    flowType: 'pkce',
  },
});

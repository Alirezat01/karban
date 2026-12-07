import { createClient } from '@supabase/supabase-js';

/* نشانی و کلید anon از env خوانده می‌شود؛ env در صورت تنظیم مقدم است.
   کلید anon «عمومی» است (طراحی Supabase — در باندل هر کلاینتی دیده می‌شود و امنیت داده
   با RLS تضمین می‌شود، نه با مخفی‌بودن این کلید)، پس به‌عنوان fallback می‌ماند تا حذف
   env در Vercel باعث خاموش‌شدن محتوای دیتابیسی (قراردادها/مقالات) نشود */
const supabaseUrl = import.meta.env.VITE_SUPABASE_URL || 'https://rocjeanizzhfvhnuhnms.supabase.co';
const supabaseAnonKey: string =
  import.meta.env.VITE_SUPABASE_ANON_KEY ||
  'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InJvY2plYW5penpoZnZobnVobm1zIiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODY0NDQwMDcsImV4cCI6MjEwMjAyMDAwN30.Br3brGTpjWnI7ilghPka_DyYUQU7e9eYIPv88Ehqy6g';

export const supabase = createClient(supabaseUrl, supabaseAnonKey, {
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

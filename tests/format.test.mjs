/* ═════════════════════════════════════════════════════════════════════
   تست formatHumanToman و formatServiceUnit — اجرا: node tests/format.test.mjs
   منطق مستقیماً از src/lib/format.ts import می‌شود (Node 22.6+ strip-types؛
   این پروژه روی Node 24 اجرا می‌شود) — بدون وابستگی خارجی، فقط node:assert.
   ═════════════════════════════════════════════════════════════════════ */
import assert from 'node:assert/strict';
import { formatHumanToman, formatServiceUnit } from '../src/lib/format.ts';

let failed = 0;
const check = (name, actual, expected) => {
  const ok = actual === expected;
  if (!ok) failed++;
  console.log(`${ok ? '✓' : '✗'} ${name} → ${actual}${ok ? '' : ` (انتظار: ${expected})`}`);
};

/* موارد درخواستی مالک — قیمت‌های واقعی خدمات */
check('2,900,000 ریال', formatHumanToman(2900000), '۲۹۰ هزار تومان');
check('8,900,000 ریال', formatHumanToman(8900000), '۸۹۰ هزار تومان');
check('15,000,000 ریال', formatHumanToman(15000000), '۱ میلیون و ۵۰۰ هزار تومان');
check('23,750,000 ریال', formatHumanToman(23750000), '۲ میلیون و ۳۷۵ هزار تومان');
check('29,000,000 ریال', formatHumanToman(29000000), '۲ میلیون و ۹۰۰ هزار تومان');
check('47,500,000 ریال', formatHumanToman(47500000), '۴ میلیون و ۷۵۰ هزار تومان');
check('135,000,000 ریال', formatHumanToman(135000000), '۱۳ میلیون و ۵۰۰ هزار تومان');
check('241,530,000 ریال', formatHumanToman(241530000), '۲۴ میلیون و ۱۵۳ هزار تومان');
check('249,000,000 ریال', formatHumanToman(249000000), '۲۴ میلیون و ۹۰۰ هزار تومان');

/* مرزها و حالت‌های تکمیلی */
check('1,000,000 میلیون دقیق', formatHumanToman(10000000), '۱ میلیون تومان');
check('290,000 ریال', formatHumanToman(290000), '۲۹ هزار تومان');
check('۵٬۰۰۰ ریال (زیر ۱٬۰۰۰ تومان)', formatHumanToman(5000), '۵۰۰ تومان');
check('مبلغ بدون بخش‌پذیری هزار', formatHumanToman(241234560), '۲۴٬۱۲۳٬۴۵۶ تومان');
check('۱٬۲۳۴٬۵۶۷ ریال', formatHumanToman(1234567), '۱۲۳٬۴۵۷ تومان');
check('متن رشته‌ای با ارقام فارسی', formatHumanToman('۱۵٬۰۰۰٬۰۰۰'), '۱ میلیون و ۵۰۰ هزار تومان');

/* helper واحد خدمات */
check('واحد «20دقیقه»', formatServiceUnit('20دقیقه'), '۲۰ دقیقه');
check('واحد «۳۰ دقیقه»', formatServiceUnit('۳۰ دقیقه'), '۳۰ دقیقه');
check('واحد «۱ ساعت»', formatServiceUnit('۱ ساعت'), '۱ ساعت');

if (failed > 0) {
  console.error(`\n${failed} تست شکست خورد ✗`);
  process.exit(1);
}
console.log('\nهمه تست‌های فرمت پاس شد ✓');

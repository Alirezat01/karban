import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { ArrowLeft, Scale, ShieldCheck, Table2 } from 'lucide-react';
import { legalConfig, legalNotes } from '@/data/config';
import { supabase } from '@/lib/supabase';
import { formatRial, formatFaNumber } from '@/lib/format';
import { calculatePayrollTax, payrollTaxConfigFromAdmin, sanitizeAdminExemption } from '@/lib/payrollTax';
import FaNumberInput from '@/components/FaNumberInput';
import calcSeo from '@/data/calc-seo.json';

type CalcSeoEntry = {
  about: string[];
  how: string[];
  example: string[];
  laws: string[];
  faqs: [string, string][];
  links: { href: string; label: string }[];
};
const calcSeoMap = calcSeo as unknown as Record<string, CalcSeoEntry>;

export type CalcType = 'salary' | 'hire' | 'severance' | 'retirement' | 'overtime' | 'business-tax' | 'vat' | 'salary-tax' | 'eydi' | 'insurance' | 'leave' | 'termination' | 'company-reg';

type Props = { type: CalcType; title: string; description: string };

type Params = {
  salary: { base: number; bon: number; housing: number; family: number; child_per: number; overtime_coef: number; insurance_employee: number; tax_exempt_monthly: number };
  hiring: { insurance_employer: number; severance_months: number; eydi_months: number; leave_days: number };
  tax_brackets: number[];
  business_exempt: number;
  bracket_caps: number[];
  vat_rate: number;
  retirement: { min_years: number; min_age: number; alt_years: number; alt_age: number; max_years: number };
};

const defaultParams: Params = {
  salary: {
    base: legalConfig.baseSalaryDaily * 30,
    bon: legalConfig.foodAllowanceMonthly,
    housing: legalConfig.housingAllowanceMonthly,
    family: legalConfig.familyAllowanceMonthly,
    child_per: legalConfig.childAllowanceMonthly,
    overtime_coef: legalConfig.overtimeMultiplier,
    insurance_employee: legalConfig.insuranceEmployeeRate,
    tax_exempt_monthly: legalConfig.taxExemptionMonthly,
  },
  hiring: { insurance_employer: legalConfig.insuranceEmployerRate, severance_months: 1, eydi_months: 2, leave_days: 26 },
  tax_brackets: [15, 20, 25, 30, 35],
  business_exempt: 400000000,
  bracket_caps: [2000000000, 4000000000, 10000000000, 50000000000],
  vat_rate: 10,
  retirement: { min_years: 20, min_age: 60, alt_years: 30, alt_age: 50, max_years: 42 },
};

const noteKey: Record<CalcType, string> = {
  salary: 'محاسبه-حقوق',
  hire: 'هزینه-استخدام',
  severance: 'سنوات',
  retirement: 'بازنشستگی',
  overtime: 'اضافه-کاری',
  'business-tax': 'مالیات-مشاغل',
  vat: 'ارزش-افزوده',
  'salary-tax': 'مالیات-حقوق',
  eydi: 'عیدی-و-پاداش',
  insurance: 'بیمه-تامین-اجتماعی',
  leave: 'مرخصی',
  termination: 'مزایای-پایان-همکاری',
  'company-reg': 'ثبت-شرکت',
};

function CalcTable({ valueHeader = 'مبلغ (ریال)', children }: { valueHeader?: string; children: ReactNode }) {
  return (
    <div className="calc-table-wrap">
      <table className="calc-table">
        <thead>
          <tr>
            <th>شرح</th>
            <th>{valueHeader}</th>
          </tr>
        </thead>
        <tbody>{children}</tbody>
      </table>
    </div>
  );
}

function TRow({ label, value, strong, minus, ok, no }: { label: string; value: string; strong?: boolean; minus?: boolean; ok?: boolean; no?: boolean }) {
  const cls = [strong ? 'is-total' : '', minus ? 'is-minus' : '', ok ? 'is-ok' : '', no ? 'is-no' : ''].filter(Boolean).join(' ');
  return (
    <tr className={cls || undefined}>
      <td>{minus ? '− ' : ''}{label}</td>
      <td>{value}</td>
    </tr>
  );
}

function ParamsTitle() {
  return (
    <h3 className="calc-subtitle"><Table2 size={16} /> پارامترهای قانونی ۱۴۰۵ اعمال‌شده</h3>
  );
}

export default function CalculatorPage({ type, title, description }: Props) {
  const [params, setParams] = useState<Params>(defaultParams);

  const [base, setBase] = useState(defaultParams.salary.base);
  /* اگر کاربر حقوق پایه را دستی وارد کرده باشد، تنظیمات ادمین دیگر آن را بازنویسی نمی‌کند */
  const userEditedBaseRef = useRef(false);
  const onBaseChange = (v: number) => {
    userEditedBaseRef.current = true;
    setBase(v);
  };
  const [overtimeHours, setOvertimeHours] = useState(0);
  const [childrenCount, setChildrenCount] = useState(0);
  const [married, setMarried] = useState(false);
  const [bonus, setBonus] = useState(0);
  const [deduction, setDeduction] = useState(0);

  const [years, setYears] = useState(10);
  const [age, setAge] = useState(40);
  const [insuredYears, setInsuredYears] = useState(10);

  const [revenue, setRevenue] = useState(5000000000);
  const [expenses, setExpenses] = useState(3000000000);

  const [vatAmount, setVatAmount] = useState(100000000);
  const [vatMode, setVatMode] = useState<'add' | 'inside'>('add');

  const [eydiMonths, setEydiMonths] = useState(12);
  const [insuredBase, setInsuredBase] = useState(defaultParams.salary.base + defaultParams.salary.bon + defaultParams.salary.housing);
  const [earnedDays, setEarnedDays] = useState(26);
  const [usedDays, setUsedDays] = useState(14);
  const [termMonths, setTermMonths] = useState(12);
  const [remainingLeave, setRemainingLeave] = useState(6);

  /* ماشین‌حساب ثبت شرکت/برند */
  const [companyType, setCompanyType] = useState<'private' | 'llp' | 'individual'>('private');
  const [hasBrand, setHasBrand] = useState(true);
  const [extraShares, setExtraShares] = useState(0);

  useEffect(() => {
    let active = true;
    supabase
      .from('app_settings')
      .select('value')
      .eq('key', 'calc_1405')
      .maybeSingle()
      .then(({ data }) => {
        if (!active || !data) return;
        const v = data.value as Record<string, unknown>;
        /* حقوق پایه فرم هم از تنظیمات ادمین به‌روز می‌شود — مگر اینکه کاربر
           خودش مقداری وارد کرده باشد (userEditedBaseRef) */
        const adminBase = (v.salary as Record<string, unknown> | undefined)?.base;
        if (!userEditedBaseRef.current && typeof adminBase === 'number') setBase(adminBase);
        setParams((prev) => {
          const salary = { ...prev.salary, ...((v.salary as object) || {}) };
          return {
            ...prev,
            /* معافیت مالیات حقوق ۱۴۰۵ پیش از استفاده اعتبارسنجی می‌شود؛ مقدار
               مشکوک ادمین (خطای واحد تومان/ریال) با مقدار رسمی جایگزین می‌شود */
            salary: { ...salary, tax_exempt_monthly: sanitizeAdminExemption(salary.tax_exempt_monthly) },
            hiring: { ...prev.hiring, ...((v.hiring as object) || {}) },
            tax_brackets: (v.tax_brackets as number[]) || prev.tax_brackets,
            business_exempt: (v.business_exempt as number) || prev.business_exempt,
            bracket_caps: (v.bracket_caps as number[]) || prev.bracket_caps,
            vat_rate: (v.vat_rate as number) || prev.vat_rate,
            retirement: { ...prev.retirement, ...((v.retirement as object) || {}) },
          };
        });
      });
    return () => { active = false; };
  }, []);

  const hourly = useMemo(() => base / 220, [base]);

  const salaryResult = useMemo(() => {
    const overtimePay = Math.round(hourly * params.salary.overtime_coef * overtimeHours);
    const familyPay = married ? params.salary.family : 0;
    const childPay = childrenCount * params.salary.child_per;
    const gross = base + params.salary.bon + params.salary.housing + familyPay + childPay + overtimePay + bonus;
    const insurance = Math.round((base + params.salary.bon + params.salary.housing) * params.salary.insurance_employee);
    /* مالیات از موتور واحد payrollTax — همان موتور ماشین‌حساب «مالیات حقوق» */
    const tax = calculatePayrollTax(gross, payrollTaxConfigFromAdmin(params.salary.tax_exempt_monthly), insurance).monthlyTax;
    const net = gross - insurance - tax - deduction;
    return { overtimePay, familyPay, childPay, gross, insurance, tax, net };
  }, [base, bonus, deduction, hourly, married, childrenCount, overtimeHours, params.salary]);

  const hireResult = useMemo(() => {
    const insurance = Math.round((base + params.salary.bon + params.salary.housing) * params.hiring.insurance_employer);
    const severance = Math.round((base * params.hiring.severance_months) / 12);
    const eydi = Math.round((base * params.hiring.eydi_months) / 12);
    const total = base + params.salary.bon + params.salary.housing + insurance + severance + eydi;
    return { insurance, severance, eydi, total, yearly: total * 12 };
  }, [base, params]);

  const severanceResult = useMemo(() => ({ total: Math.round(base * years), perYear: base }), [base, years]);

  const retirementResult = useMemo(() => {
    const r = params.retirement;
    const normal = age >= r.min_age && insuredYears >= r.min_years;
    const early = age >= r.alt_age && insuredYears >= r.alt_years;
    const full = insuredYears >= r.max_years;
    const status = full || normal || early;
    const pension = Math.round(base * Math.min(1, insuredYears / 30));
    return { normal, early, full, status, pension };
  }, [age, insuredYears, base, params.retirement]);

  const overtimeResult = useMemo(() => ({ pay: Math.round(hourly * params.salary.overtime_coef * overtimeHours), hourly }), [hourly, overtimeHours, params.salary.overtime_coef]);

  const businessTaxResult = useMemo(() => {
    const profit = Math.max(0, revenue - expenses);
    const taxable = Math.max(0, profit - params.business_exempt);
    const rates = params.tax_brackets;
    const caps = [...params.bracket_caps, Infinity];
    let rest = taxable;
    let prev = 0;
    const rows: { label: string; amount: number }[] = [];
    for (let i = 0; i < rates.length; i++) {
      const slice = Math.min(rest, caps[i] - prev);
      if (slice > 0) rows.push({ label: `پله ${i + 1} — ${rates[i]}٪`, amount: Math.round((slice * rates[i]) / 100) });
      rest -= slice;
      prev = caps[i];
      if (rest <= 0) break;
    }
    const total = rows.reduce((s, r) => s + r.amount, 0);
    return { profit, taxable, rows, total, effective: profit > 0 ? Math.round((total / profit) * 1000) / 10 : 0 };
  }, [revenue, expenses, params.business_exempt, params.tax_brackets, params.bracket_caps]);

  const vatResult = useMemo(() => {
    const rate = params.vat_rate / 100;
    if (vatMode === 'add') {
      return { vat: Math.round(vatAmount * rate), gross: Math.round(vatAmount * (1 + rate)), net: vatAmount };
    }
    const net = Math.round(vatAmount / (1 + rate));
    return { vat: vatAmount - net, gross: vatAmount, net };
  }, [vatAmount, vatMode, params.vat_rate]);

  const salaryTaxResult = useMemo(() => {
    /* کاربر فقط «حقوق ماهانه مشمول» را وارد می‌کند — بیمه ۷٪ هم از همین مبلغ
       حساب می‌شود، نه از ترکیب پایه + بن + مسکن (هم‌راستا با متن راهنمای صفحه) */
    const insurance = Math.round(base * params.salary.insurance_employee);
    /* همان موتور واحد مالیات حقوق — برای ورودی مشابه، خروجی دو ماشین‌حساب همیشه برابر است */
    const result = calculatePayrollTax(base, payrollTaxConfigFromAdmin(params.salary.tax_exempt_monthly), insurance);
    /* معافیت نمایشی از خروجی خود موتور می‌آید تا UI همیشه همان عدد اعمال‌شده را نشان دهد */
    return { insurance, exemption: result.monthlyExemption, monthlyTaxable: result.taxableIncome, rows: result.bracketBreakdown, monthly: result.monthlyTax, annual: result.annualTax };
  }, [base, params.salary]);

  const eydiResult = useMemo(() => {
    const months = Math.min(12, Math.max(0, eydiMonths));
    const yearly = Math.round(base * 2);
    const total = Math.round((yearly * months) / 12);
    const monthlySaving = Math.round(yearly / 12);
    return { yearly, months, total, monthlySaving };
  }, [base, eydiMonths]);

  const insuranceResult = useMemo(() => {
    const worker = Math.round(insuredBase * 0.07);
    const employer = Math.round(insuredBase * 0.2);
    const unemployment = Math.round(insuredBase * 0.03);
    return { worker, employer, unemployment, employerTotal: employer + unemployment, grand: worker + employer + unemployment };
  }, [insuredBase]);

  const leaveResult = useMemo(() => {
    const perDay = Math.round(base / 30);
    const remaining = Math.max(0, earnedDays - usedDays);
    return { perDay, remaining, value: remaining * perDay };
  }, [base, earnedDays, usedDays]);

  const terminationResult = useMemo(() => {
    const severance = Math.round(base * years);
    const eydi = Math.round((base * 2 * Math.min(12, Math.max(0, termMonths))) / 12);
    const leaveValue = remainingLeave * Math.round(base / 30);
    return { severance, eydi, leaveValue, total: severance + eydi + leaveValue };
  }, [base, years, termMonths, remainingLeave]);

  /* ماشین‌حساب ثبت شرکت و برند — هزینه‌های ثبت در اداره ثبت شرکت‌ها و مالکیت معنوی (۱۴۰۵) */
  const companyRegResult = useMemo(() => {
    /* تعرفه‌های پایه (ریال) — بر اساس تعرفه‌های ۱۴۰۴ که هنوز معتبر است */
    const baseFees = {
      private: 1_700_000,    /* شرکت سهامی خاص */
      llp: 1_500_000,        /* شرکت با مسئولیت محدود */
      individual: 500_000,    /* کسب و کار فردی */
    };
    const regFee = baseFees[companyType];

    /* هزینه‌های جانبی */
    const notary = companyType === 'individual' ? 0 : 800_000;       /* دفتر اسناد رسمی */
    const gazette = companyType === 'individual' ? 0 : 350_000;     /* آگهی روزنامه رسمی */
    const unionFee = companyType === 'individual' ? 200_000 : 600_000; /* اتاق بازرگانی/صنف */
    const seal = companyType === 'individual' ? 0 : 450_000;          /* لوح و مهر */
    const statCard = companyType === 'individual' ? 0 : 250_000;      /* کارت آمار */
    const extraShareFee = extraShares * 50_000;                      /* هر سهام اضافه */

    /* ثبت برند در مالکیت معنوی */
    const brandReg = hasBrand ? 1_200_000 : 0;                       /* حق ثبت برای یک کلاس */
    const brandClasses = hasBrand ? 1 : 0;
    const attorneyFee = hasBrand ? 3_000_000 : 0;                    /* حق‌الزحمه وکیل مالکیت صنعتی */

    const total = regFee + notary + gazette + unionFee + seal + statCard + extraShareFee + brandReg + attorneyFee;
    return {
      regFee, notary, gazette, unionFee, seal, statCard, extraShareFee,
      brandReg, brandClasses, attorneyFee,
      total,
      companyLabel: companyType === 'private' ? 'شرکت سهامی خاص' : companyType === 'llp' ? 'با مسئولیت محدود' : 'کسب و کار فردی',
    };
  }, [companyType, hasBrand, extraShares]);

  const notes = legalNotes[noteKey[type]] || [];
  const seo = calcSeoMap[noteKey[type]];

  return (
    <section className="inner-page">
      <div className="container narrow-content">
        <span className="eyebrow">ماشین‌حساب‌های کاربان · قانون کار ۱۴۰۵</span>
        <h1>{title}</h1>
        <p className="lead">{description}</p>

        <div className="contact-card calc-card">
          {type === 'salary' && (
            <>
              <label>حقوق پایه ماهانه (ریال)
                <FaNumberInput value={base} onChange={onBaseChange} />
              </label>
              <label>ساعت اضافه‌کاری در ماه
                <FaNumberInput value={overtimeHours} onChange={setOvertimeHours} />
              </label>
              <label>تعداد فرزند
                <FaNumberInput value={childrenCount} onChange={setChildrenCount} />
              </label>
              <label className="terms-check">
                <input type="checkbox" checked={married} onChange={(e) => setMarried(e.target.checked)} />
                <span>متأهل هستم (حق عائله‌مندی)</span>
              </label>
              <label>پاداش و سایر مزایا (ریال)
                <FaNumberInput value={bonus} onChange={setBonus} />
              </label>
              <label>کسورات دیگر (ریال)
                <FaNumberInput value={deduction} onChange={setDeduction} />
              </label>
              <CalcTable>
                <TRow label="حقوق پایه" value={formatRial(base)} />
                <TRow label="بن کارگری" value={formatRial(params.salary.bon)} />
                <TRow label="کمک مسکن" value={formatRial(params.salary.housing)} />
                {married && <TRow label="عائله‌مندی" value={formatRial(salaryResult.familyPay)} />}
                {childrenCount > 0 && <TRow label={`اولاد (${formatFaNumber(childrenCount)} فرزند)`} value={formatRial(salaryResult.childPay)} />}
                {overtimeHours > 0 && <TRow label={`اضافه‌کاری (${formatFaNumber(overtimeHours)} ساعت)`} value={formatRial(salaryResult.overtimePay)} />}
                {bonus > 0 && <TRow label="پاداش و مزایا" value={formatRial(bonus)} />}
                <TRow label="جمع ناخالص" value={formatRial(salaryResult.gross)} strong />
                <TRow label="بیمه سهم کارگر (۷٪)" value={formatRial(salaryResult.insurance)} minus />
                <TRow label="مالیات حقوق" value={formatRial(salaryResult.tax)} minus />
                {deduction > 0 && <TRow label="کسورات دیگر" value={formatRial(deduction)} minus />}
                <TRow label="خالص دریافتی" value={formatRial(salaryResult.net)} strong />
              </CalcTable>

              <ParamsTitle />
              <CalcTable valueHeader="مبلغ ماهانه (ریال)">
                <TRow label="حقوق پایه (ماهانه)" value={formatRial(params.salary.base)} />
                <TRow label="بن کارگری" value={formatRial(params.salary.bon)} />
                <TRow label="کمک‌هزینه مسکن" value={formatRial(params.salary.housing)} />
                <TRow label="حق اولاد (هر فرزند)" value={formatRial(params.salary.child_per)} />
                <TRow label="معافیت مالیاتی ماهانه" value={formatRial(payrollTaxConfigFromAdmin(params.salary.tax_exempt_monthly).monthlyExemption)} />
                <TRow label="ضریب اضافه‌کاری (ساعت عادی ۲۲۰ ساعت)" value={`× ${formatFaNumber(params.salary.overtime_coef)}`} />
              </CalcTable>
            </>
          )}

          {type === 'hire' && (
            <>
              <label>حقوق پایه ماهانه کارمند (ریال)
                <FaNumberInput value={base} onChange={onBaseChange} />
              </label>
              <CalcTable>
                <TRow label="حقوق پایه" value={formatRial(base)} />
                <TRow label="بن کارگری" value={formatRial(params.salary.bon)} />
                <TRow label="کمک مسکن" value={formatRial(params.salary.housing)} />
                <TRow label={`بیمه سهم کارفرما (${Math.round(params.hiring.insurance_employer * 100)}٪)`} value={formatRial(hireResult.insurance)} minus />
                <TRow label="ذخیره سنوات (ماهانه)" value={formatRial(hireResult.severance)} />
                <TRow label="ذخیره عیدی (ماهانه)" value={formatRial(hireResult.eydi)} />
                <TRow label="بهای تمام‌شدن ماهانه" value={formatRial(hireResult.total)} strong />
                <TRow label="بهای تمام‌شدن سالانه" value={formatRial(hireResult.yearly)} strong />
              </CalcTable>
              <p className="muted-note">هزینه استخدام فقط حقوق نیست؛ بیمه، عیدی و سنوات را هم باید از روز اول کنار بگذارید.</p>
            </>
          )}

          {type === 'severance' && (
            <>
              <label>آخرین حقوق ماهانه (ریال)
                <FaNumberInput value={base} onChange={onBaseChange} />
              </label>
              <label>سابقه کار (سال)
                <FaNumberInput value={years} onChange={setYears} />
              </label>
              <CalcTable>
                <TRow label="سنوات هر سال کار" value={formatRial(severanceResult.perYear)} />
                <TRow label={`جمع سنوات (${formatFaNumber(years)} سال)`} value={formatRial(severanceResult.total)} strong />
              </CalcTable>
            </>
          )}

          {type === 'retirement' && (
            <>
              <label>سن فعلی
                <FaNumberInput value={age} onChange={setAge} />
              </label>
              <label>سابقه پرداخت حق بیمه (سال)
                <FaNumberInput value={insuredYears} onChange={setInsuredYears} />
              </label>
              <label>میانگین حقوق دو سال آخر (ریال)
                <FaNumberInput value={base} onChange={onBaseChange} />
              </label>
              <CalcTable valueHeader="نتیجه">
                <TRow label="شرایط عادی (۶۰ سال + ۲۰ سال سابقه)" value={retirementResult.normal ? '✓ برقرار' : '✗ برقرار نیست'} ok={retirementResult.normal} no={!retirementResult.normal} />
                <TRow label="شرایط جایگزین (۵۰ سال + ۳۰ سال سابقه)" value={retirementResult.early ? '✓ برقرار' : '✗ برقرار نیست'} ok={retirementResult.early} no={!retirementResult.early} />
                <TRow label="بدون شرط سن (۴۲ سال سابقه)" value={retirementResult.full ? '✓ برقرار' : '✗ برقرار نیست'} ok={retirementResult.full} no={!retirementResult.full} />
                <TRow label="برآورد مستمری ماهانه" value={formatRial(retirementResult.pension)} strong />
              </CalcTable>
              {!retirementResult.status && <p className="muted-note">هنوز شرایط بازنشستگی برقرار نیست؛ با افزایش سن یا سابقه دوباره بررسی کنید.</p>}
            </>
          )}

          {type === 'overtime' && (
            <>
              <label>حقوق پایه ماهانه (ریال)
                <FaNumberInput value={base} onChange={onBaseChange} />
              </label>
              <label>ساعت اضافه‌کاری
                <FaNumberInput value={overtimeHours} onChange={setOvertimeHours} />
              </label>
              <CalcTable>
                <TRow label="نرخ هر ساعت عادی (تقسیم بر ۲۲۰ ساعت)" value={formatRial(Math.round(overtimeResult.hourly))} />
                <TRow label={`نرخ هر ساعت اضافه‌کاری (×${formatFaNumber(params.salary.overtime_coef)})`} value={formatRial(Math.round(overtimeResult.hourly * params.salary.overtime_coef))} />
                <TRow label={`جمع ${formatFaNumber(overtimeHours)} ساعت اضافه‌کاری`} value={formatRial(overtimeResult.pay)} strong />
              </CalcTable>
            </>
          )}

          {type === 'business-tax' && (
            <>
              <label>درآمد سالانه (ریال)
                <FaNumberInput value={revenue} onChange={setRevenue} />
              </label>
              <label>هزینه‌های سالانه قابل‌قبول (ریال)
                <FaNumberInput value={expenses} onChange={setExpenses} />
              </label>
              <CalcTable>
                <TRow label="سود سالانه" value={formatRial(businessTaxResult.profit)} />
                <TRow label="معافیت سالانه مشاغل" value={formatRial(params.business_exempt)} minus />
                <TRow label="سود مشمول مالیات" value={formatRial(businessTaxResult.taxable)} />
                {businessTaxResult.rows.map((r) => (
                  <TRow key={r.label} label={r.label} value={formatRial(r.amount)} />
                ))}
                <TRow label="جمع مالیات سالانه" value={formatRial(businessTaxResult.total)} strong />
                <TRow label="نرخ مؤثر مالیات" value={`${formatFaNumber(businessTaxResult.effective)}٪`} />
              </CalcTable>
            </>
          )}

          {type === 'vat' && (
            <>
              <label>مبلغ (ریال)
                <FaNumberInput value={vatAmount} onChange={setVatAmount} />
              </label>
              <label className="terms-check">
                <input type="checkbox" checked={vatMode === 'inside'} onChange={(e) => setVatMode(e.target.checked ? 'inside' : 'add')} />
                <span>مبلغ واردشده شامل ارزش افزوده است (استخراج از داخل فاکتور)</span>
              </label>
              <CalcTable>
                <TRow label="مبلغ بدون ارزش افزوده" value={formatRial(vatResult.net)} />
                <TRow label={`ارزش افزوده (${params.vat_rate}٪)`} value={formatRial(vatResult.vat)} />
                <TRow label="مبلغ با ارزش افزوده" value={formatRial(vatResult.gross)} strong />
              </CalcTable>
            </>
          )}

          {type === 'salary-tax' && (
            <>
              <label>حقوق ماهانه مشمول (ریال)
                <FaNumberInput value={base} onChange={onBaseChange} />
              </label>
              <CalcTable>
                <TRow label="بیمه سهم کارگر (۷٪)" value={formatRial(salaryTaxResult.insurance)} minus />
                <TRow label="معافیت ماهانه مالیات" value={formatRial(salaryTaxResult.exemption)} minus />
                <TRow label="مازاد مشمول ماهانه" value={formatRial(salaryTaxResult.monthlyTaxable)} />
                {salaryTaxResult.rows.map((r, i) => (
                  <TRow key={`${r.from}-${r.to ?? 'inf'}`} label={`پله ${formatFaNumber(i + 1)} — ${formatFaNumber(Math.round(r.rate * 100))}٪`} value={formatRial(r.tax)} />
                ))}
                <TRow label="مالیات ماهانه حقوق" value={formatRial(salaryTaxResult.monthly)} strong />
                <TRow label="معادل سالانه (ماهانه × ۱۲)" value={formatRial(salaryTaxResult.annual)} />
              </CalcTable>
              <p className="muted-note">این ماشین‌حساب از همان موتور محاسبه ماشین‌حساب «حقوق و دستمزد» استفاده می‌کند؛ برای ورودی مشابه هر دو خروجی یکسانی می‌دهند.</p>
            </>
          )}

          {type === 'eydi' && (
            <>
              <label>حقوق پایه ماهانه (پایه سنوات — ریال)
                <FaNumberInput value={base} onChange={onBaseChange} />
              </label>
              <label>ماه‌های کارکرد در سال جاری (حداکثر ۱۲)
                <FaNumberInput value={eydiMonths} onChange={setEydiMonths} />
              </label>
              <CalcTable>
                <TRow label="عیدی سالانه تمام‌وقت (۲ × پایه سنوات)" value={formatRial(eydiResult.yearly)} />
                <TRow label={`عیدی به نسبت ${formatFaNumber(eydiResult.months)} ماه کارکرد`} value={formatRial(eydiResult.total)} strong />
                <TRow label="پس‌انداز ماهانه پیشنهادی (ذخیره عیدی)" value={formatRial(eydiResult.monthlySaving)} />
              </CalcTable>
              <p className="muted-note">مبنای قانونی عیدی، حقوق پایه (پایه سنوات) است؛ بن، مسکن و اضافه‌کاری در محاسبه دخالت ندارند.</p>
            </>
          )}

          {type === 'insurance' && (
            <>
              <label>حقوق و مزایای مشمول بیمه (ریال)
                <FaNumberInput value={insuredBase} onChange={setInsuredBase} />
              </label>
              <CalcTable>
                <TRow label="سهم کارگر (۷٪) — از حقوق کسر می‌شود" value={formatRial(insuranceResult.worker)} minus />
                <TRow label="بیمه سهم کارفرما (۲۰٪)" value={formatRial(insuranceResult.employer)} />
                <TRow label="بیمه بیکاری سهم کارفرما (۳٪)" value={formatRial(insuranceResult.unemployment)} />
                <TRow label="جمع سهم کارفرما (۲۳٪)" value={formatRial(insuranceResult.employerTotal)} />
                <TRow label="جمع پرداختی ماهانه به تأمین اجتماعی (۳۰٪)" value={formatRial(insuranceResult.grand)} strong />
                <TRow label="جمع سالانه (ماهانه × ۱۲)" value={formatRial(insuranceResult.grand * 12)} strong />
              </CalcTable>
              <p className="muted-note">خالص دریافتی کارگر پیش از مالیات = حقوق مشمول − سهم ۷ درصدی کارگر.</p>
            </>
          )}

          {type === 'leave' && (
            <>
              <label>حقوق ماهانه (ریال)
                <FaNumberInput value={base} onChange={onBaseChange} />
              </label>
              <label>روزهای مرخصی استحقاقی کسب‌شده
                <FaNumberInput value={earnedDays} onChange={setEarnedDays} />
              </label>
              <label>روزهای استفاده‌شده
                <FaNumberInput value={usedDays} onChange={setUsedDays} />
              </label>
              <CalcTable>
                <TRow label="ارزش هر روز مرخصی (حقوق ÷ ۳۰)" value={formatRial(leaveResult.perDay)} />
                <TRow label="مانده مرخصی" value={`${formatFaNumber(leaveResult.remaining)} روز`} ok={leaveResult.remaining > 0} no={leaveResult.remaining === 0} />
                <TRow label="ارزش ریالی مانده مرخصی" value={formatRial(leaveResult.value)} strong />
              </CalcTable>
              <p className="muted-note">طبق ماده ۶۶ قانون کار، مانده مرخصی در پایان قرارداد باید نقداً تسویه شود.</p>
            </>
          )}

          {type === 'termination' && (
            <>
              <label>آخرین حقوق ماهانه (ریال)
                <FaNumberInput value={base} onChange={onBaseChange} />
              </label>
              <label>سابقه کار (سال — اعشار مجاز، مثلاً ۳٫۵)
                <FaNumberInput value={years} onChange={setYears} decimal />
              </label>
              <label>ماه‌های کارکرد در سال جاری (برای عیدی)
                <FaNumberInput value={termMonths} onChange={setTermMonths} />
              </label>
              <label>مانده روزهای مرخصی
                <FaNumberInput value={remainingLeave} onChange={setRemainingLeave} />
              </label>
              <CalcTable>
                <TRow label={`سنوات (${formatFaNumber(years)} سال × حقوق آخر)`} value={formatRial(terminationResult.severance)} />
                <TRow label={`عیدی پرو‌راتا (${formatFaNumber(termMonths)} ماه)`} value={formatRial(terminationResult.eydi)} />
                <TRow label={`ارزش ${formatFaNumber(remainingLeave)} روز مرخصی`} value={formatRial(terminationResult.leaveValue)} />
                <TRow label="جمع مزایای پایان همکاری (خسارت اخراج)" value={formatRial(terminationResult.total)} strong />
              </CalcTable>
              <p className="muted-note">حقوق و مزایای معوق ماه جاری جداگانه به این جمع اضافه می‌شود (ماده ۲۷ قانون کار).</p>
            </>
          )}

          {type === 'company-reg' && (
            <>
              <label>نوع شخصیت حقوقی
                <select value={companyType} onChange={(e) => setCompanyType(e.target.value as 'private' | 'llp' | 'individual')}>
                  <option value="private">شرکت سهامی خاص</option>
                  <option value="llp">شرکت با مسئولیت محدود</option>
                  <option value="individual">کسب و کار فردی</option>
                </select>
              </label>
              {companyType !== 'individual' && (
                <label>تعداد سهامداران اضافه (بیش از ۲ نفر)
                  <FaNumberInput value={extraShares} onChange={setExtraShares} />
                </label>
              )}
              <label className="checkbox-row">
                <input
                  type="checkbox"
                  checked={hasBrand}
                  onChange={(e) => setHasBrand(e.target.checked)}
                />
                <span>ثبت برند (در اداره مالکیت معنوی — یک کلاس)</span>
              </label>
              <CalcTable>
                <TRow label={`تعرفه ثبت ${companyRegResult.companyLabel}`} value={formatRial(companyRegResult.regFee)} />
                {companyRegResult.notary > 0 && <TRow label="دستگاه ثبت اسناد و املاک (دفترخانه)" value={formatRial(companyRegResult.notary)} />}
                {companyRegResult.gazette > 0 && <TRow label="آگهی روزنامه رسمی" value={formatRial(companyRegResult.gazette)} />}
                <TRow label={companyType === 'individual' ? 'هزینه اتحادیه/صنف' : 'اتاق بازرگانی/صنعت'} value={formatRial(companyRegResult.unionFee)} />
                {companyRegResult.seal > 0 && <TRow label="لوح و مهر شرکت" value={formatRial(companyRegResult.seal)} />}
                {companyRegResult.statCard > 0 && <TRow label="کارت آمار شرکت‌ها" value={formatRial(companyRegResult.statCard)} />}
                {companyRegResult.extraShareFee > 0 && <TRow label={`سهامداران اضافه (${formatFaNumber(extraShares)} نفر)`} value={formatRial(companyRegResult.extraShareFee)} />}
                {companyRegResult.brandReg > 0 && <TRow label="حق ثبت برند (یک کلاس)" value={formatRial(companyRegResult.brandReg)} />}
                {companyRegResult.attorneyFee > 0 && <TRow label="حق‌الزحمه وکیل مالکیت صنعتی" value={formatRial(companyRegResult.attorneyFee)} />}
                <TRow label="هزینه کل ثبت شرکت و برند" value={formatRial(companyRegResult.total)} strong />
              </CalcTable>
              <p className="muted-note">
                هزینه‌های تقریبی بر اساس تعرفه‌های ۱۴۰۴–۱۴۰۵ هستند. هزینه‌های ثبت برند (۱۰ سال اعتبار) شامل حق‌الزحمه وکیل و کارشناسی می‌شود.
                برای ثبت قطعی، با کارشناس کاربان مشاوره کنید.
              </p>
            </>
          )}
        </div>

        <div className="legal-box">
          <h2><Scale size={18} /> مبنای قانونی</h2>
          <ul>
            {notes.map((n, i) => (
              <li key={i}>{n}</li>
            ))}
          </ul>
          <p className="muted-note"><ShieldCheck size={14} /> پارامترها مطابق مقررات ۱۴۰۵ است و از تب «تنظیمات» پنل ادمین قابل به‌روزرسانی است.</p>
        </div>

        {seo && (
          <div className="article-body calc-seo">
            <h2>راهنمای کامل {title}</h2>
            {seo.about.map((p, i) => (
              <p key={i}>{p}</p>
            ))}
            <h2>روش محاسبه</h2>
            <ul>
              {seo.how.map((s, i) => (
                <li key={i}>{s}</li>
              ))}
            </ul>
            <h2>مثال عملی</h2>
            {seo.example.map((p, i) => (
              <p key={i}>{p}</p>
            ))}
            <div className="faq-section">
              <h2>پرسش‌های پرتکرار</h2>
              {seo.faqs.map(([q, a]) => (
                <details key={q}>
                  <summary>{q}</summary>
                  <p>{a}</p>
                </details>
              ))}
            </div>
            {seo.links.length > 0 && (
              <div className="related-box">
                <div>
                  <strong>لینک‌های مرتبط</strong>
                  <div className="related-links">
                    {seo.links.map((l) => (
                      <a key={l.href} href={l.href}>
                        {l.label} <ArrowLeft size={14} />
                      </a>
                    ))}
                  </div>
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </section>
  );
}

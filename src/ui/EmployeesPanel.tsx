import { useEffect, useState } from 'react'
import {
  CASH_METHOD,
  SPAN_METHOD,
  checkCash,
  checkCashStage,
  checkDeposit,
  checkSpan,
  requestClosingCash,
  type CashCheck,
  type ClosingCash,
} from '../core/closingCash'
import type { EmployeeSummary } from '../core/model'
import { DayDetails } from './DayDetails'
import { formatCount, formatMoney } from './format'
import { Icon } from './Icon'

interface Props {
  employees: readonly EmployeeSummary[]
  reportDate: string
  /** A saved report shown below the day's own has a panel of its own. */
  id?: string
  /**
   * The day's mada reconciliation (mada + Visa + MasterCard), to prove the
   * closings' SPAN against; `null` when no receipt was read.
   */
  reconciliation?: number | null
  /**
   * The cash deposit the day's figures work out (sales less cards), to prove
   * the closings' cash against; `null` when the figures are not ready.
   */
  cashDeposit?: number | null
}

/**
 * Prints the employee table alone, on one page. The page is otherwise printed
 * whole — summary, systems and saved reports — so the mode is set on the root
 * for the print and cleared once the dialog closes.
 */
function printEmployees(panel: HTMLElement | null) {
  const root = document.documentElement
  root.dataset.print = 'employees'
  // A saved report can be open beside the day's: only the one pressed is printed.
  panel?.setAttribute('data-print-target', '')
  window.addEventListener(
    'afterprint',
    () => {
      delete root.dataset.print
      panel?.removeAttribute('data-print-target')
    },
    { once: true },
  )
  window.print()
}

/** Shortage red, surplus green, a match green — the same reading as the shift closing. */
function differenceTone(difference: number): string {
  if (Math.abs(difference) < 0.005) return 'cash-ok'
  return difference < 0 ? 'cash-short' : 'cash-over'
}

/** CACO's own columns lead with the two the shift closing is checked against, named as such. */
const METHOD_LABELS: Record<string, string> = {
  [CASH_METHOD]: 'كاش الكاكو',
  [SPAN_METHOD]: 'اسبان الكاكو',
}

function ClosingHeads() {
  return (
    <>
      <th className="closing-col">كاش الإغلاق</th>
      <th className="closing-col">اسبان الإغلاق</th>
      <th>الفرق</th>
    </>
  )
}

function ClosingCells({ userId, check }: { userId: string; check: CashCheck }) {

  return (
    <>
      <td className="num closing-col closing-cash" data-closing-cash={userId} data-label="كاش الإغلاق">
        {check.cash === null ? 'لا إغلاق' : formatMoney(check.cash)}
      </td>
      <td className="num closing-col closing-span" data-closing-span={userId} data-label="اسبان الإغلاق">
        {check.cash === null ? '—' : check.span === null ? '—' : formatMoney(check.span)}
      </td>
      <td className={`num employee-diff ${check.difference === null ? '' : differenceTone(check.difference)}`} data-cash-diff={userId} data-label="الفرق">
        {check.difference === null ? '—' : formatMoney(check.difference)}
      </td>
    </>
  )
}

function ClosingTotals({ checks }: { checks: readonly CashCheck[] }) {
  const sum = (pick: (check: CashCheck) => number | null) =>
    checks.reduce((total, check) => total + (pick(check) ?? 0), 0)
  const difference = Math.round(sum((check) => check.difference) * 100) / 100
  return (
    <>
      <th className="num closing-col closing-cash" data-label="كاش الإغلاق">{formatMoney(sum((check) => check.cash))}</th>
      <th className="num closing-col closing-span" data-label="اسبان الإغلاق">{formatMoney(sum((check) => check.span))}</th>
      <th className={`num employee-diff ${differenceTone(difference)}`} data-label="الفرق">{formatMoney(difference)}</th>
    </>
  )
}

export function EmployeesPanel({
  employees,
  reportDate,
  id = 'employee-report',
  reconciliation = null,
  cashDeposit = null,
}: Props) {
  const [open, setOpen] = useState<string | null>(null)
  const shopId = employees.find((employee) => employee.shopId)?.shopId ?? null
  const dates = employees.flatMap((employee) => employee.days.map((day) => day.date)).sort()
  const from = dates[0] ?? reportDate
  const to = dates[dates.length - 1] ?? reportDate
  const [closing, setClosing] = useState<{ key: string; cash: ClosingCash | null } | null>(null)
  const key = `${shopId}|${from}|${to}`

  // The cash recorded at shift closing, from the control center (null standalone).
  useEffect(() => {
    let live = true
    requestClosingCash({ shopId, from, to }).then((cash) => {
      if (live) setClosing({ key, cash })
    })
    return () => {
      live = false
    }
  }, [shopId, from, to, key])

  if (employees.length === 0) {
    return (
      <section className="panel">
        <h2>
          <Icon name="users" />
          تقرير الموظفين
        </h2>
        <p className="muted">
          يحتاج تقرير الموظفين إلى ملف CACO المفصّل؛ لم يُرفع في هذه الدفعة.
        </p>
      </section>
    )
  }

  const total = employees.reduce((sum, employee) => sum + employee.total, 0)
  const transactions = employees.reduce((sum, employee) => sum + employee.transactions, 0)
  // Reports saved before activations were counted carry none: show a dash, not a zero.
  const counted = employees.every((employee) => employee.activations !== undefined)
  const activations = employees.reduce((sum, employee) => sum + (employee.activations ?? 0), 0)
  const cash = closing && closing.key === key ? closing.cash : null
  // Cash first, for the branch. A match settles everything: no differences, and no SPAN check either.
  const stage = cash ? checkCashStage(cash, employees, cashDeposit) : null
  const settled = Boolean(stage && stage.ok && cash && cash.unmatched.length === 0)
  const checks = cash ? employees.map((employee) => checkCash(employee, cash, settled)) : null
  const differenceTotal = checks ? checks.reduce((sum, check) => sum + (check.difference ?? 0), 0) : 0
  const shortages = checks
    ? checks.filter((check) => check.difference !== null && check.difference <= -0.005).length
    : 0
  const span = checks && !settled && reconciliation !== null ? checkSpan(checks, reconciliation) : null
  // The deposit line only when the deposit is known; a closing that could not be tied to a login has cash this sum
  // would miss, so no verdict is given until it is: a false shortage is worse than none.
  const deposit =
    cash && cashDeposit !== null && cash.unmatched.length === 0 ? checkDeposit(cash, cashDeposit) : null
  const depositShort = deposit !== null && deposit.difference <= -0.005
  // CACO's cash and SPAN first, then any other method; the closing's own columns come after them all.
  const found = [...new Set(employees.flatMap((employee) => Object.keys(employee.byPaymentMethod)))]
  const lead = [CASH_METHOD, SPAN_METHOD].filter((method) => found.includes(method))
  const methods = [...lead, ...found.filter((method) => !lead.includes(method)).sort()]

  return (
    <section className="panel employee-report" id={id}>
      <div className="panel-head">
        <h2>
          <Icon name="users" />
          تقرير الموظفين — {reportDate}
          {shopId && <span className="print-only"> · {shopId}</span>}
        </h2>
        <button
          type="button"
          className="no-print"
          onClick={(event) => printEmployees(event.currentTarget.closest('section'))}
        >
          تنزيل PDF
        </button>
      </div>
      <p className="muted no-print">
        يفتح نافذة الطباعة؛ اختر «حفظ بصيغة PDF». تُستخدم طباعة المتصفح لأنها الطريقة الوحيدة
        التي تُخرج النص العربي موصولًا وقابلًا للبحث داخل الملف. يُطبع جدول الموظفين وحده في
        صفحة واحدة.
      </p>
      <p className="employee-brief">
        {formatCount(employees.length)} موظفين · {formatCount(transactions)} عملية
        {counted && <>، منها {formatCount(activations)} تفعيل جديد</>} · الإجمالي{' '}
        {formatMoney(total)} ريال
        {checks && (
          <>
            {' · '}
            <span className={differenceTone(differenceTotal)} data-cash-brief>
              {shortages > 0
                ? `عجز عند ${formatCount(shortages)} · الفرق ${formatMoney(differenceTotal)} ريال`
                : depositShort
                  ? `عجز في الإيداع ${formatMoney(deposit.difference)} ريال`
                  : 'الكاش مطابق لإغلاق الشفت'}
            </span>
          </>
        )}
      </p>
      {cash && cash.unmatched.length > 0 && (
        <p className="muted closing-cash-note">إغلاقات لم تُطابَق بيوزر: {cash.unmatched.join('، ')}.</p>
      )}
      {deposit && (
        <p className={`span-check ${differenceTone(deposit.difference)}`} data-deposit-check>
          الكاش: التقفيلات {formatMoney(deposit.closingCash)} · الإيداع {formatMoney(deposit.deposit)} ·{' '}
          {Math.abs(deposit.difference) < 0.005 ? 'مطابق' : `الفرق ${formatMoney(deposit.difference)}`}
        </p>
      )}
      {span && (
        <p className={`span-check ${differenceTone(span.difference)}`} data-span-check>
          الإسبان: التقفيلات {formatMoney(span.closingSpan)} · موازنة مدى {formatMoney(span.reconciliation)} ·{' '}
          {Math.abs(span.difference) < 0.005 ? 'مطابق' : `الفرق ${formatMoney(span.difference)}`}
        </p>
      )}

      <div className="table-scroll">
        {/* On a phone each row folds into a card (CSS, screen only): the table itself stays for print. */}
        <table className="data-table employee-table">
          <thead>
            <tr>
              <th>الموظف</th>
              <th>الإجمالي</th>
              <th>عدد العمليات</th>
              <th>منها تفعيل جديد</th>
              {methods.map((method) => (
                <th key={method}>{METHOD_LABELS[method] ?? method}</th>
              ))}
              {/* TABS beside CACO's columns, not among the closing's own (the owner's layout). */}
              {checks && <th>التابز</th>}
              {checks && <th>MSAP</th>}
              {checks && <ClosingHeads />}
              <th className="no-print"></th>
            </tr>
          </thead>
          <tbody>
            {employees.map((employee, index) => (
              <tr key={employee.userId}>
                <td className="employee-name">{employee.userId}</td>
                <td className="num employee-total" data-label="الإجمالي">{formatMoney(employee.total)}</td>
                <td className="num" data-label="عدد العمليات">{formatCount(employee.transactions)}</td>
                <td className="num" data-label="تفعيل جديد">
                  {employee.activations === undefined ? '—' : formatCount(employee.activations)}
                </td>
                {methods.map((method) => (
                  <td key={method} className="num" data-label={METHOD_LABELS[method] ?? method}>
                    {formatMoney(employee.byPaymentMethod[method] ?? 0)}
                  </td>
                ))}
                {checks && (
                  <td className="num" data-closing-tabs={employee.userId} data-label="التابز">
                    {checks[index].cash === null || checks[index].tabs === null
                      ? '—'
                      : formatMoney(checks[index].tabs ?? 0)}
                  </td>
                )}
                {checks && (
                  <td className="num" data-closing-msap={employee.userId} data-label="MSAP">
                    {checks[index].cash === null || checks[index].msap === null
                      ? '—'
                      : formatMoney(checks[index].msap ?? 0)}
                  </td>
                )}
                {checks && (
                  <ClosingCells userId={employee.userId} check={checks[index]} />
                )}
                <td className="no-print employee-more">
                  <button
                    type="button"
                    className="link"
                    onClick={() => setOpen(open === employee.userId ? null : employee.userId)}
                    aria-expanded={open === employee.userId}
                  >
                    {open === employee.userId ? 'إخفاء التفاصيل' : 'تفاصيل يوم بيوم'}
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
          <tfoot>
            <tr>
              <th className="employee-name">الإجمالي</th>
              <th className="num employee-total" data-label="الإجمالي">{formatMoney(total)}</th>
              <th className="num" data-label="عدد العمليات">{formatCount(transactions)}</th>
              <th className="num" data-label="تفعيل جديد">{counted ? formatCount(activations) : '—'}</th>
              {methods.map((method) => (
                <th key={method} className="num" data-label={METHOD_LABELS[method] ?? method}>
                  {formatMoney(
                    employees.reduce((sum, employee) => sum + (employee.byPaymentMethod[method] ?? 0), 0),
                  )}
                </th>
              ))}
              {checks && (
                <th className="num" data-label="التابز">
                  {formatMoney(checks.reduce((sum, check) => sum + (check.tabs ?? 0), 0))}
                </th>
              )}
              {checks && (
                <th className="num" data-label="MSAP">
                  {formatMoney(checks.reduce((sum, check) => sum + (check.msap ?? 0), 0))}
                </th>
              )}
              {checks && <ClosingTotals checks={checks} />}
              <th className="no-print employee-more"></th>
            </tr>
          </tfoot>
        </table>
      </div>

      {employees
        .filter((employee) => employee.userId === open)
        .map((employee) => (
          <div key={employee.userId} className="details">
            <h3>تفاصيل {employee.userId}</h3>
            <DayDetails days={employee.days} />
          </div>
        ))}
    </section>
  )
}

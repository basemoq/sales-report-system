import { useId, useRef, useState, type FormEvent, type ReactNode } from 'react'
import type { AuthDelegate } from './authDelegate'
import { unconnectedAuth } from './authDelegate'
import './login.css'

type Mode = 'logIn' | 'signUp' | 'reset'

const TITLES: Record<Mode, { head: string; sub: string; action: string }> = {
  logIn: { head: 'أهلاً بعودتك', sub: 'أكمل من حيث توقّفت.', action: 'تسجيل الدخول' },
  signUp: { head: 'ابدأ حساباً جديداً', sub: 'دقيقة واحدة وتكون جاهزاً.', action: 'إنشاء الحساب' },
  reset: { head: 'استعادة الدخول', sub: 'نرسل لك رمزاً على بريدك.', action: 'إرسال الرمز' },
}

export function LoginScreen({
  auth = unconnectedAuth,
  onSignedIn,
  brand = 'نظام تقارير المبيعات',
}: {
  /** Who answers. Swap this for a real backend; the screen does not change. */
  auth?: AuthDelegate
  onSignedIn?: (email: string) => void
  brand?: ReactNode
}) {
  const [mode, setMode] = useState<Mode>('logIn')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [sent, setSent] = useState(false)
  const firstField = useRef<HTMLInputElement>(null)

  function go(next: Mode) {
    setMode(next)
    setError(null)
    setSent(false)
    // The heading changes, so say where we are rather than leaving the
    // keyboard where it was on a field that no longer means the same thing.
    requestAnimationFrame(() => firstField.current?.focus())
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (busy) return

    const data = new FormData(event.currentTarget)
    const email = String(data.get('email') ?? '')
    setBusy(true)
    setError(null)

    try {
      const failure =
        mode === 'logIn'
          ? await auth.logIn({ email, password: String(data.get('password') ?? '') })
          : mode === 'signUp'
            ? await auth.signUp({
                name: String(data.get('name') ?? ''),
                email,
                password: String(data.get('password') ?? ''),
              })
            : await auth.sendResetCode({ email })

      if (failure !== null) {
        setError(failure)
        return
      }
      if (mode === 'reset') setSent(true)
      else onSignedIn?.(email)
    } catch {
      setError('تعذّر الوصول إلى الخادم. تحقّق من اتصالك وأعد المحاولة.')
    } finally {
      setBusy(false)
    }
  }

  const { head, sub, action } = TITLES[mode]

  return (
    <div className="auth">
      <Aurora />

      <main className="auth-card">
        <p className="auth-brand">{brand}</p>

        {/*
          * The heading is the only thing that announces the change of mode, so
          * it is the live region rather than the form around it.
          */}
        <h1 className="auth-head" aria-live="polite">
          {head}
        </h1>
        <p className="auth-sub">{sub}</p>

        <form className="auth-form" onSubmit={submit} noValidate>
          {/*
            * Each row is laid out as a grid whose first track collapses to 0fr
            * when the field is not in this mode. Only that track is animated,
            * so a row opens and closes without the fields below it jumping.
            */}
          <Row open={mode === 'signUp'}>
            <Field
              name="name"
              label="الاسم"
              type="text"
              autoComplete="name"
              inputRef={mode === 'signUp' ? firstField : undefined}
              disabled={mode !== 'signUp'}
            />
          </Row>

          <Field
            name="email"
            label="البريد الإلكتروني"
            type="email"
            autoComplete="email"
            inputMode="email"
            inputRef={mode === 'signUp' ? undefined : firstField}
          />

          <Row open={mode !== 'reset'}>
            <Field
              name="password"
              label="كلمة المرور"
              type="password"
              autoComplete={mode === 'signUp' ? 'new-password' : 'current-password'}
              disabled={mode === 'reset'}
              reveal
            />
          </Row>

          {mode === 'logIn' && (
            <button type="button" className="auth-link auth-forgot" onClick={() => go('reset')}>
              نسيت كلمة المرور؟
            </button>
          )}

          {error !== null && (
            <p className="auth-error" role="alert">
              <Mark kind="error" />
              {error}
            </p>
          )}

          {sent && (
            <p className="auth-ok" role="status">
              <Mark kind="ok" />
              أرسلنا الرمز. افحص بريدك.
            </p>
          )}

          <button type="submit" className="auth-submit" disabled={busy}>
            <span>{busy ? 'لحظة…' : action}</span>
            {busy && <Spinner />}
          </button>
        </form>

        <p className="auth-switch">
          {mode === 'logIn' ? (
            <>
              ليس لديك حساب؟{' '}
              <button type="button" className="auth-link" onClick={() => go('signUp')}>
                أنشئ حساباً
              </button>
            </>
          ) : (
            <>
              لديك حساب؟{' '}
              <button type="button" className="auth-link" onClick={() => go('logIn')}>
                سجّل الدخول
              </button>
            </>
          )}
        </p>
      </main>
    </div>
  )
}

/** A field that is present in some modes and not others. */
function Row({ open, children }: { open: boolean; children: ReactNode }) {
  return (
    <div className={open ? 'auth-row is-open' : 'auth-row'} aria-hidden={!open}>
      <div className="auth-row-inner">{children}</div>
    </div>
  )
}

function Field({
  name,
  label,
  type,
  autoComplete,
  inputMode,
  disabled,
  reveal,
  inputRef,
}: {
  name: string
  label: string
  type: 'text' | 'email' | 'password'
  autoComplete: string
  inputMode?: 'email'
  disabled?: boolean
  reveal?: boolean
  inputRef?: React.RefObject<HTMLInputElement | null>
}) {
  const id = useId()
  const [shown, setShown] = useState(false)

  return (
    <div className="auth-field">
      <input
        id={id}
        ref={inputRef}
        name={name}
        type={reveal && shown ? 'text' : type}
        autoComplete={autoComplete}
        inputMode={inputMode}
        disabled={disabled}
        placeholder=" "
        className="auth-input"
      />
      {/*
        * A real label, not a placeholder standing in for one: it rests over the
        * empty field and rises out of the way once there is something to read,
        * so the name of the field is still there while it is being filled.
        */}
      <label htmlFor={id} className="auth-label">
        {label}
      </label>

      {reveal && (
        <button
          type="button"
          className="auth-reveal"
          onClick={() => setShown((on) => !on)}
          aria-pressed={shown}
          aria-label={shown ? 'إخفاء كلمة المرور' : 'إظهار كلمة المرور'}
          tabIndex={disabled ? -1 : undefined}
        >
          <Eye open={shown} />
        </button>
      )}
    </div>
  )
}

/**
 * The moving ground behind the card.
 *
 * Three soft washes of the brand's own colours, each drifting on its own
 * cycle; where they overlap they mix, which is what gives the slow change of
 * hue. Only `transform` is animated, so none of it costs a layout, and the
 * whole thing stands still under `prefers-reduced-motion` — the colours stay,
 * the drift stops.
 */
function Aurora() {
  return (
    <div className="aurora" aria-hidden="true">
      <span className="aurora-wash a" />
      <span className="aurora-wash b" />
      <span className="aurora-wash c" />
      <span className="aurora-grain" />
    </div>
  )
}

function Spinner() {
  return (
    <svg className="auth-spinner" viewBox="0 0 24 24" aria-hidden="true">
      <circle cx="12" cy="12" r="9" fill="none" stroke="currentColor" strokeWidth="2.5" opacity="0.25" />
      <path d="M21 12a9 9 0 0 0-9-9" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" />
    </svg>
  )
}

function Eye({ open }: { open: boolean }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" aria-hidden="true">
      <path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7-10-7-10-7Z" />
      <circle cx="12" cy="12" r="3" />
      {!open && <path d="M4 20 20 4" />}
    </svg>
  )
}

function Mark({ kind }: { kind: 'error' | 'ok' }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <circle cx="12" cy="12" r="9" />
      {kind === 'error' ? <path d="M12 8v5m0 3h.01" /> : <path d="M8.5 12.5l2.5 2.5 4.5-5" />}
    </svg>
  )
}

/**
 * The screen knows how to ask; it does not know who answers.
 *
 * Every call resolves to `null` when it worked, or to a sentence to show the
 * person when it did not. That one convention is the whole contract, and it is
 * what keeps the sign-in screen free of any particular backend: swap the
 * delegate for one that talks to Supabase, Firebase, a Worker or your own API
 * and nothing in the screen changes.
 *
 * Errors come back as text rather than as thrown exceptions because every one
 * of them is a thing to say to a person, not a fault to debug. Anything that is
 * genuinely exceptional — the network is gone, the server returned nonsense —
 * should still throw, and the screen reports it as an unexpected failure.
 */
export interface AuthDelegate {
  logIn(credentials: { email: string; password: string }): Promise<string | null>
  signUp(details: { name: string; email: string; password: string }): Promise<string | null>
  sendResetCode(details: { email: string }): Promise<string | null>
}

/**
 * A delegate that refuses everything, for a screen with nothing behind it yet.
 *
 * It is deliberately not a delegate that accepts everything. A demo that says
 * "welcome" to any password teaches the screen to look finished, and that look
 * is exactly what makes an unprotected app feel protected. This one takes the
 * same time a real request would, then says plainly that it is not connected.
 */
export const unconnectedAuth: AuthDelegate = {
  async logIn() {
    await pause()
    return 'تسجيل الدخول غير موصول بخادم بعد.'
  },
  async signUp() {
    await pause()
    return 'إنشاء الحسابات غير موصول بخادم بعد.'
  },
  async sendResetCode() {
    await pause()
    return 'إعادة تعيين كلمة المرور غير موصولة بخادم بعد.'
  },
}

const pause = (ms = 600) => new Promise<void>((resolve) => setTimeout(resolve, ms))

# شاشة الدخول — a sign-in screen

A self-contained sign-in / sign-up / reset screen. React and plain CSS, no
dependency beyond React itself, right-to-left Arabic, light and dark, and it
honours `prefers-reduced-motion`.

It is not wired into this app. It lives here so it can be copied into any
project: take the four files, nothing else comes with them.

## Drop it in

```tsx
import { LoginScreen } from './login/LoginScreen'

<LoginScreen brand="اسم مشروعك" onSignedIn={(email) => …} />
```

## Connect it to something

The screen knows how to ask; it does not know who answers. Implement
`AuthDelegate` and hand it over — nothing in the screen changes.

```ts
import type { AuthDelegate } from './login/authDelegate'

const supabaseAuth: AuthDelegate = {
  async logIn({ email, password }) {
    const { error } = await supabase.auth.signInWithPassword({ email, password })
    return error?.message ?? null          // null means it worked
  },
  …
}

<LoginScreen auth={supabaseAuth} />
```

Every method resolves to `null` on success or to a sentence to show the person.
Errors are text because each one is something to say, not a fault to debug;
anything genuinely exceptional should still throw, and the screen reports it as
a failure to reach the server.

**The default delegate refuses everything.** `unconnectedAuth` waits the way a
real request would and then says it is not connected. That is deliberate: a
demo that accepts any password teaches the screen to look finished, and an app
that looks protected while it is not is worse than one that admits it.

## Take its colours from your project

Every value is a custom property on `.auth`. Point them at the host app's
tokens and the screen takes that app's identity:

```css
.auth {
  --auth-brand: var(--brand);
  --auth-surface: var(--surface);
  --auth-focus: var(--focus);
  /* …and the rest */
}
```

`--auth-brand`, `--auth-brand-2` and `--auth-brand-3` are the three washes that
drift behind the card. Keep them in one family or the background turns muddy.

## What is deliberate

- **Real labels, not placeholders.** The label rests over the empty field and
  rises once there is something to read, so the name of the field is still
  there while it is being filled. A placeholder alone disappears exactly when
  it is needed.
- **No social buttons.** Google, Apple and the rest need a backend. Drawing
  buttons that cannot work is the oldest tell there is.
- **`--auth-focus` is measured.** 10.2:1 against the card in light, 11.1:1 in
  dark, so the keyboard ring clears the 3:1 a focus indicator must meet.
- **One layout animation, on purpose.** The row that opens for the name field
  animates `grid-template-rows`, which lays out the page again for 420 ms, once,
  on a deliberate switch between modes. The marker in `login.css` records that
  as an accepted trade rather than an oversight.
- **Reduced motion keeps the colours and stops the drift.** The aurora is the
  look; the movement is decoration.

## Look at it

```bash
npx esbuild components/login/demo.tsx --bundle --format=iife --jsx=automatic \
  --outfile=/tmp/login/out.js --define:process.env.NODE_ENV='"production"'
```

Then serve `/tmp/login` with an HTML file that loads `out.js` and `out.css`.

## Credit

The idea — a soft moving ground behind a quiet card, and an auth screen kept
separate from the thing that authenticates — is from a Flutter demo by
[@dailyflutterui](https://www.tiktok.com/@dailyflutterui). None of its code is
here; the colours, the copy, the layout and the markup are this project's.

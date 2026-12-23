/**
 * A page that mounts the screen on its own, for looking at it.
 *
 * The delegate here is the unconnected one, so pressing the button does what
 * the screen would really do with nothing behind it: wait, then say so.
 */
import { createRoot } from 'react-dom/client'
import { LoginScreen } from './LoginScreen'

createRoot(document.getElementById('root')!).render(
  <LoginScreen onSignedIn={(email) => console.log('signed in:', email)} />,
)

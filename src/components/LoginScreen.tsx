import { useState } from 'react'

export type SessionUser = { name: string; wins: number; losses: number; guest: boolean }

export function LoginScreen({ onAuth }: { onAuth: (token: string, user: SessionUser, layout?: unknown) => void }) {
  const [name, setName] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [mode, setMode] = useState<'login' | 'register'>('login')

  async function submit() {
    setError('')
    const response = await fetch(mode === 'login' ? '/api/login' : '/api/register', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username: name, password }),
    })
    const body = (await response.json()) as { error?: string; token?: string; user?: SessionUser; layout?: unknown }
    if (!response.ok || !body.token || !body.user) {
      setError(body.error ?? 'Could not sign in')
      return
    }
    onAuth(body.token, body.user, body.layout)
  }

  async function guest() {
    setError('')
    const response = await fetch('/api/guest', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: name || 'Guest' }),
    })
    const body = (await response.json()) as { error?: string; token?: string; user?: SessionUser }
    if (!response.ok || !body.token || !body.user) {
      setError(body.error ?? 'Could not continue')
      return
    }
    onAuth(body.token, body.user)
  }

  return (
    <div className="title-screen" data-testid="login-screen">
      <div className="plate title-plate">
        <p className="eyebrow">Cipherforge</p>
        <h1>Sign in</h1>
        <p className="lede">Make an account, or jump in as a guest. Your squad layouts stay with your login.</p>
        <form
          className="login-form"
          onSubmit={(event) => {
            event.preventDefault()
            void submit()
          }}
        >
          <input data-testid="login-name" placeholder="Username" value={name} onChange={(event) => setName(event.target.value)} />
          <input data-testid="login-password" placeholder="Password" type="password" value={password} onChange={(event) => setPassword(event.target.value)} />
          {error && <p className="note warn">{error}</p>}
          <div className="title-actions">
            <button type="submit" className="primary" data-testid="login-submit">
              {mode === 'login' ? 'Sign In' : 'Register'}
            </button>
            <button type="button" data-testid="login-toggle" onClick={() => setMode(mode === 'login' ? 'register' : 'login')}>
              {mode === 'login' ? 'Need an account?' : 'I already have one'}
            </button>
            <button type="button" data-testid="play-guest" onClick={() => void guest()}>Play as Guest</button>
          </div>
        </form>
      </div>
    </div>
  )
}

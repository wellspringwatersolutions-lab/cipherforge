import { execSync } from 'node:child_process'
import { rmSync } from 'node:fs'

rmSync('dist-web', { recursive: true, force: true })
rmSync('cipherforge-web.zip', { force: true })
execSync('npx vite build --base ./ --outDir dist-web', {
  stdio: 'inherit',
  env: { ...process.env, VITE_OFFLINE: '1' },
})
execSync('cd dist-web && zip -r ../cipherforge-web.zip .', { stdio: 'inherit' })
console.log('Wrote dist-web/ and cipherforge-web.zip')

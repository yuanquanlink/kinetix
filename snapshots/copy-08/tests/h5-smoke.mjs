import { chromium } from 'file:///C:/Users/The%20One/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright/index.mjs'
import { mkdir } from 'node:fs/promises'
import { resolve } from 'node:path'

const output = resolve('artifacts')
await mkdir(output, { recursive: true })
const browser = await chromium.launch({ headless: true, executablePath: 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe' })
const page = await browser.newPage({ viewport: { width: 390, height: 844 } })
const errors = []
page.on('console', (message) => { if (message.type() === 'error') errors.push(`console:${message.text()}`) })
page.on('pageerror', (error) => errors.push(`page:${error.message}`))

await page.goto('http://127.0.0.1:4173/', { waitUntil: 'networkidle' })
await page.getByText('不是给身材打分。', { exact: true }).waitFor()
await page.waitForTimeout(1300)
await page.getByText('先看懂动作，', { exact: false }).waitFor()
await page.screenshot({ path: resolve(output, '01-home-mobile.png'), fullPage: true })

for (const [route, heading] of [
  ['assess', '先把照片拍对。'],
  ['plan', '把重点排进时间里。'],
  ['checkin', '练完，留下一次反馈。'],
  ['profile', '登录后保存到账号。'],
]) {
  await page.goto(`http://127.0.0.1:4173/#/pages/${route}/index`, { waitUntil: 'networkidle' })
  await page.getByText(heading, { exact: true }).waitFor()
}

await page.getByText('登录 / 注册', { exact: true }).click()
await page.getByText('回到你的训练空间。', { exact: true }).waitFor()
await page.evaluate(() => localStorage.setItem('kinetix_mp_session_v2', JSON.stringify({ data: {
  id:'h5-smoke-user', username:'demo_user', displayName:'体验用户', role:'user',
  signedInAt:new Date().toISOString(), accessToken:'smoke-token', expiresAt:new Date(Date.now()+3600000).toISOString(),
} })))
await page.goto('http://127.0.0.1:4173/#/pages/profile/index', { waitUntil: 'networkidle' })
await page.getByText('体验用户，你好。', { exact: true }).waitFor()
await page.waitForTimeout(1800)
await page.screenshot({ path: resolve(output, '02-profile-mobile.png'), fullPage: true })

const compact = await browser.newPage({ viewport: { width: 375, height: 812 }, reducedMotion: 'reduce' })
compact.on('console', (message) => { if (message.type() === 'error') errors.push(`compact-console:${message.text()}`) })
compact.on('pageerror', (error) => errors.push(`compact-page:${error.message}`))
await compact.goto('http://127.0.0.1:4173/', { waitUntil: 'networkidle' })
await compact.waitForTimeout(1300)
await compact.getByText('先看懂动作，', { exact: false }).waitFor()
await compact.screenshot({ path: resolve(output, '03-home-375-reduced-motion.png'), fullPage: true })

const landscape = await browser.newPage({ viewport: { width: 844, height: 390 } })
landscape.on('console', (message) => { if (message.type() === 'error') errors.push(`landscape-console:${message.text()}`) })
landscape.on('pageerror', (error) => errors.push(`landscape-page:${error.message}`))
await landscape.goto('http://127.0.0.1:4173/#/pages/plan/index', { waitUntil: 'networkidle' })
await landscape.getByText('把重点排进时间里。', { exact: true }).waitFor()
await landscape.screenshot({ path: resolve(output, '04-plan-landscape.png'), fullPage: true })

await browser.close()

if (errors.length) throw new Error(`Browser errors: ${errors.join(' | ')}`)
console.log('H5_SMOKE_PASS: 390 portrait + 375 reduced-motion + landscape + 4 tabs + local user login')

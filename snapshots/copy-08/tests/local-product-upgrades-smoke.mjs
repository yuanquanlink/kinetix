import { chromium } from 'file:///C:/Users/The%20One/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright/index.mjs'
import { mkdir } from 'node:fs/promises'
import { resolve } from 'node:path'

const now = new Date().toISOString()
const report = {
  id: 'upgrade-smoke', created_at: now, model_version: 'smoke', body_type: '均衡型', body_type_code: 'balanced', confidence: 88,
  capture_quality: 'green', quality_notice: '拍摄质量良好。', ratios: [], strengths: ['腿长指数位于参考带'], priorities: ['优先改善高低肩'],
  summary: '用于验证报告联动。', avatar: { preset:'balanced', shoulder_scale:1.1, waist_scale:1, hip_scale:1.05, leg_scale:1, torso_scale:1 }, views: [],
  posture: [{ key:'shoulder_level', label:'高低肩', severity:'moderate', value:7, unit:'°', evidence:'正面肩线角度', confidence:89, suggestion:'先建立肩胛稳定与左右负荷控制。' }],
  disclaimer: '仅供训练参考。',
}
const surveys = [
  { id:'s1', createdAt:now, answers:{purpose:'找训练重点',frequency:'3 次',capture:'拍照',clarity:'很清楚',next:'实时纠正'}, comment:'希望报告更直观' },
  { id:'s2', createdAt:now, answers:{purpose:'找训练重点',frequency:'1–2 次',capture:'视频',clarity:'基本清楚',next:'更多动作'}, comment:'' },
  { id:'s3', createdAt:now, answers:{purpose:'制定计划',frequency:'3 次',capture:'拍照',clarity:'很清楚',next:'实时纠正'}, comment:'希望增加历史对比' },
]

const output = resolve('artifacts')
await mkdir(output, { recursive: true })
const browser = await chromium.launch({ headless: true, executablePath: 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe' })
const page = await browser.newPage({ viewport: { width: 390, height: 844 } })
page.setDefaultTimeout(15000)
const errors = []
page.on('console', (message) => { if (message.type() === 'error') errors.push(`console:${message.text()}`) })
page.on('pageerror', (error) => errors.push(`page:${error.message}`))
await page.route('**/api/v1/admin/dashboard', route => route.fulfill({
  status: 200,
  contentType: 'application/json',
  body: JSON.stringify({ users_total:3, users_new_7d:2, checkins_total:8, assessments_total:4, feedback_pending:1, sessions_active:2, database:'cloudbase-postgresql', questionnaire_cloud:'deferred' }),
}))
await page.route('**/api/v1/admin/users', route => route.fulfill({ status:200, contentType:'application/json', body:JSON.stringify([]) }))
await page.route('**/api/v1/admin/feedback', route => route.fulfill({ status:200, contentType:'application/json', body:JSON.stringify([]) }))
await page.goto('http://127.0.0.1:4173/', { waitUntil: 'domcontentloaded' })
await page.evaluate(({ report, surveys, now }) => {
  const put = (key, data) => localStorage.setItem(key, JSON.stringify({ data }))
  put('kinetix_mp_session_v2', { id:'admin-smoke', username:'demo_admin', displayName:'演示管理员', role:'admin', signedInAt:now, accessToken:'smoke-token', expiresAt:new Date(Date.now()+3600000).toISOString() })
  put('kinetix_mp_surveys_v2', surveys)
  put('kinetix_body_report_v1', report)
  put('kinetix_body_report_history_v1', [report])
}, { report, surveys, now })

await page.goto('http://127.0.0.1:4173/#/pages/profile/index', { waitUntil: 'domcontentloaded' })
await page.getByText('最近体型报告', { exact: true }).waitFor()
await page.getByText('均衡型结构倾向', { exact: true }).waitFor()
await page.getByText('进入管理员端', { exact: true }).click()
await page.waitForURL(/pages\/admin\/index/)
await page.getByText('真实数据，一处查看。', { exact: true }).waitFor()
await page.getByText('问卷云统计：按要求暂缓', { exact: true }).waitFor()
await page.getByText('3', { exact: true }).first().waitFor()
await page.screenshot({ path: resolve(output, '06-admin-dashboard.png'), fullPage: true })

await page.goto('http://127.0.0.1:4173/#/pages/plan/index', { waitUntil: 'domcontentloaded' })
await page.getByText('已按最新身材报告重新排序', { exact: true }).waitFor()
await page.getByText('高低肩', { exact: true }).first().waitFor()
await page.screenshot({ path: resolve(output, '07-report-linked-plan.png'), fullPage: true })

await page.goto('http://127.0.0.1:4173/#/pages/assess/index', { waitUntil: 'domcontentloaded' })
await page.getByText('上传前需要你的明确同意', { exact: true }).waitFor()
await browser.close()
if (errors.length) throw new Error(`Browser errors: ${errors.join(' | ')}`)
console.log('LOCAL_UPGRADES_SMOKE_PASS: admin dashboard + report history + report-linked plan + privacy consent')

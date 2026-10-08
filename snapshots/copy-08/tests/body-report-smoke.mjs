import { chromium } from 'file:///C:/Users/The%20One/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright/index.mjs'
import { mkdir } from 'node:fs/promises'
import { resolve } from 'node:path'

const report = {
  id: 'visual-smoke', created_at: new Date().toISOString(), model_version: 'visual-test',
  body_type: '均衡型', body_type_code: 'balanced', confidence: 86,
  capture_quality: 'yellow', quality_notice: '本次拍摄角度略有偏差，数据可能存在 5%–10% 误差。',
  ratios: [
    ['head_shoulder','头肩比',2.30,'2.30','2.10–2.50'], ['head_body','头身比',7.42,'7.42','7.00–8.00'],
    ['arm_body','臂身比',1.01,'1.01','0.95–1.05'], ['shoulder_waist','肩腰比',1.12,'1.12','0.90–1.20'],
    ['leg_index','腿长指数',.51,'0.51','0.45–0.55'], ['waist_hip','腰臀比',.82,'0.82','0.70–0.90'],
  ].map(([key,label,value,display,reference]) => ({ key,label,value,display,reference,formula:'关键点与轮廓联合估计',status:'estimate',confidence:82 })),
  posture: [
    { key:'shoulder_level',label:'高低肩',severity:'mild',value:4.2,unit:'°',evidence:'正面与背面肩线角度',confidence:84,suggestion:'训练中关注单侧负重与肩胛控制。' },
    { key:'forward_head',label:'头前引倾向',severity:'normal',value:3.1,unit:'%躯干长',evidence:'侧面耳肩偏移',confidence:79,suggestion:'保持颈部中立位。' },
  ],
  strengths:['腿长指数位于参考带','臂身比位于参考带'], priorities:['高低肩：关注单侧负重与肩胛控制。'],
  summary:'本次轮廓更接近均衡型。先处理置信度较高的动作线索，再观察 4 周变化。',
  avatar:{ preset:'balanced',shoulder_scale:1.12,waist_scale:1,hip_scale:1.08,leg_scale:1.02,torso_scale:.98 },
  views:[], disclaimer:'本报告仅用于健身训练参考，不构成医疗诊断、治疗建议或审美评价。',
}

const output = resolve('artifacts')
await mkdir(output, { recursive: true })
const browser = await chromium.launch({ headless: true, executablePath: 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe' })
const page = await browser.newPage({ viewport: { width: 390, height: 844 } })
page.setDefaultTimeout(15000)
const errors = []
page.on('console', (message) => { if (message.type() === 'error') errors.push(`console:${message.text()}`) })
page.on('pageerror', (error) => errors.push(`page:${error.message}`))
await page.goto('http://127.0.0.1:4173/', { waitUntil: 'domcontentloaded', timeout: 15000 })
await page.evaluate((value) => localStorage.setItem('kinetix_body_report_v1', JSON.stringify({ data: value })), report)
await page.goto('http://127.0.0.1:4173/#/pages/body-report/index', { waitUntil: 'domcontentloaded', timeout: 15000 })
await page.waitForTimeout(1200)
await page.getByText('均衡型结构倾向', { exact: true }).waitFor()
await page.getByText('可旋转比例模型', { exact: true }).waitFor()
await page.getByText('高低肩', { exact: true }).waitFor()
await page.screenshot({ path: resolve(output, '05-body-report-mobile.png'), fullPage: true })
await browser.close()
if (errors.length) throw new Error(`Browser errors: ${errors.join(' | ')}`)
console.log('BODY_REPORT_SMOKE_PASS: report + ratios + posture + avatar region')

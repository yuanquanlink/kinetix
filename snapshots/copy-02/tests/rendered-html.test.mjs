import assert from "node:assert/strict";
import { access, readFile } from "node:fs/promises";
import test from "node:test";

test("builds the KINETIX product shell", async () => {
  const [layout, page, app] = await Promise.all([
    readFile(new URL("../app/layout.tsx", import.meta.url), "utf8"),
    readFile(new URL("../app/page.tsx", import.meta.url), "utf8"),
    readFile(new URL("../app/components/KinetixApp.tsx", import.meta.url), "utf8"),
    access(new URL("../dist/server/index.js", import.meta.url)),
  ]);
  assert.match(layout, /lang="zh-CN"/i);
  assert.match(layout, /KINETIX 体序/);
  assert.match(page, /<KinetixApp \/>/);
  assert.match(app, /开始 90 秒评估/);
  assert.match(app, /照片不上云/);
  assert.doesNotMatch(`${layout}${page}${app}`, /codex-preview|react-loading-skeleton|Starter Project/i);
});

test("ships the local pose model and privacy-first copy", async () => {
  const [model, page, analysis] = await Promise.all([
    import("node:fs/promises").then(({ stat }) => stat(new URL("../public/models/pose_landmarker_lite.task", import.meta.url))),
    import("node:fs/promises").then(({ readFile }) => readFile(new URL("../app/components/KinetixApp.tsx", import.meta.url), "utf8")),
    import("node:fs/promises").then(({ readFile }) => readFile(new URL("../app/lib/pose-analysis.ts", import.meta.url), "utf8")),
  ]);
  assert.ok(model.size > 1_000_000);
  assert.match(page, /照片只在你的浏览器中参与计算/);
  assert.match(analysis, /pose_landmarker_lite\.task/);
  assert.match(analysis, /douyin\.com\/search/);
});

test("includes the local-first training loop", async () => {
  const [training, data] = await Promise.all([
    import("node:fs/promises").then(({ readFile }) => readFile(new URL("../app/components/TrainingLab.tsx", import.meta.url), "utf8")),
    import("node:fs/promises").then(({ readFile }) => readFile(new URL("../app/lib/training-data.ts", import.meta.url), "utf8")),
  ]);
  assert.match(training, /今天适合怎么练/);
  assert.match(training, /组间休息/);
  assert.match(training, /kinetix_workouts_v1/);
  assert.match(training, /训练热力图/);
  assert.match(data, /exerciseLibrary/);
  assert.match(data, /只看我的器械|高脚杯深蹲/);
  assert.match(data, /douyin\.com\/search/);
});

test("keeps the full experience available on the stable mirror", async () => {
  const [app, html, entry, config] = await Promise.all([
    readFile(new URL("../app/components/KinetixApp.tsx", import.meta.url), "utf8"),
    readFile(new URL("../netlify/index.html", import.meta.url), "utf8"),
    readFile(new URL("../netlify/main.tsx", import.meta.url), "utf8"),
    readFile(new URL("../netlify.toml", import.meta.url), "utf8"),
    access(new URL("../netlify-dist/index.html", import.meta.url)),
  ]);
  assert.match(app, /kinetix_assessments_v1/);
  assert.match(app, /已安全保存到本机/);
  assert.match(html, /KINETIX 体序/);
  assert.match(entry, /<KinetixApp \/>/);
  assert.match(config, /publish = "netlify-dist"/);
});

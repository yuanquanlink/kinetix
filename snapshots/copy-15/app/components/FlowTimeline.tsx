const FLOW_STEPS = [
  {
    step: "01",
    title: "拍摄采集",
    detail: "正面 + 侧面，相机逐项矫正站姿",
    time: "≈ 1 分钟",
  },
  {
    step: "02",
    title: "姿态校验",
    detail: "33 个关键点实时检查，不达标不出结论",
    time: "即时",
  },
  {
    step: "03",
    title: "本地分析",
    detail: "比例与轴线在本机计算，照片不上传",
    time: "≈ 30 秒",
  },
  {
    step: "04",
    title: "训练处方",
    detail: "四项优先级铺进按周推进的时间轴",
    time: "即时",
  },
  {
    step: "05",
    title: "打卡追踪",
    detail: "视频 / 拍照 / 选项打卡，28 天看节奏",
    time: "每天 1 分钟",
  },
];

/** 评估全流程 × 每一步的用时：横向流程图（窄屏自动改纵向）。 */
export default function FlowTimeline() {
  return (
    <div className="flow-timeline" aria-label="评估流程与时间轴">
      {FLOW_STEPS.map((item) => (
        <article className="flow-step" key={item.step}>
          <span className="flow-time">{item.time}</span>
          <div className="flow-rail" aria-hidden="true">
            <i className="flow-node">{item.step}</i>
          </div>
          <h3>{item.title}</h3>
          <p>{item.detail}</p>
        </article>
      ))}
    </div>
  );
}

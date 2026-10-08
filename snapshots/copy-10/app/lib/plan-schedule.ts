import type { Goal, Recommendation } from "./pose-analysis";

export type PlanDuration = 4 | 8 | 12;
export type PlanFrequency = 2 | 3 | 4;

export type PlanPhase = {
  id: string;
  index: number;
  weekStart: number;
  weekEnd: number;
  weeks: string;
  sessions: number;
  title: string;
  intent: string;
  load: number;
  lead: Recommendation[];
  maintain: Recommendation[];
  dose: string;
  adjustment: string;
};

export type WeekPattern = {
  /** 0 = 周一 */
  weekdays: number[];
  split: string;
  detail: string;
};

export type PlanOptions = {
  duration: PlanDuration;
  frequency: PlanFrequency;
  goal: Goal;
};

export const planDurations: PlanDuration[] = [4, 8, 12];
export const planFrequencies: PlanFrequency[] = [2, 3, 4];

const PHASE_TITLES = ["建立控制", "叠加力量", "整合推进", "维持进阶"];

/** The build phase is named after what the chosen purpose actually asks for. */
const GOAL_BUILD_TITLES: Record<Goal, string> = {
  shape: "叠加力量",
  strength: "加重负荷",
  mobility: "扩大幅度",
  "fat-loss": "提高密度",
};

const phaseTitle = (goal: Goal, index: number) =>
  index === 1 ? GOAL_BUILD_TITLES[goal] : PHASE_TITLES[index] ?? `第 ${index + 1} 阶段`;

const PHASE_INTENTS = [
  "先把最影响动作质量的项目做对，负荷刻意压低，让身体先记住正确的动作模式。",
  "动作稳定之后开始加总量。这一阶段通常是变化最明显的一段，别急着跳到下一步。",
  "把前面建立的模式放进完整的一周，心肺与活动度在这一阶段收尾。",
  "训练量拉到目标值并观察反馈，之后按同一结构继续循环。",
];

/** Working load as a percentage of the target volume, per phase count. */
const LOAD_TRACK: Record<number, number[]> = {
  2: [55, 100],
  3: [55, 78, 100],
  4: [50, 70, 88, 100],
};

const GOAL_DOSE: Record<Goal, string> = {
  shape: "主动作 8–12 次/组，最后一组留 2 次余力，动作质量优先于重量。",
  strength: "主动作 4–6 次/组，组间休息 2–3 分钟，每周只推进一个动作的重量。",
  mobility: "每次训练前保留 8 分钟动态准备，活动度练习放在力量之前。",
  "fat-loss": "力量之后接 15–20 分钟低冲击有氧，不用额外加练到力竭。",
};

const FREQUENCY_DOSE: Record<PlanFrequency, string> = {
  2: "每周 2 次 · 两次全身训练，之间至少隔 48 小时。",
  3: "每周 3 次 · 推 / 拉 / 腿 循环，每次 40–55 分钟。",
  4: "每周 4 次 · 上肢 / 下肢分化，每次 35–45 分钟。",
};

/** Which weekdays train, and how the week is split. Drives the visible feedback. */
export const WEEK_PATTERNS: Record<PlanFrequency, WeekPattern> = {
  2: {
    weekdays: [1, 4],
    split: "全身 A / B",
    detail: "两次全身训练，间隔至少 48 小时，每次覆盖主要动作模式。",
  },
  3: {
    weekdays: [0, 2, 4],
    split: "推 / 拉 / 腿",
    detail: "三分化循环，每个部位一周练到一次，单次 40–55 分钟。",
  },
  4: {
    weekdays: [0, 1, 3, 4],
    split: "上肢 / 下肢 ×2",
    detail: "上下肢各两次，单次时间更短，是总量最高的一档。",
  },
};

export function weekPattern(frequency: PlanFrequency) {
  return WEEK_PATTERNS[frequency];
}

function splitUnits(total: number, parts: number) {
  const base = Math.floor(total / parts);
  const remainder = total % parts;
  return Array.from({ length: parts }, (_, index) => base + (index < remainder ? 1 : 0));
}

const phaseCountFor = (duration: PlanDuration) => (duration === 4 ? 2 : duration === 8 ? 3 : 4);

/**
 * Turns the ranked recommendations into a week-by-week plan.
 *
 * The four priorities are introduced across the phases instead of all at once,
 * so changing the goal (which re-ranks them) or the expected length visibly
 * reshapes the schedule.
 */
export function buildPlanSchedule(
  recommendations: Recommendation[],
  options: PlanOptions,
): PlanPhase[] {
  if (!recommendations.length) return [];

  const phaseCount = phaseCountFor(options.duration);
  const weekSpans = splitUnits(options.duration, phaseCount);
  const leadSpans = splitUnits(recommendations.length, phaseCount);
  const loads = LOAD_TRACK[phaseCount] ?? LOAD_TRACK[4];

  const phases: PlanPhase[] = [];
  let weekCursor = 1;
  let itemCursor = 0;

  for (let index = 0; index < phaseCount; index += 1) {
    const weekStart = weekCursor;
    const weekEnd = weekCursor + weekSpans[index] - 1;
    weekCursor = weekEnd + 1;

    const leadCount = leadSpans[index] ?? 0;
    const lead = recommendations.slice(itemCursor, itemCursor + leadCount);
    const maintain = recommendations.slice(0, itemCursor);
    itemCursor += leadCount;

    const load = loads[index] ?? 100;
    const previousLoad = index === 0 ? null : loads[index - 1];
    const introduced = lead.map((item) => item.area).join(" / ");
    const sessions = weekSpans[index] * options.frequency;

    phases.push({
      id: `phase-${index + 1}`,
      index,
      weekStart,
      weekEnd,
      weeks: weekStart === weekEnd ? `第 ${weekStart} 周` : `第 ${weekStart}–${weekEnd} 周`,
      sessions,
      title: phaseTitle(options.goal, index),
      intent: PHASE_INTENTS[index] ?? "",
      load,
      lead,
      maintain,
      dose: FREQUENCY_DOSE[options.frequency],
      adjustment:
        previousLoad === null
          ? `起点：训练量从目标的 ${load}% 开始，先记录 2–3 周的动作质量，不加重量。`
          : `相比上一阶段：训练量 ${previousLoad}% → ${load}%${
              introduced ? `，${introduced} 进入计划` : "，继续推进同一重点"
            }。`,
    });
  }

  return phases;
}

export function goalDoseNote(goal: Goal) {
  return GOAL_DOSE[goal];
}

export function planHeadline(options: PlanOptions) {
  return `共 ${options.duration} 周 · 每周 ${options.frequency} 次 · 合计 ${options.duration * options.frequency} 次训练`;
}

from __future__ import annotations

import math
from dataclasses import dataclass
from typing import Any

from .schemas import AvatarParameters, PostureFinding, RatioMetric, ViewAnalysis


REFERENCE_BANDS = {
    "head_shoulder": (2.1, 2.5),
    "head_body": (7.0, 8.0),
    "arm_body": (0.95, 1.05),
    "shoulder_waist": (0.90, 1.20),
    "leg_index": (0.45, 0.55),
    "waist_hip": (0.70, 0.90),
}


def point(view: ViewAnalysis, index: int) -> tuple[float, float, float]:
    item = next((item for item in view.landmarks if item.index == index), None)
    if item is None or item.visibility < 0.5:
        raise ValueError(f"关键点 {index} 置信度不足")
    return item.x, item.y, item.visibility


def distance(a: tuple[float, float, float], b: tuple[float, float, float]) -> float:
    return math.hypot(a[0] - b[0], a[1] - b[1])


def midpoint(a: tuple[float, float, float], b: tuple[float, float, float]) -> tuple[float, float, float]:
    return ((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, min(a[2], b[2]))


def angle_degrees(a: tuple[float, float, float], b: tuple[float, float, float]) -> float:
    angle = abs(math.degrees(math.atan2(b[1] - a[1], b[0] - a[0])))
    return min(angle, abs(180 - angle))


def band_status(value: float, band: tuple[float, float]) -> str:
    if value < band[0]:
        return "below_reference"
    if value > band[1]:
        return "above_reference"
    return "within_reference"


def ratio_metric(key: str, label: str, value: float, formula: str, confidence: int, estimated: bool = False) -> RatioMetric:
    band = REFERENCE_BANDS[key]
    return RatioMetric(
        key=key,
        label=label,
        value=round(value, 3),
        display=f"{value:.2f}",
        reference=f"{band[0]:.2f}–{band[1]:.2f}",
        formula=formula,
        status="estimate" if estimated else band_status(value, band),
        confidence=confidence,
    )


def calculate_ratios(front: ViewAnalysis, silhouette: dict[str, float]) -> list[RatioMetric]:
    shoulder_l, shoulder_r = point(front, 11), point(front, 12)
    elbow_l, elbow_r = point(front, 13), point(front, 14)
    wrist_l, wrist_r = point(front, 15), point(front, 16)
    hip_l, hip_r = point(front, 23), point(front, 24)
    ankle_l, ankle_r = point(front, 27), point(front, 28)
    shoulder_width = distance(shoulder_l, shoulder_r)
    hip_width = max(distance(hip_l, hip_r), silhouette.get("hip_width", 0.001))
    waist_width = max(silhouette.get("waist_width", 0), hip_width * 0.78)
    body_height = max(silhouette.get("body_height", 0), 0.55)
    head_width = max(silhouette.get("head_width", 0), shoulder_width / 2.3)
    head_length = max(silhouette.get("head_length", 0), body_height / 7.4)
    virtual_armspan = distance(shoulder_l, elbow_l) + distance(elbow_l, wrist_l) + shoulder_width + distance(shoulder_r, elbow_r) + distance(elbow_r, wrist_r)
    leg_length = (distance(hip_l, ankle_l) + distance(hip_r, ankle_r)) / 2
    confidence = max(55, min(front.quality_score, 92))
    return [
        ratio_metric("head_shoulder", "头肩比", shoulder_width / head_width, "肩宽 ÷ 头宽（头宽来自轮廓估计）", confidence - 8, True),
        ratio_metric("head_body", "头身比", body_height / head_length, "身体高度 ÷ 头部长度（轮廓估计）", confidence - 10, True),
        ratio_metric("arm_body", "臂身比", virtual_armspan / body_height, "双侧肩—肘—腕长度 + 肩宽 ÷ 身体高度", confidence - 6, True),
        ratio_metric("shoulder_waist", "肩腰比", shoulder_width / waist_width, "肩宽 ÷ 腰部轮廓宽度", confidence - 5, True),
        ratio_metric("leg_index", "腿长指数", leg_length / body_height, "髋部至踝部平均长度 ÷ 身体高度", confidence, False),
        ratio_metric("waist_hip", "腰臀比", waist_width / hip_width, "腰部轮廓宽度 ÷ 臀部宽度", confidence - 5, True),
    ]


def severity(value: float, mild: float, moderate: float, severe: float) -> str:
    if value < mild:
        return "normal"
    if value < moderate:
        return "mild"
    if value < severe:
        return "moderate"
    return "severe"


def calculate_posture(front: ViewAnalysis, side: ViewAnalysis, back: ViewAnalysis) -> list[PostureFinding]:
    fsl, fsr = point(front, 11), point(front, 12)
    bsl, bsr = point(back, 11), point(back, 12)
    shoulder_angle = (angle_degrees(fsl, fsr) + angle_degrees(bsl, bsr)) / 2
    ear = point(side, 7) if next((x for x in side.landmarks if x.index == 7 and x.visibility >= 0.5), None) else point(side, 8)
    shoulder = point(side, 11) if next((x for x in side.landmarks if x.index == 11 and x.visibility >= 0.5), None) else point(side, 12)
    hip = point(side, 23) if next((x for x in side.landmarks if x.index == 23 and x.visibility >= 0.5), None) else point(side, 24)
    knee = point(side, 25) if next((x for x in side.landmarks if x.index == 25 and x.visibility >= 0.5), None) else point(side, 26)
    torso = max(distance(shoulder, hip), 0.05)
    head_offset = abs(ear[0] - shoulder[0]) / torso
    rounded_proxy = abs(shoulder[0] - hip[0]) / torso
    pelvic_proxy = abs((hip[0] - shoulder[0]) - (knee[0] - hip[0])) / torso
    kl, kr, al, ar = point(front, 25), point(front, 26), point(front, 27), point(front, 28)
    knee_ratio = abs(kl[0] - kr[0]) / max(abs(al[0] - ar[0]), 0.03)
    leg_delta = abs(knee_ratio - 1)
    leg_label = "X 型腿倾向" if knee_ratio < 0.82 else "O 型腿倾向" if knee_ratio > 1.18 else "膝踝排列"
    base_conf = min(front.quality_score, side.quality_score, back.quality_score)
    return [
        PostureFinding(key="shoulder_level", label="高低肩", severity=severity(shoulder_angle, 3, 6, 10), value=round(shoulder_angle, 1), unit="°", evidence="正面与背面双肩连线角度的平均值", confidence=base_conf, suggestion="先确认站姿和机位；训练中关注单侧负重与肩胛控制。"),
        PostureFinding(key="forward_head", label="头前引倾向", severity=severity(head_offset, .04, .08, .13), value=round(head_offset * 100, 1), unit="%躯干长", evidence="侧面耳点相对肩点的水平偏移", confidence=max(45, side.quality_score - 8), suggestion="优先练习下巴轻收、胸椎伸展和颈部中立位。"),
        PostureFinding(key="rounded_shoulders", label="圆肩驼背倾向", severity=severity(rounded_proxy, .05, .10, .16), value=round(rounded_proxy * 100, 1), unit="%躯干长", evidence="侧面肩点相对髋点的水平偏移，仅作为二维代理", confidence=max(40, side.quality_score - 15), suggestion="增加胸椎活动与水平拉动作，避免仅凭本项做医学判断。"),
        PostureFinding(key="leg_alignment", label=leg_label, severity=severity(leg_delta, .10, .20, .32), value=round(knee_ratio, 2), unit="膝距/踝距", evidence="正面双膝间距与双踝间距比值", confidence=max(45, front.quality_score - 8), suggestion="训练中观察膝盖是否稳定跟随脚尖；疼痛时停止自测。"),
        PostureFinding(key="pelvic_tilt", label="骨盆前倾倾向", severity=severity(pelvic_proxy, .08, .14, .22), value=round(pelvic_proxy * 100, 1), unit="二维代理%", evidence="侧面肩—髋与髋—膝水平关系；MediaPipe 无 ASIS/PSIS 点位", confidence=max(30, side.quality_score - 25), suggestion="该项置信度较低，需要专业人员或专用标记点复核。"),
    ]


def classify_body_type(ratios: list[RatioMetric]) -> tuple[str, str]:
    values = {item.key: item.value for item in ratios}
    shoulder_waist = values["shoulder_waist"]
    waist_hip = values["waist_hip"]
    shoulder_hip = shoulder_waist * waist_hip
    tolerance = 0.08
    if waist_hip >= 1.02 and shoulder_waist <= 1.02:
        return "苹果型", "apple"
    if shoulder_hip > 1 + tolerance:
        return "倒三角型", "inverted_triangle"
    if shoulder_hip < 1 - tolerance:
        return "梨型", "pear"
    if abs(shoulder_waist - 1) <= tolerance and abs(waist_hip - 1) <= tolerance:
        return "直筒型（H型）", "rectangle"
    return "均衡型", "balanced"


def avatar_parameters(body_type_code: str, ratios: list[RatioMetric]) -> AvatarParameters:
    values = {item.key: item.value for item in ratios}
    shoulder = max(.82, min(1.22, values["shoulder_waist"]))
    waist = 1.0
    hip = max(.82, min(1.22, 1 / values["waist_hip"]))
    leg = max(.88, min(1.15, values["leg_index"] / .50))
    return AvatarParameters(preset=body_type_code, shoulder_scale=round(shoulder, 3), waist_scale=waist, hip_scale=round(hip, 3), leg_scale=round(leg, 3), torso_scale=round(2 - leg, 3))


def build_narrative(body_type: str, ratios: list[RatioMetric], posture: list[PostureFinding]) -> tuple[list[str], list[str], str]:
    strengths = [f"{item.label}位于参考带" for item in ratios if item.status == "within_reference"][:3]
    if not strengths:
        strengths = ["三视图信息完整，可用于建立个人基线"]
    ordered = {"severe": 3, "moderate": 2, "mild": 1, "normal": 0, "unavailable": -1}
    flagged = sorted((item for item in posture if item.severity not in {"normal", "unavailable"}), key=lambda item: ordered[item.severity], reverse=True)
    priorities = [f"{item.label}：{item.suggestion}" for item in flagged[:3]]
    if not priorities:
        priorities = ["保持当前动作质量，每 4 周在相同机位复测一次。"]
    summary = f"本次轮廓更接近{body_type}。报告用于建立训练基线；先处理置信度较高的动作线索，再观察 4 周变化。"
    return strengths, priorities, summary

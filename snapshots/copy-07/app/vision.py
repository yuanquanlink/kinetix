from __future__ import annotations

import io
import math
from dataclasses import dataclass

import numpy as np
from PIL import Image, ImageOps

from .schemas import Landmark, QualityMetric, ViewAnalysis, ViewName


@dataclass
class VisionResult:
    view: ViewAnalysis
    silhouette: dict[str, float]


def _row_width(mask: np.ndarray, y: int, radius: int = 3) -> float:
    top, bottom = max(0, y - radius), min(mask.shape[0], y + radius + 1)
    widths: list[float] = []
    for row in mask[top:bottom]:
        xs = np.flatnonzero(row)
        if len(xs) > 1:
            widths.append(float(xs[-1] - xs[0]) / mask.shape[1])
    return float(np.median(widths)) if widths else 0.0


def _quality(landmarks: list[Landmark], rgb: np.ndarray, view: ViewName) -> tuple[str, int, list[QualityMetric]]:
    lookup = {item.index: item for item in landmarks}
    required = [0, 11, 12, 23, 24, 25, 26, 27, 28]
    visible = sum(1 for index in required if index in lookup and lookup[index].visibility >= .5) / len(required)
    valid = [item for item in landmarks if item.visibility >= .5]
    top = min((item.y for item in valid), default=1)
    bottom = max((item.y for item in valid), default=0)
    body_height = max(0, bottom - top)
    center = sum(item.x for item in valid) / len(valid) if valid else .5
    center_offset = abs(center - .5)
    brightness = float(np.mean(rgb) / 255)
    if 11 in lookup and 12 in lookup:
        raw_angle = abs(math.degrees(math.atan2(lookup[12].y - lookup[11].y, lookup[12].x - lookup[11].x)))
        shoulder_angle = min(raw_angle, abs(180 - raw_angle))
    else:
        shoulder_angle = 90
    metrics = [
        QualityMetric(key="full_body", value=round(visible, 2), level="green" if visible >= .89 else "yellow" if visible >= .67 else "red", message="很好，全身关键点清楚" if visible >= .89 else "请稍微退后，确保头和脚完整入镜"),
        QualityMetric(key="center", value=round(center_offset, 3), level="green" if center_offset < .12 else "yellow" if center_offset < .20 else "red", message="位置很好" if center_offset < .12 else "请往画面中央移动一点点"),
        QualityMetric(key="scale", value=round(body_height, 3), level="green" if .60 <= body_height <= .90 else "yellow" if .50 <= body_height <= .95 else "red", message="距离合适" if .60 <= body_height <= .90 else "请稍微调整与镜头的距离"),
        QualityMetric(key="tilt", value=round(shoulder_angle, 1), level="green" if shoulder_angle < 8 else "yellow" if shoulder_angle < 15 else "red", message="站姿稳定" if shoulder_angle < 8 else "请站直，肩膀放平一点点"),
        QualityMetric(key="brightness", value=round(brightness, 3), level="green" if brightness >= .22 else "yellow" if brightness >= .14 else "red", message="光线清楚" if brightness >= .22 else "光线有点暗，请到亮处"),
    ]
    red = sum(item.level == "red" for item in metrics)
    yellow = sum(item.level == "yellow" for item in metrics)
    level = "red" if red else "yellow" if yellow else "green"
    score = max(0, 100 - red * 25 - yellow * 8)
    return level, score, metrics


def analyze_image(data: bytes, view_name: ViewName) -> VisionResult:
    try:
        import mediapipe as mp
    except ImportError as error:
        raise RuntimeError("MediaPipe 未安装，请执行 pip install -r requirements.txt") from error
    image = ImageOps.exif_transpose(Image.open(io.BytesIO(data))).convert("RGB")
    image.thumbnail((1280, 1280))
    rgb = np.asarray(image)
    with mp.solutions.pose.Pose(static_image_mode=True, model_complexity=1, enable_segmentation=True, min_detection_confidence=.5) as pose:
        result = pose.process(rgb)
    if not result.pose_landmarks:
        raise ValueError(f"{view_name} 照片没有识别到完整人体")
    landmarks = [Landmark(index=index, x=float(item.x), y=float(item.y), z=float(item.z), visibility=float(item.visibility)) for index, item in enumerate(result.pose_landmarks.landmark)]
    level, score, metrics = _quality(landmarks, rgb, view_name)
    mask = np.asarray(result.segmentation_mask) > .5 if result.segmentation_mask is not None else np.zeros(rgb.shape[:2], dtype=bool)
    ys, xs = np.where(mask)
    if len(ys):
        top, bottom = int(ys.min()), int(ys.max())
        body_height = (bottom - top) / mask.shape[0]
        shoulder_y = int(((landmarks[11].y + landmarks[12].y) / 2) * mask.shape[0])
        hip_y = int(((landmarks[23].y + landmarks[24].y) / 2) * mask.shape[0])
        waist_y = int(shoulder_y + (hip_y - shoulder_y) * .62)
        head_y = int((top + shoulder_y) * .45)
        silhouette = {
            "body_height": body_height,
            "head_width": _row_width(mask, head_y, 5),
            "head_length": max((shoulder_y - top) * .78 / mask.shape[0], .01),
            "waist_width": _row_width(mask, waist_y, 5),
            "hip_width": _row_width(mask, hip_y, 5),
        }
    else:
        silhouette = {}
    return VisionResult(view=ViewAnalysis(view=view_name, width=image.width, height=image.height, quality=level, quality_score=score, quality_metrics=metrics, landmarks=landmarks), silhouette=silhouette)

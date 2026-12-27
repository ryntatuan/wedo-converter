"""Generate self-contained qa-report.html to visually review converted lessons."""

from __future__ import annotations

import html
from pathlib import Path
from typing import Any


def generate_qa_report(
    output_dir: Path,
    catalog: dict[str, Any],
    lesson_reports: list[dict[str, Any]],
    skipped_counts: dict[str, int],
    errors: list[str],
) -> Path:
    stats = catalog.get("stats", {})
    review_lessons = [r for r in lesson_reports if r.get("needsReview")]

    rows_html: list[str] = []
    for r in lesson_reports:
        badge = (
            '<span class="badge warn">Cần kiểm tra</span>'
            if r.get("needsReview")
            else '<span class="badge ok">OK</span>'
        )
        thumbs_html = "".join(
            f'<div class="thumb-item">'
            f'<img src="{html.escape(t["src"])}" loading="lazy" alt="{html.escape(t["label"])}" />'
            f'<span>{html.escape(t["label"])}</span>'
            f'</div>'
            for t in r.get("previews", [])[:12]
        )
        review_note = ""
        if r.get("reviewPages"):
            pages_txt = ", ".join(str(p) for p in r["reviewPages"][:15])
            review_note = f'<div class="note">Trang cần xem lại: {html.escape(pages_txt)}</div>'
        rows_html.append(
            f"""
            <article class="lesson-card {'flagged' if r.get('needsReview') else ''}">
              <div class="lesson-head">
                <div>
                  <h3>{html.escape(r['title'])}</h3>
                  <div class="meta">
                    <code>{html.escape(r['courseId'])}/{html.escape(r['lessonId'])}</code>
                    · Nguồn: <code>{html.escape(r['sourceFile'])}</code>
                  </div>
                </div>
                <div class="pills">
                  <span class="badge mode">{html.escape(r['splitMode'])}</span>
                  <span class="badge info">{r['slideCount']} slide</span>
                  <span class="badge info">{r['sizeMB']:.2f} MB</span>
                  {badge}
                </div>
              </div>
              {review_note}
              <div class="thumb-grid">{thumbs_html}</div>
            </article>
            """
        )

    skipped_html = (
        ", ".join(f"<code>{k}</code>: {v}" for k, v in sorted(skipped_counts.items()))
        or "Không có"
    )
    errors_html = (
        "".join(f"<li>{html.escape(e)}</li>" for e in errors)
        if errors
        else "<li>Không có lỗi nào.</li>"
    )

    doc = f"""<!DOCTYPE html>
<html lang="vi">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>WeDoConverter QA Report</title>
  <style>
    body {{ font-family: 'Segoe UI', system-ui, sans-serif; background: #f1f5f9; color: #0f172a; margin: 0; padding: 24px; }}
    .wrap {{ max-width: 1200px; margin: 0 auto; }}
    h1 {{ margin: 0 0 6px; color: #006cb7; }}
    .sub {{ color: #475569; margin-bottom: 20px; font-size: 14px; }}
    .stats {{ display: grid; grid-template-columns: repeat(auto-fit, minmax(160px, 1fr)); gap: 12px; margin-bottom: 20px; }}
    .stat {{ background: #fff; border: 1px solid #e2e8f0; border-radius: 12px; padding: 14px 16px; }}
    .stat b {{ font-size: 22px; display: block; color: #0f172a; }}
    .stat span {{ font-size: 12.5px; color: #64748b; }}
    .box {{ background: #fff; border: 1px solid #e2e8f0; border-radius: 12px; padding: 14px 18px; margin-bottom: 18px; font-size: 13.5px; }}
    .lesson-card {{ background: #fff; border: 1px solid #e2e8f0; border-radius: 14px; padding: 16px 18px; margin-bottom: 14px; }}
    .lesson-card.flagged {{ border-color: #f59e0b; background: #fffdf5; }}
    .lesson-head {{ display: flex; justify-content: space-between; gap: 12px; flex-wrap: wrap; align-items: flex-start; margin-bottom: 12px; }}
    .lesson-head h3 {{ margin: 0 0 4px; font-size: 16px; }}
    .meta {{ font-size: 12px; color: #64748b; }}
    code {{ background: #f1f5f9; padding: 1px 5px; border-radius: 4px; font-size: 12px; }}
    .pills {{ display: flex; gap: 6px; flex-wrap: wrap; }}
    .badge {{ padding: 3px 9px; border-radius: 999px; font-size: 11.5px; font-weight: 700; }}
    .badge.ok {{ background: #dcfce7; color: #166534; }}
    .badge.warn {{ background: #fef3c7; color: #92400e; }}
    .badge.mode {{ background: #e0f0fb; color: #00528c; }}
    .badge.info {{ background: #f1f5f9; color: #334155; }}
    .note {{ font-size: 12.5px; color: #92400e; margin-bottom: 10px; font-weight: 600; }}
    .thumb-grid {{ display: grid; grid-template-columns: repeat(auto-fill, minmax(150px, 1fr)); gap: 10px; }}
    .thumb-item {{ border: 1px solid #e2e8f0; border-radius: 8px; padding: 6px; background: #fff; text-align: center; }}
    .thumb-item img {{ width: 100%; height: 105px; object-fit: contain; display: block; margin-bottom: 4px; background: #f8fafc; }}
    .thumb-item span {{ font-size: 11px; color: #64748b; }}
  </style>
</head>
<body>
  <div class="wrap">
    <h1>WeDoConverter — Báo cáo kiểm duyệt (QA Report)</h1>
    <div class="sub">Sinh lúc: {html.escape(catalog.get('generatedAt', ''))} · Chỉ dùng trên máy dev (loại khỏi APK)</div>
    <div class="stats">
      <div class="stat"><b>{stats.get('courses', 0)}</b><span>Khóa học</span></div>
      <div class="stat"><b>{stats.get('lessons', 0)}</b><span>Bài học</span></div>
      <div class="stat"><b>{stats.get('slides', 0)}</b><span>Tổng số slide</span></div>
      <div class="stat"><b>{stats.get('totalSizeMB', 0):.2f} MB</b><span>Dung lượng WebP</span></div>
      <div class="stat"><b>{len(review_lessons)}</b><span>Bài cần xem lại</span></div>
    </div>
    <div class="box"><strong>File phụ đã bỏ qua:</strong> {skipped_html}</div>
    <div class="box"><strong>Lỗi:</strong><ul style="margin:6px 0 0; padding-left:20px;">{errors_html}</ul></div>
    {''.join(rows_html)}
  </div>
</body>
</html>
"""
    report_path = output_dir / "qa-report.html"
    report_path.parent.mkdir(parents=True, exist_ok=True)
    report_path.write_text(doc, encoding="utf-8")
    return report_path

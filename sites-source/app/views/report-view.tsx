"use client";
import { statusLabel } from "@/lib/display-labels";
import ReportDeliveryHistory from "@/app/report-delivery-history";
import type { WorkData } from "@/lib/domain";

type ReportViewProps = {
  selected: {
    id: string;
    ownerId: string;
    images: { id: string; file_name: string }[];
    reports: { id: string; sequence: number; body: string; status: string }[];
  };
  draft: WorkData | null;
  meId: string;
  format: "pdf" | "markdown";
  preview: { ready: boolean; missing: string[]; body: string } | null;
  canEdit: boolean;
  dirty: boolean;
  busy: boolean;
  onFormatChange: (format: "pdf" | "markdown") => void;
  onEditReport: (body: string) => void;
  onBeginReport: () => void;
};

export function ReportPreviewView({
  selected,
  draft,
  meId,
  format,
  preview,
  canEdit,
  dirty,
  busy,
  onFormatChange,
  onEditReport,
  onBeginReport,
}: ReportViewProps) {
  const attachedImages = selected.images.filter(image => draft?.imageIds.includes(image.id));
  return (
    <>
      <div className="report-status">
        <span className="badge soft">送信前のプレビュー</span>
        <span>送信版はまだ作成されていません</span>
      </div>
      <section className="section">
        <div className="section-title"><h2>形式を選ぶ</h2></div>
        <div className="segmented">
          <label>
            <input type="radio" name="format" checked={format === "pdf"} onChange={() => onFormatChange("pdf")} />
            <span>PDF</span>
          </label>
          <label>
            <input type="radio" name="format" checked={format === "markdown"} onChange={() => onFormatChange("markdown")} />
            <span>Markdown</span>
          </label>
        </div>
        <p className="tiny">
          {format === "pdf" ? "PDFファイルと添付画像をChatworkへ送信します。" : "報告本文と添付画像をChatworkへ送信します。"}
        </p>
      </section>
      {preview?.missing.length ? (
        <div className="missing-list">
          <strong>未完了の項目</strong>
          <ul>{preview.missing.map((x, i) => <li key={i}>{x}</li>)}</ul>
        </div>
      ) : null}
      <div className={`report-paper ${format}`}>
        <pre>{preview?.body || "プレビューを読み込み中です"}</pre>
        {attachedImages.length > 0 && (
          <div className="report-photos">
            添付画像 {attachedImages.length}枚
            <div>
              {attachedImages.map(image => (
                <img key={image.id} src={`/api/works/${selected.id}/images/${image.id}`} alt={image.file_name} />
              ))}
            </div>
          </div>
        )}
      </div>
      <div className="report-actions">
        <button type="button" className="button outline" disabled={!preview || !canEdit || dirty} onClick={() => onEditReport(preview?.body || "")}>
          レポートを編集
        </button>
        <button type="button" className="button primary" disabled={!preview?.ready || !canEdit || dirty || busy} onClick={onBeginReport}>
          報告
        </button>
      </div>
      {selected.reports.length > 0 && (
        <section className="section">
          <h2>確定済みの版</h2>
          {selected.reports.map(report => (
            <details className="area-dropdown" key={report.id}>
              <summary><strong>第{report.sequence}版 · {statusLabel(report.status)}</strong></summary>
              <div className="area-options">
                <a href={`/api/works/${selected.id}/reports/${report.id}/markdown`}>Markdownを取得</a>
                {selected.ownerId === meId && <ReportDeliveryHistory workId={selected.id} reportId={report.id} />}
                <pre className="archived-body">{report.body}</pre>
              </div>
            </details>
          ))}
        </section>
      )}
    </>
  );
}

type ReportResultViewProps = {
  workId: string;
  latestReportId?: string;
  onEditNewVersion: () => void;
  onReturnToday: () => void;
};

export function ReportResultView({ workId, latestReportId, onEditNewVersion, onReturnToday }: ReportResultViewProps) {
  return (
    <>
      <div className="result-hero unknown">
        <div className="result-symbol">…</div>
        <h2>報告を受け付けました</h2>
        <p>Chatworkへの送信状態を確認してください。</p>
      </div>
      <section className="section">
        <h2>送信状態</h2>
        {latestReportId ? <ReportDeliveryHistory workId={workId} reportId={latestReportId} /> : <p>報告の状態を確認中です。再読み込みしてください。</p>}
      </section>
      <div className="stack">
        <button type="button" className="button outline" onClick={onEditNewVersion}>内容を修正して新版を作る</button>
        <button type="button" className="button secondary" onClick={onReturnToday}>今日の作業へ戻る</button>
      </div>
    </>
  );
}

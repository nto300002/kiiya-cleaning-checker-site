"use client";
import { statusLabel } from "@/lib/display-labels";
import type { WorkData } from "@/lib/domain";

type ArchiveSummary = { id: string; day: string; owner_id: string; status: string };

export function ArchiveListView({
  items,
  today,
  meId,
  onSelectArchive,
}: {
  items: ArchiveSummary[];
  today: string;
  meId: string;
  onSelectArchive: (id: string) => void;
}) {
  const past = items.filter(x => x.day < today);
  return (
    <>
      <p className="lead-copy">日付が変わった作業をここから確認します。作成者は保存期限内に未送信の記録を編集できます。</p>
      <div className="stack">
        {past.length ? (
          past.map(item => (
            <button key={item.id} className="archive-row" onClick={() => onSelectArchive(item.id)}>
              <span>
                <small>{item.day}</small>
                <strong>{item.day}の清掃記録</strong>
                <em>{item.owner_id === meId ? "自分の作業" : "他職員の作業"}</em>
              </span>
              <span><span className="badge">{statusLabel(item.status)}</span> →</span>
            </button>
          ))
        ) : (
          <div className="empty-small">過去の記録はありません。</div>
        )}
      </div>
    </>
  );
}

export function ArchiveDetailView({
  archive,
  selected,
  canEdit,
  onResume,
}: {
  archive: ArchiveSummary;
  selected: {
    id: string;
    status: string;
    data: WorkData;
    images: { id: string; file_name: string }[];
    reports: { id: string; sequence: number; body: string; status: string }[];
  };
  canEdit: boolean;
  onResume: () => void;
}) {
  return (
    <>
      <div className="archive-detail">
        <small>{archive.day}</small>
        <h2>{archive.day}の清掃記録</h2>
        <span className="badge">{statusLabel(archive.status)}</span>
      </div>
      <section className="section">
        <h2>対象箇所</h2>
        <div className="tag-list">
          {selected.data.roomCodes.map(code => (
            <span key={code}><span className="badge soft">{code}号室</span></span>
          ))}
        </div>
        <p className="tiny">対象から外した箇所は、この詳細には表示しません。</p>
      </section>
      <section className="section">
        <h2>報告版</h2>
        {selected.reports.length ? (
          selected.reports.map(report => (
            <details className="area-dropdown" key={report.id}>
              <summary><strong>第{report.sequence}版</strong><span className="badge">{statusLabel(report.status)}</span></summary>
              <div className="area-options">
                <a href={`/api/works/${selected.id}/reports/${report.id}/markdown`}>Markdownを取得</a>
                <pre className="archived-body">{report.body}</pre>
              </div>
            </details>
          ))
        ) : (
          <p className="empty-small">報告版はありません。</p>
        )}
      </section>
      {selected.images.length > 0 && (
        <section className="section">
          <h2>写真</h2>
          <div className="report-photos">
            {selected.images.map(image => (
              <img key={image.id} src={`/api/works/${selected.id}/images/${image.id}`} alt={image.file_name} />
            ))}
          </div>
        </section>
      )}
      {canEdit && selected.status !== "Completed" && (
        <button type="button" className="button outline" onClick={onResume}>この記録を再開する</button>
      )}
    </>
  );
}

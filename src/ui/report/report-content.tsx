import { App } from "obsidian";
import { Ref, useState } from "react";
import { RunReport } from "../../reporting/run-report";
import { describeEmpty } from "../../reporting/report-text";
import {
  filterNotes,
  isFiltering,
  NO_FILTER,
  StatusFilter,
} from "../../reporting/status-filter";
import { t } from "../../i18n";
import { ReportHeader, ReportHeaderHandle } from "./header/report-header";
import { ReportSummary } from "./header/report-summary";
import { NoteGroup } from "./tree/note-group";
import "./report-content.css";

interface ReportContentProps {
  report: RunReport | null;
  app: App;
  headerRef: Ref<ReportHeaderHandle>;
}

export function ReportContent({ report, app, headerRef }: ReportContentProps) {
  const [collapsedPaths, setCollapsedPaths] = useState<ReadonlySet<string>>(
    new Set(),
  );
  const [statusFilter, setStatusFilter] = useState<StatusFilter>(NO_FILTER);

  const filtering = isFiltering(statusFilter);
  const notes = report?.notes ?? [];
  const visibleNotes = filtering ? filterNotes(notes, statusFilter) : notes;

  const allCollapsed =
    visibleNotes.length > 0 &&
    visibleNotes.every((note) => collapsedPaths.has(note.path));

  function toggleCollapsed(path: string) {
    setCollapsedPaths((current) => {
      const next = new Set(current);
      if (next.has(path)) {
        next.delete(path);
      } else {
        next.add(path);
      }
      return next;
    });
  }

  function toggleAllCollapsed() {
    setCollapsedPaths(
      allCollapsed ? new Set() : new Set(visibleNotes.map((note) => note.path)),
    );
  }

  let emptyMessage: string | null = null;
  if (!report) {
    emptyMessage = t("report.noRun");
  } else if (visibleNotes.length === 0) {
    emptyMessage = describeEmpty(report.status, { filtering });
  }

  return (
    <>
      <ReportHeader
        report={report}
        allCollapsed={allCollapsed}
        onToggleAll={toggleAllCollapsed}
        statusFilter={statusFilter}
        onToggleStatus={(status) =>
          setStatusFilter((current) => ({
            ...current,
            [status]: !current[status],
          }))
        }
        headerRef={headerRef}
      />
      {report && <ReportSummary report={report} />}
      {emptyMessage ? (
        <div className="pane-empty">{emptyMessage}</div>
      ) : (
        // Obsidian pads the last element on phones, so include even with no notes
        <div className="ocr-extractor-report-notes">
          {visibleNotes.map((note) => (
            <NoteGroup
              key={note.path}
              note={note}
              collapsed={collapsedPaths.has(note.path)}
              onToggle={() => toggleCollapsed(note.path)}
              app={app}
            />
          ))}
        </div>
      )}
    </>
  );
}

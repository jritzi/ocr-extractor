import { Menu, Platform, requireApiVersion } from "obsidian";
import { MouseEvent, Ref, useImperativeHandle } from "react";
import {
  countResults,
  RESULT_STATUSES,
  ResultStatus,
  RunReport,
} from "../../../reporting/run-report";
import {
  buildCopyText,
  describeResultStatus,
} from "../../../reporting/report-text";
import { isFiltering, StatusFilter } from "../../../reporting/status-filter";
import { assert } from "es-toolkit";
import { logWarning } from "../../../utils/logging";
import { showNotice } from "../../../utils/notice";
import { t } from "../../../i18n";
import { ActionButton } from "./action-button";
import "./report-header.css";

export interface ReportHeaderHandle {
  addMenuItems: (menu: Menu) => void;
}

interface ReportHeaderProps {
  report: RunReport | null;
  allCollapsed: boolean;
  onToggleAll: () => void;
  statusFilter: StatusFilter;
  onToggleStatus: (status: ResultStatus) => void;
  headerRef: Ref<ReportHeaderHandle>;
}

export function ReportHeader({
  report,
  allCollapsed,
  onToggleAll,
  statusFilter,
  onToggleStatus,
  headerRef,
}: ReportHeaderProps) {
  // Obsidian 1.16's native toolbar covers header buttons on phones
  const showActionsInMenu = Platform.isMobile && requireApiVersion("1.16.0");

  const hasNotes = (report?.notes.length ?? 0) > 0;
  const collapseIcon = allCollapsed ? "chevrons-up-down" : "chevrons-down-up";
  const collapseLabel = allCollapsed
    ? t("report.expandAll")
    : t("report.collapseAll");

  function copy() {
    assert(report, "Disabled until a run starts");
    void copyReport(report);
  }

  useImperativeHandle(headerRef, () => ({
    addMenuItems(menu) {
      if (!showActionsInMenu) return;

      menu.addItem((item) =>
        item
          .setTitle(t("report.copyReport"))
          .setIcon("copy")
          .setDisabled(!report)
          .onClick(copy),
      );
      menu.addItem((item) =>
        item
          .setTitle(collapseLabel)
          .setIcon(collapseIcon)
          .setDisabled(!hasNotes)
          .onClick(onToggleAll),
      );

      if (report && hasNotes) {
        menu.addSeparator();
        addFilterItems(menu, report, statusFilter, onToggleStatus);
      }
    },
  }));

  if (showActionsInMenu) {
    return (
      <div className="nav-header mod-no-buttons ocr-extractor-report-header" />
    );
  }

  return (
    <div className="nav-header ocr-extractor-report-header">
      <div className="nav-buttons-container">
        <ActionButton
          icon="copy"
          label={t("report.copyReport")}
          onClick={copy}
          disabled={!report}
        />
        <ActionButton
          icon="filter"
          label={t("report.filter")}
          onClick={(event) => {
            assert(report, "Disabled until a report is available");
            showFilterMenu(report, statusFilter, onToggleStatus, event);
          }}
          disabled={!hasNotes}
          active={isFiltering(statusFilter)}
        />
        <ActionButton
          icon={collapseIcon}
          label={collapseLabel}
          onClick={onToggleAll}
          disabled={!hasNotes}
        />
      </div>
    </div>
  );
}

function showFilterMenu(
  report: RunReport,
  statusFilter: StatusFilter,
  onToggleStatus: (status: ResultStatus) => void,
  event: MouseEvent,
) {
  const menu = new Menu();
  addFilterItems(menu, report, statusFilter, onToggleStatus);
  menu.showAtMouseEvent(event.nativeEvent);
}

function addFilterItems(
  menu: Menu,
  report: RunReport,
  statusFilter: StatusFilter,
  onToggleStatus: (status: ResultStatus) => void,
) {
  const counts = countResults(report);

  for (const status of RESULT_STATUSES) {
    menu.addItem((item) =>
      item
        .setTitle(`${describeResultStatus(status)} (${counts[status]})`)
        .setChecked(statusFilter[status])
        .onClick(() => onToggleStatus(status)),
    );
  }
}

async function copyReport(report: RunReport) {
  try {
    await navigator.clipboard.writeText(buildCopyText(report));
  } catch (error) {
    logWarning("Couldn't copy report", error);
    return;
  }

  showNotice(t("notices.reportCopied"));
}

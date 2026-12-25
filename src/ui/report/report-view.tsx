import { App, ItemView, Menu, WorkspaceLeaf } from "obsidian";
import { createRef, StrictMode } from "react";
import { createRoot, Root } from "react-dom/client";
import OcrExtractorPlugin from "../../../main";
import { PLUGIN_ICON } from "../actions";
import { ReportStore } from "../../reporting/report-store";
import { t } from "../../i18n";
import { ReportHeaderHandle } from "./header/report-header";
import { ReportApp } from "./report-app";
import "./report-view.css";

export const REPORT_VIEW_TYPE = "ocr-extractor-report";

export class ReportView extends ItemView {
  override navigation = false;
  private root: Root | null = null;
  private readonly headerRef = createRef<ReportHeaderHandle>();

  constructor(
    leaf: WorkspaceLeaf,
    private readonly store: ReportStore,
  ) {
    super(leaf);
  }

  getViewType() {
    return REPORT_VIEW_TYPE;
  }

  getDisplayText() {
    return t("report.title");
  }

  override getIcon() {
    return PLUGIN_ICON;
  }

  override async onOpen() {
    this.contentEl.addClass("ocr-extractor-report-view");
    this.root = createRoot(this.contentEl);
    this.root.render(
      <StrictMode>
        <ReportApp
          store={this.store}
          app={this.app}
          headerRef={this.headerRef}
        />
      </StrictMode>,
    );
  }

  override onPaneMenu(menu: Menu, source: string) {
    super.onPaneMenu(menu, source);
    if (source === "more-options") {
      this.headerRef.current?.addMenuItems(menu);
    }
  }

  override async onClose() {
    this.root?.unmount();
    this.root = null;
  }
}

export function registerReportView(plugin: OcrExtractorPlugin) {
  plugin.registerView(
    REPORT_VIEW_TYPE,
    (leaf) => new ReportView(leaf, plugin.reportStore),
  );
}

export async function showReportView(app: App) {
  const { workspace } = app;

  let leaf: WorkspaceLeaf | null =
    workspace.getLeavesOfType(REPORT_VIEW_TYPE)[0] ?? null;
  if (!leaf) {
    leaf = workspace.getRightLeaf(false) ?? workspace.getLeaf(true);
    await leaf.setViewState({ type: REPORT_VIEW_TYPE, active: true });
  }

  await workspace.revealLeaf(leaf);
}

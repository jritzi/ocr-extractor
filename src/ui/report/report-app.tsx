import { App } from "obsidian";
import { Ref, useSyncExternalStore } from "react";
import { ReportStore } from "../../reporting/report-store";
import { ReportHeaderHandle } from "./header/report-header";
import { ReportContent } from "./report-content";

interface ReportAppProps {
  store: ReportStore;
  app: App;
  headerRef: Ref<ReportHeaderHandle>;
}

export function ReportApp({ store, app, headerRef }: ReportAppProps) {
  const report = useSyncExternalStore(store.subscribe, () => store.getReport());

  // Keyed by run time, so each run resets filter, collapse, etc. state
  return (
    <ReportContent
      key={report?.startedAt}
      report={report}
      app={app}
      headerRef={headerRef}
    />
  );
}

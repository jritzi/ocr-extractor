import type { SettingGroupItem } from "obsidian";
import type OcrExtractorPlugin from "../../main";
import type { PluginSettings } from "../settings";
import {
  AttachmentFailedError,
  AttachmentSkippedError,
  FatalError,
} from "./ocr-engine";
import { describeReason } from "../result-reason";
import { logError, logWarning } from "../utils/logging";
import { showNotice } from "../utils/notice";
import { t } from "../i18n";

export type EngineSettingItem = SettingGroupItem<keyof PluginSettings>;

export abstract class OcrEngineSettings {
  constructor(protected readonly plugin: OcrExtractorPlugin) {}

  protected showTestError(error: unknown) {
    this.showEngineError(error, "Test failed", "testFailed");
  }

  protected showEngineError(
    error: unknown,
    label: string,
    noticeKey: "testFailed" | "modelListLoadFailed",
  ) {
    let message: string | undefined;

    if (error instanceof FatalError) {
      logWarning(`${label}: ${error.message}`, error.cause);
      message = error.message;
    } else if (
      error instanceof AttachmentSkippedError ||
      error instanceof AttachmentFailedError
    ) {
      // A skipped test is a failure too, since the test image has text
      logWarning(`${label}: ${error.message}`);
      message = describeReason(error.reason);
    } else {
      logError(`${label} with an unexpected error`, error);
    }

    showNotice(
      message
        ? t(`notices.${noticeKey}`, { message })
        : t(`notices.${noticeKey}Unexpected`),
      { variant: "error" },
    );
  }

  abstract getSettingItems(): EngineSettingItem[];
}

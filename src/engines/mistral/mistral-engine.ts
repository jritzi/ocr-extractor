import { MistralCore } from "@mistralai/mistralai/core";
import { ocrProcess } from "@mistralai/mistralai/funcs/ocrProcess";
import {
  ConnectionError,
  RequestTimeoutError,
  UnexpectedClientError,
} from "@mistralai/mistralai/models/errors/httpclienterrors";
import { MistralError } from "@mistralai/mistralai/models/errors/mistralerror";
import {
  AttachmentFailedError,
  AttachmentSkippedError,
  type ExtractPagesOptions,
  FatalError,
  OcrEngine,
} from "../ocr-engine";
import { throwIfFatalHttpStatus } from "../http-error";
import type OcrExtractorPlugin from "../../../main";
import { MistralSettings } from "./mistral-settings";
import { toDataUrl } from "../../utils/encoding";
import { getSecret } from "../../utils/secret";
import { t } from "../../i18n";

const REQUEST_TIMEOUT = 300_000; // 5 minutes

const BACKOFF = {
  initialInterval: 500,
  maxInterval: 10000,
  exponent: 1.5,
  maxElapsedTime: 10000,
};

export class MistralEngine extends OcrEngine {
  static getLabel() {
    return t("engines.mistralOcr");
  }

  static getSettings(plugin: OcrExtractorPlugin) {
    return new MistralSettings(plugin);
  }

  protected isMimeTypeSupported(mimeType: string) {
    return mimeType !== "application/xml";
  }

  protected async extractPages(
    data: Uint8Array,
    { mimeType, signal }: ExtractPagesOptions,
  ) {
    const apiKey = getSecret(this.secretStorage, this.settings.mistralSecret);
    if (!apiKey) throw new FatalError(t("errors.unauthorized"));
    const mistral = new MistralCore({ apiKey });

    const isImage = mimeType.startsWith("image/");
    const url = toDataUrl(data, mimeType);

    const document = isImage
      ? ({ type: "image_url", imageUrl: url } as const)
      : ({ type: "document_url", documentUrl: url } as const);

    const controller = new AbortController();
    const abortRequest = () => controller.abort(signal.reason);
    signal.addEventListener("abort", abortRequest, { once: true });
    if (signal.aborted) abortRequest();
    const timeout = window.setTimeout(() => {
      // Matches the `AbortSignal.timeout()` exception
      controller.abort(new DOMException("Timed out", "TimeoutError"));
    }, REQUEST_TIMEOUT);

    try {
      const result = await ocrProcess(
        mistral,
        {
          model: "mistral-ocr-latest",
          document,
          // Do not extract images
          imageLimit: 0,
          imageMinSize: 0,
          includeImageBase64: false,
        },
        {
          signal: controller.signal,
          retries: { strategy: "backoff", backoff: BACKOFF },
        },
      );

      if (!result.ok) throw result.error;
      return result.value.pages.map((page) => page.markdown);
    } catch (error) {
      if (signal.aborted) throw error;

      if (error instanceof MistralError) {
        if (error.statusCode === 400 || error.statusCode === 422) {
          // These could be one of several skip or fail reasons, but since
          // Mistral doesn't easily distinguish between them, choose skip
          throw new AttachmentSkippedError(
            "unsupportedByEngine",
            `HTTP ${error.statusCode}: ${error.message}`,
          );
        }

        throwIfFatalHttpStatus(error.statusCode, error);

        throw new AttachmentFailedError(
          "rejectedByEngine",
          `HTTP ${error.statusCode}: ${error.message}`,
        );
      }

      if (error instanceof RequestTimeoutError) {
        throw new AttachmentFailedError("requestTimeout");
      }

      if (
        error instanceof ConnectionError ||
        error instanceof UnexpectedClientError
      ) {
        throw new FatalError(t("errors.connectionFailed"), { cause: error });
      }

      throw error;
    } finally {
      window.clearTimeout(timeout);
      signal.removeEventListener("abort", abortRequest);
    }
  }
}

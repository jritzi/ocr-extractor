// Use legacy build to support older Chrome/Electron versions
import {
  getDocument,
  GlobalWorkerOptions,
  PasswordException,
  type PDFPageProxy,
} from "pdfjs-dist/legacy/build/pdf.mjs";
import type { TextItem } from "pdfjs-dist/types/src/display/api";
import pdfjsWorker from "pdfjs-dist/legacy/build/pdf.worker.min.mjs";
import jbig2Decoder from "pdfjs-dist/wasm/jbig2.wasm";
import openJpegDecoder from "pdfjs-dist/wasm/openjpeg.wasm";
import { canvasToPng } from "./image";

GlobalWorkerOptions.workerSrc = URL.createObjectURL(
  new Blob([pdfjsWorker], { type: "application/javascript" }),
);

// Without these, images in some formats are missing from rendered pages
const IMAGE_DECODERS = new Map([
  ["jbig2.wasm", jbig2Decoder], // Also decodes CCITT
  ["openjpeg.wasm", openJpegDecoder],
]);

export class PdfReadError extends Error {}
export class PasswordProtectedPdfError extends PdfReadError {}

export function isPdf(mimeType: string) {
  return mimeType === "application/pdf";
}

/**
 * Return text from a PDF's text layer as an array of one string per page.
 */
export async function getPdfTextContent(data: Uint8Array, signal: AbortSignal) {
  return mapPdfPages(data, signal, async (page) => {
    const textContent = await page.getTextContent();
    return textContent.items
      .filter((item): item is TextItem => "str" in item)
      .map((item) => item.str + (item.hasEOL ? "\n" : ""))
      .join("");
  });
}

/**
 * Render each PDF page to a PNG, scaling so the longest side fits within
 * `maxDimension`.
 */
export async function convertPdfToImages(
  data: Uint8Array,
  maxDimension: number,
  signal: AbortSignal,
) {
  return mapPdfPages(data, signal, async (pdfPage) => {
    const baseViewport = pdfPage.getViewport({ scale: 1 });
    const longestBaseSide = Math.max(baseViewport.width, baseViewport.height);
    const scale = maxDimension / longestBaseSide;
    const viewport = pdfPage.getViewport({ scale });

    const canvas = createEl("canvas");
    try {
      const canvasContext = canvas.getContext("2d")!;
      canvas.width = viewport.width;
      canvas.height = viewport.height;
      await pdfPage.render({ canvasContext, viewport, canvas }).promise;
      return await canvasToPng(canvas);
    } finally {
      canvas.width = 0; // free the pixel buffer
    }
  });
}

/**
 * Run `callback` on each page and return the collected results (stopping
 * early if `signal` is aborted). Any failure is wrapped in a `PdfReadError`.
 */
async function mapPdfPages<T>(
  data: Uint8Array,
  signal: AbortSignal,
  callback: (page: PDFPageProxy) => Promise<T>,
) {
  // Character maps and image decoders that PDF.js needed but couldn't load
  const missingPdfJsFiles = new Set<string>();

  try {
    const loadingTask = getDocument({
      // Copy data before passing to pdfjs (it detaches the original, preventing
      // the caller from using `data` later)
      data: new Uint8Array(data),
      useWorkerFetch: false,
      disableAutoFetch: true,
      BinaryDataFactory: createDataFactory(missingPdfJsFiles),
    });

    try {
      const pdf = await loadingTask.promise;
      const results: T[] = [];

      for (let pageNum = 1; pageNum <= pdf.numPages; pageNum++) {
        if (signal.aborted) break;

        const pdfPage = await pdf.getPage(pageNum);

        try {
          results.push(await callback(pdfPage));

          // Throw so the PDF is reported as failed (PDF.js only logs a warning)
          if (missingPdfJsFiles.size > 0) {
            throw new Error(
              `Could not load PDF.js files: ${[...missingPdfJsFiles].join(", ")}`,
            );
          }
        } finally {
          pdfPage.cleanup();
        }
      }

      return results;
    } finally {
      await loadingTask.destroy();
    }
  } catch (error) {
    const message = String(error);
    if (error instanceof PasswordException) {
      throw new PasswordProtectedPdfError(message, { cause: error });
    }
    throw new PdfReadError(message, { cause: error });
  }
}

function createDataFactory(missingPdfJsFiles: Set<string>) {
  return class {
    async fetch({ kind, filename }: { kind: string; filename: string }) {
      try {
        return await loadPdfJsFile(kind, filename);
      } catch (error) {
        // Standard fonts are optional (system fonts are used instead)
        if (kind !== "standardFontDataUrl") {
          missingPdfJsFiles.add(filename);
        }
        throw error;
      }
    }
  };
}

async function loadPdfJsFile(kind: string, filename: string) {
  // Needed to read some Chinese, Japanese, and Korean PDFs
  if (kind === "cMapUrl") return fetchCharacterMap(filename);

  const data = IMAGE_DECODERS.get(filename);
  if (!data) throw new Error(`${filename} is not bundled`);
  return data;
}

/**
 * Load a character map from Obsidian's PDF.js (they are too large to bundle)
 */
async function fetchCharacterMap(filename: string) {
  const response = await window.fetch(`/lib/pdfjs/cmaps/${filename}`);
  if (!response.ok) throw new Error(`${filename} not found in Obsidian`);
  return new Uint8Array(await response.arrayBuffer());
}

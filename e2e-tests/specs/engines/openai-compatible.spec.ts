import { expect, test } from "../../fixtures";
import {
  expectHttpRequest,
  expectOpenHttpRequests,
  mockHttp,
} from "../../helpers/http";
import {
  OPENAI_COMPATIBLE_URL,
  openAiCompatibleSuccessResponse,
} from "../../helpers/openai-compatible";
import { openNote, seedNote } from "../../helpers/obsidian";
import {
  cancelExtraction,
  expectCallout,
  expectNoCallout,
  expectNotice,
  extractActiveNote,
} from "../../helpers/plugin";

const CUSTOM_PROMPT = "Return plain text only, no markdown.";

test.use({
  settings: {
    ocrEngine: "openAiCompatible",
    openAiCompatibleBaseUrl: "https://openai-compatible.test/v1",
    openAiCompatibleModel: "test-model",
    openAiCompatiblePrompt: CUSTOM_PROMPT,
  },
});

test("PDF extraction (sent as PNG images)", async ({ page }) => {
  mockHttp(
    page,
    "POST",
    OPENAI_COMPATIBLE_URL,
    200,
    openAiCompatibleSuccessResponse("Extracted text"),
  );

  await seedNote(page, "Note", { content: "![[attachments/sample.pdf]]" });
  await openNote(page, "Note");
  await extractActiveNote(page);

  await expectHttpRequest(page, "POST", OPENAI_COMPATIBLE_URL, {
    model: "test-model",
    temperature: 0,
    max_tokens: 16384,
    max_completion_tokens: 16384,
    messages: [
      {
        role: "user",
        content: [
          { type: "text", text: CUSTOM_PROMPT },
          {
            type: "image_url",
            image_url: {
              url: expect.stringMatching(/^data:image\/png;base64,/),
              detail: "high",
            },
          },
        ],
      },
    ],
  });

  await expectCallout(page, "Extracted text");
});

test("scanned PDF with JBIG2, CCITT, and JPEG 2000 images", async ({
  page,
}) => {
  mockHttp(
    page,
    "POST",
    OPENAI_COMPATIBLE_URL,
    200,
    openAiCompatibleSuccessResponse("Extracted text"),
  );

  await seedNote(page, "Note", { content: "![[attachments/scanned.pdf]]" });
  await openNote(page, "Note");
  await extractActiveNote(page);

  await expectCallout(page, /Extracted text/);
});

test("WebP attachment re-encoded as PNG", async ({ page }) => {
  mockHttp(
    page,
    "POST",
    OPENAI_COMPATIBLE_URL,
    200,
    openAiCompatibleSuccessResponse("Extracted text"),
  );

  await seedNote(page, "Note", { content: "![[attachments/sample.webp]]" });
  await openNote(page, "Note");
  await extractActiveNote(page);

  await expectHttpRequest(page, "POST", OPENAI_COMPATIBLE_URL, {
    messages: [
      expect.objectContaining({
        content: expect.arrayContaining([
          expect.objectContaining({
            type: "image_url",
            image_url: expect.objectContaining({
              url: expect.stringMatching(/^data:image\/png;base64,/),
            }),
          }),
        ]),
      }),
    ],
  });

  await expectCallout(page, "Extracted text");
});

test("extraction from a server without CORS headers", async ({ page }) => {
  mockHttp(
    page,
    "POST",
    OPENAI_COMPATIBLE_URL,
    200,
    openAiCompatibleSuccessResponse("Extracted text"),
    { cors: false },
  );

  await seedNote(page, "Note", { content: "![[attachments/sample.png]]" });
  await openNote(page, "Note");
  await extractActiveNote(page);

  await expectCallout(page, "Extracted text");
});

test("connection closed on cancellation", async ({ page }) => {
  mockHttp(page, "POST", OPENAI_COMPATIBLE_URL, 200, {}, { hold: true });

  await seedNote(page, "Note", { content: "![[attachments/sample.png]]" });
  await openNote(page, "Note");
  await extractActiveNote(page);
  await expectOpenHttpRequests(page, "POST", OPENAI_COMPATIBLE_URL, 1);

  await cancelExtraction(page);

  await expectNotice(page, "Canceled text extraction");
  await expectOpenHttpRequests(page, "POST", OPENAI_COMPATIBLE_URL, 0);
});

test("failed attachment on 400", async ({ page }) => {
  mockHttp(page, "POST", OPENAI_COMPATIBLE_URL, 400, {});

  await seedNote(page, "Note", { content: "![[attachments/sample.png]]" });
  await openNote(page, "Note");
  await extractActiveNote(page);

  await expectNotice(page, [
    "Text extraction complete",
    "Failed: sample.png (rejected by the OCR engine)",
  ]);
  await expectNoCallout(page);
});

test("unauthorized error on 401", async ({ page }) => {
  mockHttp(page, "POST", OPENAI_COMPATIBLE_URL, 401, {});

  await seedNote(page, "Note", { content: "![[attachments/sample.png]]" });
  await openNote(page, "Note");
  await extractActiveNote(page);

  await expectNotice(page, "Unauthorized. Check your API key.");
  await expectNoCallout(page);
});

test("code fence wrapping the whole response", async ({ page }) => {
  mockHttp(
    page,
    "POST",
    OPENAI_COMPATIBLE_URL,
    200,
    openAiCompatibleSuccessResponse("```markdown\n# Heading\n\nBody\n```"),
  );

  await seedNote(page, "Note", { content: "![[attachments/sample.png]]" });
  await openNote(page, "Note");
  await extractActiveNote(page);

  // No literal "# Heading" in code block
  await expectCallout(page, "Heading\nBody");
});

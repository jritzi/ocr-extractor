import { MOCK_OCR_OUTPUT, test } from "../fixtures";
import { openNote, seedNote } from "../helpers/obsidian";
import { expectCallout, extractActiveNote } from "../helpers/plugin";

test("setting off by default (OCR used even when PDF has embedded text)", async ({
  page,
}) => {
  await seedNote(page, "Note", { content: "![[attachments/sample.pdf]]" });
  await openNote(page, "Note");
  await extractActiveNote(page);

  await expectCallout(page, MOCK_OCR_OUTPUT);
});

test.describe("with the setting enabled", () => {
  test.use({ settings: { preferEmbeddedText: true } });

  test("using embedded text from PDF when available", async ({ page }) => {
    await seedNote(page, "Note", { content: "![[attachments/sample.pdf]]" });
    await openNote(page, "Note");
    await extractActiveNote(page);

    await expectCallout(page, /Sample PDF/);
  });

  test("Chinese PDF that needs a character map", async ({ page }) => {
    await seedNote(page, "Note", { content: "![[attachments/chinese.pdf]]" });
    await openNote(page, "Note");
    await extractActiveNote(page);

    await expectCallout(page, /中文文本/);
  });

  test("falling back to OCR when PDF has no embedded text", async ({
    page,
  }) => {
    await seedNote(page, "Note", { content: "![[attachments/no_text.pdf]]" });
    await openNote(page, "Note");
    await extractActiveNote(page);

    await expectCallout(page, MOCK_OCR_OUTPUT);
  });
});

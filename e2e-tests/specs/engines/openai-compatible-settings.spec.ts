import { expect, test } from "../../fixtures";
import { mockHttp } from "../../helpers/http";
import {
  OPENAI_COMPATIBLE_URL,
  openAiCompatibleSuccessResponse,
} from "../../helpers/openai-compatible";
import { expectNotice } from "../../helpers/plugin";
import {
  openPluginSettings,
  settingDropdown,
  settingItem,
} from "../../helpers/settings";

const MODELS_URL = "https://openai-compatible.test/v1/models";

function modelsResponse(ids: string[]) {
  return { object: "list", data: ids.map((id) => ({ id, object: "model" })) };
}

test.use({
  settings: {
    ocrEngine: "openAiCompatible",
    openAiCompatibleBaseUrl: "https://openai-compatible.test/v1",
    openAiCompatibleModel: "model-2",
  },
});

test("model dropdown", async ({ page }) => {
  mockHttp(
    page,
    "GET",
    MODELS_URL,
    200,
    modelsResponse(["model-1", "model-2"]),
  );

  await openPluginSettings(page);

  const dropdown = settingDropdown(page, "Model");
  await expect(dropdown.locator("option")).toHaveText([
    "None",
    "model-1",
    "model-2",
  ]);
  await expect(dropdown).toHaveValue("model-2");
});

test("model dropdown from a server without CORS headers", async ({ page }) => {
  mockHttp(page, "GET", MODELS_URL, 200, modelsResponse(["model-1"]), {
    cors: false,
  });

  await openPluginSettings(page);

  await expect(settingDropdown(page, "Model").locator("option")).toHaveText([
    "None",
    "model-2 (not found)",
    "model-1",
  ]);
});

test("unauthorized error when refreshing the model list", async ({ page }) => {
  mockHttp(page, "GET", MODELS_URL, 401, {});

  await openPluginSettings(page);

  await settingItem(page, "Model")
    .getByRole("button", { name: "Refresh model list" })
    .click();

  await expectNotice(
    page,
    "Couldn't load models: Unauthorized. Check your API key.",
  );
});

test("test button", async ({ page }) => {
  mockHttp(page, "GET", MODELS_URL, 200, modelsResponse(["model-2"]));
  mockHttp(
    page,
    "POST",
    OPENAI_COMPATIBLE_URL,
    200,
    openAiCompatibleSuccessResponse("OCR test"),
  );

  await openPluginSettings(page);

  await settingItem(page, "Model")
    .getByRole("button", { name: "Test" })
    .click();

  await expectNotice(page, "Test succeeded");
});

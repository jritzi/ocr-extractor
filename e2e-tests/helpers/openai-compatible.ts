export const OPENAI_COMPATIBLE_URL =
  "https://openai-compatible.test/v1/chat/completions";

export function openAiCompatibleSuccessResponse(text: string) {
  return {
    choices: [{ message: { role: "assistant", content: text } }],
  };
}

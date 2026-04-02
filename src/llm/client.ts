import { err, ok, type Result } from "neverthrow";
import OpenAI from "openai";
import pino from "pino";
import type { LlmConfig } from "../types/index.ts";

const logger = pino({ name: "llm-client" });

export interface LlmClient {
  chat: (
    systemPrompt: string,
    userMessage: string,
  ) => Promise<Result<string, string>>;
  chatStream: (
    systemPrompt: string,
    userMessage: string,
    onChunk: (chunk: string) => void,
  ) => Promise<Result<string, string>>;
}

export function createLlmClient(config: LlmConfig): LlmClient {
  const openai = new OpenAI({
    baseURL: config.endpoint,
    apiKey: "ollama",
  });

  return {
    async chat(systemPrompt, userMessage) {
      try {
        logger.debug({ model: config.model }, "LLM呼び出し開始");

        const response = await openai.chat.completions.create({
          model: config.model,
          temperature: config.temperature,
          max_tokens: config.max_tokens,
          messages: [
            { role: "system", content: systemPrompt },
            { role: "user", content: userMessage },
          ],
        });

        const content = response.choices[0]?.message?.content;
        if (!content) {
          return err("LLMからの応答が空です");
        }

        logger.debug(
          { tokens: response.usage?.total_tokens },
          "LLM呼び出し完了",
        );
        return ok(content);
      } catch (error) {
        const message = error instanceof Error ? error.message : String(error);
        logger.error({ error: message }, "LLM呼び出しエラー");
        return err(`LLMエラー: ${message}`);
      }
    },

    async chatStream(systemPrompt, userMessage, onChunk) {
      try {
        logger.debug({ model: config.model }, "LLMストリーミング開始");

        const stream = await openai.chat.completions.create({
          model: config.model,
          temperature: config.temperature,
          max_tokens: config.max_tokens,
          stream: true,
          messages: [
            { role: "system", content: systemPrompt },
            { role: "user", content: userMessage },
          ],
        });

        let fullContent = "";
        for await (const chunk of stream) {
          const delta = chunk.choices[0]?.delta?.content ?? "";
          if (delta) {
            fullContent += delta;
            onChunk(delta);
          }
        }

        if (!fullContent) {
          return err("LLMからの応答が空です");
        }

        logger.debug("LLMストリーミング完了");
        return ok(fullContent);
      } catch (error) {
        const message = error instanceof Error ? error.message : String(error);
        logger.error({ error: message }, "LLMストリーミングエラー");
        return err(`LLMストリーミングエラー: ${message}`);
      }
    },
  };
}

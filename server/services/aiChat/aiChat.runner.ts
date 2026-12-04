import OpenAI from "openai";
import type { ChatCompletionMessageParam, ChatCompletionTool } from "openai/resources/chat/completions";
import { AppError } from "@/utils/ErrorHandlers/app.error.js";

const ai = new OpenAI({
	apiKey: process.env.GROQ_API_KEY,
	baseURL: process.env.AI_API_URL || "https://api.groq.com/openai/v1",
});

const MODEL = "openai/gpt-oss-120b";
//// another free model - openai/gpt-oss-120b    openai/gpt-oss-20b

export async function runAiToolLoop<TContext>(
	history: ChatCompletionMessageParam[],
	tools: ChatCompletionTool[],
	executeToolCall: (name: string, rawArgs: string | undefined, context: TContext) => Promise<string>,
	context: TContext
): Promise<string> {
	let response = await ai.chat.completions.create({
		model: MODEL,
		messages: history,
		tools,
		tool_choice: "auto",
	});

	let assistantMessage = response.choices[0]?.message;
	if (!assistantMessage) {
		throw new AppError("No response received from AI provider", 404);
	}

	history.push(assistantMessage);

	while (assistantMessage.tool_calls && assistantMessage.tool_calls.length > 0) {
		for (const toolCall of assistantMessage.tool_calls) {
			if (toolCall.type !== "function") {
				continue;
			}

			const toolResult = await executeToolCall(
				toolCall.function.name,
				toolCall.function.arguments,
				context
			);

			history.push({
				role: "tool",
				tool_call_id: toolCall.id,
				content: toolResult,
			});
		}

		response = await ai.chat.completions.create({
			model: MODEL,
			messages: history,
			tools,
		});

		assistantMessage = response.choices[0]?.message;
		if (!assistantMessage) {
			throw new AppError("No follow-up response received from AI provider", 404);
		}

		history.push(assistantMessage);
	}

	return assistantMessage.content ?? "";
}
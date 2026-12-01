import OpenAI from "openai";
import { aiHelpers } from "@/services/ai/aichat.helper.js";
import { executeToolCall, toolDefinitions } from "@/services/ai/aichat.tools.js";

const ai = new OpenAI({
	apiKey: process.env.GROQ_API_KEY,
	baseURL: process.env.AI_API_URL || "https://groq.com",
});

const MODEL = "openai/gpt-oss-120b";

export const aiChatService = {
	sendMessage: async (userId: string, content: string): Promise<string> => {
		const history = aiHelpers.getOrCreateSession(userId);
		history.push({ role: "user", content });

		let response = await ai.chat.completions.create({
			model: MODEL,
			messages: history,
			tools: toolDefinitions,
			tool_choice: "auto",
		});

		let assistantMessage = response.choices[0]?.message;
		if (!assistantMessage) {
			throw new Error("No response received from AI provider");
		}

		history.push(assistantMessage);

		while (assistantMessage.tool_calls && assistantMessage.tool_calls.length > 0) {
			for (const toolCall of assistantMessage.tool_calls) {
				if (toolCall.type !== "function") continue;

				const toolResult = await executeToolCall(
					toolCall.function.name,
					toolCall.function.arguments,
					{ userId }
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
				tools: toolDefinitions,
			});

			assistantMessage = response.choices[0]?.message;
			if (!assistantMessage) {
				throw new Error("No follow-up response received from AI provider");
			}

			history.push(assistantMessage);
		}

		return assistantMessage.content ?? "";
	},

	resetChat: (userId: string): void => {
		aiHelpers.clearSession(userId);
	},
};
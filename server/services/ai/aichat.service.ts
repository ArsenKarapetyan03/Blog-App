import OpenAI from "openai";
import { aiHelpers } from "@/services/ai/aichat.helper.js";
import { executeToolCall, toolDefinitions } from "@/services/ai/aichat.tools.js";
import { AppError } from "@/utils/ErrorHandlers/app.error.js";
import type { CartItem, ToolContext } from "@/services/ai/aichat.types.js";

const ai = new OpenAI({
	apiKey: process.env.GROQ_API_KEY,
	baseURL: process.env.AI_API_URL || "https://api.groq.com/openai/v1",
});

const MODEL = "openai/gpt-oss-120b";

export const aiChatService = {
	getMessages: async (userId: number) => {
		const history = aiHelpers.getOrCreateSession(userId);

		return history
			.filter((msg) =>
				(msg.role === "user" || msg.role === "assistant") &&
				typeof msg.content === "string" &&
				msg.content.trim().length > 0
			)
			.map((msg) => ({
				role: msg.role,
				content: msg.content,
			}));
	},

	sendMessage: async (userId: number, content: string, cartItems: CartItem[]) => {
		const history = aiHelpers.getOrCreateSession(userId);
		history.push({ role: "user", content });

		const context: ToolContext = {
			userId,
			cartItems,
			cartActions: [],
		};

		let response = await ai.chat.completions.create({
			model: MODEL,
			messages: history,
			tools: toolDefinitions,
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
				tools: toolDefinitions,
			});

			assistantMessage = response.choices[0]?.message;
			if (!assistantMessage) {
				throw new AppError("No follow-up response received from AI provider", 404);
			}

			history.push(assistantMessage);
		}

		return {
			reply: assistantMessage.content ?? "",
			cartActions: context.cartActions ?? [],
			checkoutUrl: context.checkoutUrl,
		};
	},

	resetChat: (userId: number): void => {
		aiHelpers.clearSession(userId);
	},
};
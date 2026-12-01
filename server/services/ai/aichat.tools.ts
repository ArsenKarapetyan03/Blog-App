import { type ChatCompletionTool } from "openai/resources/chat/completions";
import { aiHelpers } from "./aichat.helper.js";
import { productService } from "@/services/product.service.js";
import type { SearchProductsArgs, ToolContext, ToolHandler } from "./aichat.types.js";

export const toolDefinitions: ChatCompletionTool[] = [
	{
		type: "function",
		function: {
			name: "searchProducts",
			description: "Search active marketplace products by keyword",
			parameters: {
				type: "object",
				properties: {
					query: {
						type: "string",
						description: "Product name or keyword (pass empty string to list recent products)",
					},
					limit: {
						type: "number",
						description: "Max number of items to return (default 5, max 10)",
					},
				},
				required: ["query"],
			},
		},
	},
];

const toolHandlers: Record<string, ToolHandler<any>> = {
	searchProducts: async (args: SearchProductsArgs) => {
		const searchString = String(args.query ?? "").trim();
		const limit = Math.min(Math.max(Number(args.limit) || 5, 1), 10);

		const result = await productService.getAllProducts({
			searchString,
			limit,
			offset: 0,
		});

		return JSON.stringify({
			totalFound: result.count,
			products: aiHelpers.formatProductsForAI(result.products),
		});
	},
};

export async function executeToolCall(
	name: string,
	rawArgs: string | undefined,
	context: ToolContext
): Promise<string> {
	const handler = toolHandlers[name];
	if (!handler) {
		return JSON.stringify({ error: `Tool '${name}' is not supported.` });
	}

	try {
		const parsedArgs = rawArgs ? JSON.parse(rawArgs) : {};
		return await handler(parsedArgs, context);
	} catch (error) {
		const message = error instanceof Error ? error.message : "Tool execution failed";
		return JSON.stringify({ error: message });
	}
}
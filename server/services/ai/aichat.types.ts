export interface ToolContext {
	userId: string;
}

export interface SearchProductsArgs {
	query?: string;
	limit?: number;
}

export type ToolHandler<TArgs = Record<string, unknown>> = (
	args: TArgs,
	context: ToolContext
) => Promise<string>;

import type { Request, Response } from "express";
import { AppError } from "@/utils/ErrorHandlers/app.error.js";
import { productService, type UpdateProductParams } from "@/services/product.service.js";
import { getPaginationDirectives } from "@/utils/getPaginationDirective.js";
import type { RecurringAmounts } from "@/services/stripe/stripe.service.js";

const VALID_INTERVALS = ["day", "week", "month", "year"] as const;

export const getAllProducts = async (req: Request, res: Response) => {
	const { limit, offset } = getPaginationDirectives(req.query);
	const searchString = String(req.query.query ?? "").trim();

	const result = await productService.getAllProducts({ searchString, limit, offset });

	const responseData = {
		products: result.products,
		totalPages: Math.ceil(result.count / limit || 1),
	};

	return res.status(200).json({ success: true, data: responseData });
};

export const getProductById = async (req: Request, res: Response) => {
	const productId = Number(req.params.id);

	if (isNaN(productId)) {
		throw new AppError("Invalid product ID", 400);
	}

	const product = await productService.getProductById(productId);

	return res.status(200).json({ success: true, data: product });
};

export const getMyProducts = async (req: Request, res: Response) => {
	const userId = res.locals.user!.id;
	const { limit, offset } = getPaginationDirectives(req.query);
	const searchString = String(req.query.query ?? "").trim();

	const result = await productService.getUserProducts({
		userId,
		limit,
		offset,
		searchString,
	});

	const responseData = {
		products: result.products,
		totalPages: Math.ceil(result.count / limit || 1),
	};

	return res.status(200).json({ success: true, data: responseData });
};

export const createProduct = async (req: Request, res: Response) => {
	if (!req.body) {
		throw new AppError("Invalid request body", 400);
	}

	const userId = res.locals.user!.id;
	const {
		name,
		description,
		unitAmount,
		currency = "usd",
		allowRecurring = false,
		recurringAmounts,
	} = req.body;

	const parsedAmount = Number(unitAmount);
	if (
		!name ||
		typeof name !== "string" ||
		!name.trim() ||
		!Number.isInteger(parsedAmount) ||
		parsedAmount <= 0
	) {
		throw new AppError(
			"Valid name and positive integer unitAmount (in cents) are required",
			400
		);
	}

	if (typeof allowRecurring !== "boolean") {
		throw new AppError("allowRecurring must be a boolean", 400);
	}

	let validatedRecurringAmounts: RecurringAmounts | undefined;

	if (allowRecurring && recurringAmounts !== undefined) {
		if (typeof recurringAmounts !== "object" || recurringAmounts === null) {
			throw new AppError("recurringAmounts must be an object", 400);
		}

		validatedRecurringAmounts = {};

		for (const interval of VALID_INTERVALS) {
			const rawVal = recurringAmounts[interval];
			if (rawVal !== undefined && rawVal !== null) {
				const parsedIntervalAmount = Number(rawVal);
				if (!Number.isInteger(parsedIntervalAmount) || parsedIntervalAmount <= 0) {
					throw new AppError(
						`recurringAmounts.${interval} must be a positive integer (in cents)`,
						400
					);
				}
				validatedRecurringAmounts[interval] = parsedIntervalAmount;
			}
		}
	}

	const trimmedDescription = typeof description === "string" ? description.trim() : undefined;

	const result = await productService.createProduct({
		userId,
		name: name.trim(),
		...(trimmedDescription !== undefined ? { description: trimmedDescription } : {}),
		unitAmount: parsedAmount,
		currency: String(currency).toLowerCase(),
		allowRecurring,
		...(validatedRecurringAmounts !== undefined
			? { recurringAmounts: validatedRecurringAmounts }
			: {}),
	});

	return res.status(201).json({ success: true, data: result });
};

export const updateProduct = async (req: Request, res: Response) => {
	if (!req.body) {
		throw new AppError("Invalid request body", 400);
	}

	const userId = res.locals.user!.id;
	const productId = Number(req.params.id);

	if (isNaN(productId)) {
		throw new AppError("Invalid product ID", 400);
	}

	const {
		name,
		description,
		unitAmount,
		currency,
		allowRecurring,
		recurringAmounts,
	} = req.body;

	const updateData: UpdateProductParams = { productId, userId };

	if (name !== undefined) {
		if (typeof name !== "string" || name.trim() === "") {
			throw new AppError("Product name must be a non-empty string", 400);
		}
		updateData.name = name.trim();
	}

	if (description !== undefined) {
		if (description !== null && typeof description !== "string") {
			throw new AppError("Description must be a string or null", 400);
		}
		updateData.description = description;
	}

	if (unitAmount !== undefined) {
		const parsedAmount = Number(unitAmount);
		if (!Number.isInteger(parsedAmount) || parsedAmount <= 0) {
			throw new AppError("unitAmount must be a positive integer (in cents)", 400);
		}
		updateData.unitAmount = parsedAmount;
	}

	if (currency !== undefined) {
		if (typeof currency !== "string" || currency.trim() === "") {
			throw new AppError("Currency must be a valid string", 400);
		}
		updateData.currency = currency.trim().toLowerCase();
	}

	if (allowRecurring !== undefined) {
		if (typeof allowRecurring !== "boolean") {
			throw new AppError("allowRecurring must be a boolean", 400);
		}
		updateData.allowRecurring = allowRecurring;
	}

	if (recurringAmounts !== undefined) {
		if (typeof recurringAmounts !== "object" || recurringAmounts === null) {
			throw new AppError("recurringAmounts must be an object", 400);
		}

		const validatedRecurringAmounts: RecurringAmounts = {};

		for (const interval of VALID_INTERVALS) {
			const rawVal = recurringAmounts[interval];

			if (rawVal !== undefined && rawVal !== null) {
				const parsed = Number(rawVal);
				if (!Number.isInteger(parsed) || parsed <= 0) {
					throw new AppError(
						`recurringAmounts.${interval} must be a positive integer (in cents)`,
						400
					);
				}
				validatedRecurringAmounts[interval] = parsed;
			}
		}

		updateData.recurringAmounts = validatedRecurringAmounts;
	}

	const result = await productService.updateProduct(updateData);

	return res.status(200).json({ success: true, data: result });
};

export const archiveProduct = async (req: Request, res: Response) => {
	const userId = res.locals.user!.id;
	const productId = Number(req.params.id);

	if (isNaN(productId)) {
		throw new AppError("Invalid product ID", 400);
	}

	await productService.archiveProduct({
		productId,
		userId,
	});

	return res.status(200).json({ success: true, message: "Product archived successfully" });
};
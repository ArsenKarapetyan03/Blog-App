import type { Request, Response } from "express";
import { AppError } from "@/utils/ErrorHandlers/app.error.js";
import { stripeService, type RecurringAmounts } from "@/services/stripe/stripe.service.js";

interface CheckoutItem {
	priceId: number;
	quantity?: number;
}


export const getSellerBalance = async (req: Request, res: Response) => {
	const userId = res.locals.user!.id;
	const balance = await stripeService.getSellerStripeBalance(userId);

	return res.status(200).json({ success: true, data: balance });
};

export const createSellerOnboardingLink = async (req: Request, res: Response) => {
	const userId = res.locals.user!.id;
	const url = await stripeService.createSellerOnboardingLink(userId);

	return res.status(200).json({ success: true, data: { url } });
};

export const getSellerAccountStatus = async (req: Request, res: Response) => {
	const userId = res.locals.user!.id;
	const status = await stripeService.checkSellerAccountStatus(userId);

	return res.status(200).json({ success: true, data: status });
};

export const createCheckoutSession = async (req: Request, res: Response) => {
	if (!req.body) {
		throw new AppError("Invalid request body", 400);
	}

	const userId = res.locals.user!.id;
	const { items } = req.body as { items?: CheckoutItem[] };

	if (!Array.isArray(items) || items.length === 0) {
		throw new AppError("items must be a non-empty array", 400);
	}

	const validatedItems = items.map((item, index) => {
		if (!item || (typeof item.priceId !== "string" && typeof item.priceId !== "number") || String(item.priceId).trim() === "") {
			throw new AppError(`Valid priceId is required for item at index ${index}`, 400);
		}

		const parsedQuantity = Number(item.quantity ?? 1);
		if (!Number.isInteger(parsedQuantity) || parsedQuantity <= 0) {
			throw new AppError(`Quantity must be a positive integer for item at index ${index}`, 400);
		}

		return {
			priceId: item.priceId,
			quantity: parsedQuantity,
		};
	});

	const url = await stripeService.createCheckoutSession({
		userId,
		items: validatedItems,
	});

	return res.status(200).json({ success: true, url });
};

export const cancelCheckoutSession = async (req: Request, res: Response) => {
	const userId = res.locals.user!.id;
	const orderId = Number(req.body?.orderId);

	if (!req.body) {
		throw new AppError("Invalid request body", 400);
	}

	if (isNaN(orderId)) {
		throw new AppError("Invalid order ID", 400);
	}

	await stripeService.cancelCheckoutSession({
		userId,
		orderId,
	});

	return res.status(200).json({
		success: true,
		message: "Checkout session cancelled successfully",
	});
};

export const handleWebhook = async (req: Request, res: Response) => {
	const signature = req.headers["stripe-signature"];

	if (!signature || typeof signature !== "string") {
		throw new AppError("Missing stripe-signature header", 400);
	}

	const rawBody = (req as any).rawBody;
	if (!rawBody) {
		throw new AppError("Missing raw request body", 400);
	}

	await stripeService.handleWebhookEvent(rawBody, signature);

	return res.status(200).json({ received: true });
};
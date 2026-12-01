import type { Request, Response } from "express";
import { stripeService } from "@/services/stripe/stripe.service.js";

export const getBalance = async (req: Request, res: Response) => {
	const userId = res.locals.user!.id;

	const balance = await stripeService.getSellerStripeBalance(userId);

	return res.status(200).json({	success: true, data: balance	});
};

export const getSellerAccountStatus = async (req: Request, res: Response) => {
	const userId = res.locals.user!.id;

	const status = await stripeService.checkSellerAccountStatus(userId);

	return res.status(200).json({ success: true, data: status	});
}

export const getDashboardLink = async (req: Request, res: Response) => {
	const userId = res.locals.user!.id;

	const link = await stripeService.createLoginLink(userId);

	return res.status(200).json({ success: true, data: link	});
}
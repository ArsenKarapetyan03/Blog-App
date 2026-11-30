import db from "@/models/index.js";
import { AppError } from "@/utils/ErrorHandlers/app.error.js";
import { stripe } from "@/lib/stripe.js";
import { cancelAtPeriodEndSubscription, cancelSubscriptionNow } from "@/controllers/subscription.controller.js";

const findSubscriptionWithSeller = async (userId: number, subscriptionId: number) => {
	return await db.Subscription.findOne({
		where: {
			id: subscriptionId,
			userId,
		},
		include: [
			{
				model: db.Price,
				as: "Price",
				include: [
					{
						model: db.Product,
						as: "Product",
						include: [
							{
								model: db.User,
								as: "Seller",
								attributes: ["id", "stripeAccountId"],
							},
						],
					},
				],
			},
		],
	});
};

export const subscriptionService = {
	getMySubscriptions: async (userId: number) => {
		return await db.Subscription.findAll({
			where: { userId },
			attributes: { exclude: ["priceId", "stripeSubscriptionId", "updatedAt", "createdAt"] },
			include: [
				{
					model: db.Price,
					as: "Price",
					attributes: ["currency", "unitAmount", "interval", "intervalCount"],
					include: [
						{
							model: db.Product,
							as: "Product",
							where: { active: true },
							required: true,
							attributes: ["id", "name", "description"],
						}
					]
				},
			],
			order: [["createdAt", "DESC"]],
		});
	},

	cancelAtPeriodEndSubscription: async (userId: number, subscriptionId: number) => {
		const subscription = await findSubscriptionWithSeller(userId, subscriptionId);

		if (!subscription) {
			throw new AppError("Subscription not found", 404);
		}

		if (subscription.status === "canceled" || subscription.cancelAtPeriodEnd) {
			throw new AppError(
				"Subscription is already canceled or scheduled for cancellation",
				400
			);
		}

		const sellerStripeAccountId = subscription.Price?.Product?.Seller?.stripeAccountId;

		await stripe.subscriptions.update(
			subscription.stripeSubscriptionId,
			{ cancel_at_period_end: true },
			sellerStripeAccountId
				? { stripeAccount: String(sellerStripeAccountId) }
				: undefined
		);

		subscription.cancelAtPeriodEnd = true;
		subscription.canceledAt = new Date();
		await subscription.save();

		return subscription;
	},

	cancelSubscriptionNow: async (userId: number, subscriptionId: number) => {
		const subscription = await findSubscriptionWithSeller(userId, subscriptionId);

		if (!subscription) {
			throw new AppError("Subscription not found", 404);
		}

		if (subscription.status === "canceled") {
			throw new AppError("Subscription is already canceled", 400);
		}

		const sellerStripeAccountId = subscription.Price?.Product?.Seller?.stripeAccountId;

		const stripeSubscription = await stripe.subscriptions.cancel(
			subscription.stripeSubscriptionId,
			{},
			sellerStripeAccountId
				? { stripeAccount: String(sellerStripeAccountId) }
				: undefined
		);

		const now = new Date();
		subscription.status = "canceled";
		subscription.cancelAtPeriodEnd = false;
		subscription.canceledAt = stripeSubscription.canceled_at
			? new Date(stripeSubscription.canceled_at * 1000)
			: now;
		subscription.currentPeriodEnd = now;

		await subscription.save();

		return subscription;
	},
}
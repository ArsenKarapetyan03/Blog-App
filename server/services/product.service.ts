import db, { sequelize } from "@/models/index.js";
import { AppError } from "@/utils/ErrorHandlers/app.error.js";
import { Op, type WhereOptions } from "sequelize";
import type { Product } from "@/models/product.js";
import type { Price, PriceInterval, PriceType } from "@/models/price.js";
import {
	stripeService,
	type RecurringAmounts,
	type RecurringIntervalKey,
} from "@/services/stripe/stripe.service.js";

const RECURRING_INTERVALS: RecurringIntervalKey[] = ["day", "week", "month", "year"];

interface GetProductsParams {
	searchString?: string;
	limit: number;
	offset: number;
}

interface GetUserProductsParams {
	userId: string | number;
	limit?: number;
	offset?: number;
	searchString?: string;
}

export interface CreateProductParams {
	userId: number;
	name: string;
	description?: string;
	unitAmount: number;
	currency: string;
	allowRecurring?: boolean;
	recurringAmounts?: RecurringAmounts;
}

export interface UpdateProductParams {
	productId: number;
	userId: number;
	name?: string;
	description?: string | null;
	unitAmount?: number;
	currency?: string;
	allowRecurring?: boolean;
	recurringAmounts?: RecurringAmounts;
}

export interface ArchiveProductParams {
	productId: number;
	userId: number;
}

export const productService = {
	getAllProducts: async ({ searchString, limit, offset }: GetProductsParams) => {
		const searchWhere = searchString
			? {
				[Op.or]: [
					{ name: { [Op.iLike]: `%${searchString}%` } },
					{ description: { [Op.iLike]: `%${searchString}%` } },
				],
			}
			: {};

		const { rows: products, count } = await db.Product.findAndCountAll({
			where: {
				active: true,
				...searchWhere,
			},
			attributes: { exclude: ["stripeProductId"] },
			include: [
				{
					model: db.Price,
					as: "Prices",
					where: { active: true },
					required: true,
					attributes: ["id", "unitAmount", "currency", "type", "interval", "intervalCount"],
				},
				{
					model: db.User,
					as: "Seller",
					attributes: ["id", "name", "email"],
				},
			],
			limit,
			offset,
			distinct: true,
			order: [["createdAt", "DESC"]],
		});

		return { products, count };
	},

	getProductById: async (productId: number) => {
		const product = await db.Product.findOne({
			where: { id: productId },
			attributes: { exclude: ["stripeProductId", "userId"] },
			include: [
				{
					model: db.Price,
					as: "Prices",
					where: { active: true },
					required: false,
					attributes: { exclude: ["stripePriceId"] },
				},
				{
					model: db.User,
					as: "Seller",
					attributes: ["id", "email", "name"],
				},
			],
		});

		if (!product) {
			throw new AppError("Product not found", 404);
		}

		return product;
	},

	getUserProducts: async ({ userId, limit = 10, offset = 0, searchString }: GetUserProductsParams) => {
		const trimmedSearch = searchString?.trim();

		const whereClause: WhereOptions = {
			userId,
			active: true,
		};

		if (trimmedSearch) {
			const escapedSearch = trimmedSearch.replace(/[\\%_]/g, "\\$&");
			(whereClause as Record<string | symbol, unknown>)[Op.or] = [
				{ name: { [Op.iLike]: `%${escapedSearch}%` } },
				{ description: { [Op.iLike]: `%${escapedSearch}%` } },
			];
		}

		const { rows, count } = await db.Product.findAndCountAll({
			where: whereClause,
			attributes: ["id", "name", "description"],
			include: [
				{
					model: db.Price,
					as: "Prices",
					where: { active: true },
					required: false,
					separate: true,
					attributes: ["id", "unitAmount", "currency"],
				},
				{
					model: db.User,
					as: "Seller",
					attributes: ["id", "name", "email"],
				},
			],
			order: [["createdAt", "DESC"]],
			limit,
			offset,
		});

		return {
			products: rows,
			count,
		};
	},

	createProduct: async (productParams: CreateProductParams): Promise<{ product: Product; prices: Price[] }> => {
		const {
			userId,
			name,
			description,
			unitAmount,
			currency,
			allowRecurring = false,
			recurringAmounts,
		} = productParams;

		const sellerStatus = await stripeService.checkSellerAccountStatus(userId);

		if (!sellerStatus.hasSellerAccount || !sellerStatus.stripeAccountId) {
			throw new AppError("Please connect your Stripe account before creating products.", 400);
		}

		if (!sellerStatus.isOnboardingComplete || !sellerStatus.payoutsEnabled) {
			throw new AppError(
				"Please complete your Stripe account onboarding before creating products.",
				400
			);
		}

		const stripeAccountId = sellerStatus.stripeAccountId;

		const { stripeProduct, oneTimePrice, recurringPrices } = await stripeService.createProductWithPrices({
			stripeAccountId,
			userId,
			name,
			...(description !== undefined ? { description } : {}),
			unitAmount,
			currency,
			allowRecurring,
			...(recurringAmounts !== undefined ? { recurringAmounts } : {}),
		});

		const transaction = await sequelize.transaction();

		try {
			const product = await db.Product.create(
				{
					userId,
					stripeProductId: stripeProduct.id,
					name,
					description: description ?? null,
					active: true,
				},
				{ transaction }
			);

			const pricePayloads = [
				{
					productId: product.id,
					stripePriceId: oneTimePrice.id,
					unitAmount: oneTimePrice.unit_amount!,
					currency: oneTimePrice.currency,
					type: "one_time" as PriceType,
					interval: null,
					intervalCount: null,
					active: true,
				},
				...recurringPrices.map((sp) => ({
					productId: product.id,
					stripePriceId: sp.id,
					unitAmount: sp.unit_amount!,
					currency: sp.currency,
					type: "recurring" as PriceType,
					interval: sp.recurring!.interval as PriceInterval,
					intervalCount: sp.recurring!.interval_count ?? 1,
					active: true,
				})),
			];

			const prices = await db.Price.bulkCreate(pricePayloads, { transaction });
			await transaction.commit();

			return { product, prices };
		} catch (error) {
			await transaction.rollback();

			await stripeService.archiveProductWithPrices({
				stripeAccountId,
				stripeProductId: stripeProduct.id,
				stripePriceIds: [oneTimePrice.id, ...recurringPrices.map((p) => p.id)],
			});

			throw error;
		}
	},

	updateProduct: async (productParams: UpdateProductParams): Promise<{ product: Product; prices: Price[] }> => {
		const {
			productId,
			userId,
			name,
			description,
			unitAmount,
			currency,
			allowRecurring,
			recurringAmounts,
		} = productParams;

		const user = await db.User.findByPk(userId, {
			attributes: ["id", "stripeAccountId"],
		});

		if (!user?.stripeAccountId) {
			throw new AppError("Seller Stripe account not found", 400);
		}

		const product = await db.Product.findOne({
			where: { id: productId, userId },
			include: [
				{
					model: db.Price,
					as: "Prices",
					where: { active: true },
					required: false,
				},
			],
		});

		if (!product) {
			throw new AppError("Product not found", 404);
		}

		if (!product.active) {
			throw new AppError("Cannot update an archived product", 400);
		}

		const activePrices: Price[] = product.Prices || [];
		const currentOneTime = activePrices.find((p) => p.type === "one_time") ?? activePrices[0];
		const currentRecurring = activePrices.filter((p) => p.type === "recurring");

		const currentlyAllowsRecurring = currentRecurring.length > 0;
		const targetAllowRecurring = allowRecurring ?? currentlyAllowsRecurring;
		const targetOneTimeAmount = unitAmount ?? currentOneTime?.unitAmount;
		const targetCurrency = currency ?? currentOneTime?.currency ?? "usd";

		if (!targetOneTimeAmount) {
			throw new AppError("unitAmount is required when updating product pricing", 400);
		}

		const isProductInfoChanged =
			(name !== undefined && name !== product.name) ||
			(description !== undefined && description !== product.description);

		const isOneTimeChanged =
			!currentOneTime ||
			targetOneTimeAmount !== currentOneTime.unitAmount ||
			targetCurrency !== currentOneTime.currency;

		const pricesToArchive: Price[] = [];
		const keptPrices: Price[] = [];
		const newRecurringSpecs: Array<{ interval: RecurringIntervalKey; unitAmount: number; currency: string }> = [];

		if (isOneTimeChanged) {
			if (currentOneTime) pricesToArchive.push(currentOneTime);
		} else if (currentOneTime) {
			keptPrices.push(currentOneTime);
		}

		if (!targetAllowRecurring) {
			pricesToArchive.push(...currentRecurring);
		} else {
			for (const interval of RECURRING_INTERVALS) {
				const existing = currentRecurring.find((p) => p.interval === interval);
				const desiredAmount = recurringAmounts?.[interval] ?? existing?.unitAmount ?? targetOneTimeAmount;

				if (existing && existing.unitAmount === desiredAmount && existing.currency === targetCurrency) {
					keptPrices.push(existing);
				} else {
					if (existing) pricesToArchive.push(existing);
					newRecurringSpecs.push({ interval, unitAmount: desiredAmount, currency: targetCurrency });
				}
			}
		}

		const hasPriceChanges = isOneTimeChanged || newRecurringSpecs.length > 0 || pricesToArchive.length > 0;

		if (!isProductInfoChanged && !hasPriceChanges) {
			return { product, prices: activePrices };
		}

		const {
			createdOneTimePrice,
			createdRecurringPrices,
			allCreatedStripePriceIds,
		} = await stripeService.syncProductUpdates({
			stripeAccountId: user.stripeAccountId,
			stripeProductId: product.stripeProductId,
			...(isProductInfoChanged
				? {
					productUpdates: {
						...(name !== undefined ? { name } : {}),
						...(description !== undefined ? { description: description ?? "" } : {}),
					},
				}
				: {}),
			...(isOneTimeChanged
				? { newOneTimePrice: { unitAmount: targetOneTimeAmount, currency: targetCurrency } }
				: {}),
			newRecurringPrices: newRecurringSpecs,
			stripePriceIdsToArchive: pricesToArchive.map((p) => p.stripePriceId),
		});

		const transaction = await sequelize.transaction();

		try {
			if (isProductInfoChanged) {
				await product.update(
					{
						...(name !== undefined ? { name } : {}),
						...(description !== undefined ? { description } : {}),
					},
					{ transaction }
				);
			}

			if (pricesToArchive.length > 0) {
				await db.Price.update(
					{ active: false },
					{ where: { id: pricesToArchive.map((p) => p.id) }, transaction }
				);
			}

			const newPricePayloads = [
				...(createdOneTimePrice
					? [
						{
							productId: product.id,
							stripePriceId: createdOneTimePrice.id,
							unitAmount: createdOneTimePrice.unit_amount!,
							currency: createdOneTimePrice.currency,
							type: "one_time" as PriceType,
							interval: null,
							intervalCount: null,
							active: true,
						},
					]
					: []),
				...createdRecurringPrices.map((sp) => ({
					productId: product.id,
					stripePriceId: sp.id,
					unitAmount: sp.unit_amount!,
					currency: sp.currency,
					type: "recurring" as PriceType,
					interval: sp.recurring!.interval as PriceInterval,
					intervalCount: 1,
					active: true,
				})),
			];

			const createdPriceRecords =
				newPricePayloads.length > 0
					? await db.Price.bulkCreate(newPricePayloads, { transaction })
					: [];

			await transaction.commit();

			return { product, prices: [...keptPrices, ...createdPriceRecords] };
		} catch (error) {
			await transaction.rollback();

			await stripeService.rollbackProductUpdates({
				stripeAccountId: user.stripeAccountId,
				createdStripePriceIds: allCreatedStripePriceIds,
				archivedStripePriceIds: pricesToArchive.map((p) => p.stripePriceId),
			});

			throw error;
		}
	},

	archiveProduct: async ({ productId, userId }: ArchiveProductParams) => {
		const user = await db.User.findByPk(userId, {
			attributes: ["id", "stripeAccountId"],
		});

		if (!user?.stripeAccountId) {
			throw new AppError("Seller Stripe account not found", 400);
		}

		const product = await db.Product.findOne({
			where: { id: productId, userId },
			include: [
				{
					model: db.Price,
					as: "Prices",
					where: { active: true },
					required: false,
				},
			],
		});

		if (!product) {
			throw new AppError("Product not found", 404);
		}

		if (!product.active) {
			throw new AppError("Product is already archived", 400);
		}

		const activePrices = product.Prices || [];
		const stripePriceIds = activePrices.map((p) => p.stripePriceId);

		await stripeService.archiveProductWithPrices({
			stripeAccountId: user.stripeAccountId,
			stripeProductId: product.stripeProductId,
			stripePriceIds,
		});

		const transaction = await sequelize.transaction();

		try {
			await db.Price.update(
				{ active: false },
				{ where: { productId: product.id, active: true }, transaction }
			);

			await product.update({ active: false }, { transaction });

			await transaction.commit();
			return product;
		} catch (error) {
			await transaction.rollback();

			await stripeService.restoreProductWithPrices({
				stripeAccountId: user.stripeAccountId,
				stripeProductId: product.stripeProductId,
				stripePriceIds,
			});

			throw error;
		}
	},
};
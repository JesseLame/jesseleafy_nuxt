import { z } from 'zod';
import type {
	AdminRecipeRecord,
	AdminRecipeTranslationRecord,
	AdminRecipeUpdatePayload,
	RecipeLang,
} from '~/types/recipe';
import { RECIPE_LANGUAGES, RECIPE_STATUSES } from '~/types/recipe';
import { normalizeIngredientSections, normalizeInstructionSections } from '~/utils/recipe';

function isValidIsoDate(value: string) {
	const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);

	if (!match) {
		return false;
	}

	const [year, month, day] = [match[1], match[2], match[3]].map((part) => Number.parseInt(part, 10));
	const date = new Date(Date.UTC(year, month - 1, day));

	return date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day;
}

const optionalText = z
	.string()
	.trim()
	.min(1)
	.nullish()
	.transform((value) => value ?? null);

// Sections use the shared normalizers so agents can send either flat string
// arrays or `{ title, items/steps }` objects; the result is validated non-empty.
const ingredientSections = z
	.preprocess((value) => normalizeIngredientSections(value), z.array(z.any()))
	.transform((value) => value as ReturnType<typeof normalizeIngredientSections>);

const instructionSections = z
	.preprocess((value) => normalizeInstructionSections(value), z.array(z.any()))
	.transform((value) => value as ReturnType<typeof normalizeInstructionSections>);

const localizedSchema = z.object({
	title: z.string().trim().min(1, 'title is required'),
	description: z.string().trim().min(1, 'description is required'),
	bodyMarkdown: optionalText,
	ingredientSections,
	instructionSections,
});

export const agentRecipeSchema = z.object({
	slug: z
		.string()
		.trim()
		.regex(/^[a-z0-9_-]+$/, 'slug may only contain lowercase letters, numbers, underscores, and hyphens'),
	status: z.enum(RECIPE_STATUSES).default('draft'),
	createdOn: z
		.string()
		.trim()
		.refine(isValidIsoDate, 'createdOn must be a real date in YYYY-MM-DD format')
		.optional(),
	imagePath: optionalText,
	category: optionalText,
	tags: z.array(z.string().trim().min(1)).default([]),
	// Per-locale object rather than z.record(enum, ...): in Zod 4 an enum-keyed
	// record is exhaustive (would demand every locale). Each locale is optional;
	// at least one must be present.
	translations: z
		.object(Object.fromEntries(RECIPE_LANGUAGES.map((locale) => [locale, localizedSchema.optional()])))
		.refine((value) => Object.values(value).some(Boolean), 'provide at least one translation (en or nl)'),
});

export type AgentRecipeInput = z.infer<typeof agentRecipeSchema>;

export function parseAgentRecipeBody(body: unknown): AgentRecipeInput {
	const result = agentRecipeSchema.safeParse(body);

	if (!result.success) {
		const message = result.error.issues
			.map((issue) => `${issue.path.join('.') || 'body'}: ${issue.message}`)
			.join('; ');

		throw createError({ statusCode: 400, statusMessage: message || 'Invalid recipe payload.' });
	}

	return result.data;
}

function padDatePart(value: number) {
	return String(value).padStart(2, '0');
}

function today() {
	const now = new Date();
	return `${now.getFullYear()}-${padDatePart(now.getMonth() + 1)}-${padDatePart(now.getDate())}`;
}

// Merge validated agent input onto the current record. `exists` is carried from
// the current record so `updateAdminRecipeRecord` inserts new locales and
// updates existing ones without ever deleting untouched translations.
export function buildAgentUpdatePayload(
	input: AgentRecipeInput,
	currentRecipe: AdminRecipeRecord
): AdminRecipeUpdatePayload {
	const translations = Object.fromEntries(
		RECIPE_LANGUAGES.map((locale): [RecipeLang, AdminRecipeTranslationRecord] => {
			const provided = input.translations[locale];
			const current = currentRecipe.translations[locale];

			if (!provided) {
				return [locale, current];
			}

			return [
				locale,
				{
					title: provided.title,
					description: provided.description,
					bodyMarkdown: provided.bodyMarkdown,
					ingredientSections: provided.ingredientSections,
					instructionSections: provided.instructionSections,
					exists: true,
				},
			];
		})
	) as Record<RecipeLang, AdminRecipeTranslationRecord>;

	return {
		slug: input.slug,
		status: input.status,
		imagePath: input.imagePath,
		category: input.category,
		tags: input.tags,
		createdOn: input.createdOn ?? currentRecipe.createdOn ?? today(),
		translations,
	};
}

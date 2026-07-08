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

// Top-level clearable fields for partial updates: `undefined` (omitted) means
// "keep the current value", `null` means "clear it", a string sets it. Unlike
// `optionalText`, omitting must stay distinguishable from an explicit clear.
const clearableText = z.string().trim().min(1).nullable().optional();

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
	status: z.enum(RECIPE_STATUSES).optional(),
	createdOn: z
		.string()
		.trim()
		.refine(isValidIsoDate, 'createdOn must be a real date in YYYY-MM-DD format')
		.optional(),
	imagePath: clearableText,
	category: clearableText,
	tags: z.array(z.string().trim().min(1)).optional(),
	// Per-locale object rather than z.record(enum, ...): in Zod 4 an enum-keyed
	// record is exhaustive (would demand every locale). Each locale is optional;
	// at least one must be present.
	// Optional for partial updates (e.g. changing only status). Omitted or empty
	// leaves existing translations untouched; each provided locale is upserted.
	translations: z
		.object(Object.fromEntries(RECIPE_LANGUAGES.map((locale) => [locale, localizedSchema.optional()])))
		.default({}),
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

	// Top-level fields merge onto the current record: an omitted field keeps its
	// current value, so partial updates only need to send what changed. (New
	// drafts carry status 'draft', null image/category, and [] tags, so create
	// still lands on sensible defaults through the same merge.)
	return {
		slug: input.slug,
		status: input.status ?? currentRecipe.status,
		imagePath: input.imagePath === undefined ? currentRecipe.imagePath : input.imagePath,
		category: input.category === undefined ? currentRecipe.category : input.category,
		tags: input.tags ?? currentRecipe.tags,
		createdOn: input.createdOn ?? currentRecipe.createdOn ?? today(),
		translations,
	};
}

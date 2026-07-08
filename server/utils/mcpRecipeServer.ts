import type { H3Event } from 'h3';
import type { SupabaseClient } from '@supabase/supabase-js';
import { z } from 'zod';
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { RECIPE_STATUSES } from '~/types/recipe';
import {
	createAdminRecipeRecord,
	getAdminRecipeIdBySlug,
	getAdminRecipeRecordBySlug,
	listAdminRecipes,
	updateAdminRecipeRecord,
} from '~/server/utils/adminRecipes';
import { buildAgentUpdatePayload, parseAgentRecipeBody } from '~/server/utils/agentRecipeSchema';
import { getServerSupabaseAdminClient } from '~/server/utils/supabase';

const SITE_URL = 'https://www.jesseleafy.com';

// Loose input shape for the MCP JSON schema; strict validation (and the shared
// error messages) still run through parseAgentRecipeBody in the write handlers.
const translationInput = z.object({
	title: z.string(),
	description: z.string(),
	bodyMarkdown: z.string().nullish(),
	ingredientSections: z
		.array(z.any())
		.optional()
		.describe('Flat string array, or [{ title?, items: string[] }] sections.'),
	instructionSections: z
		.array(z.any())
		.optional()
		.describe('Flat string array, or [{ title?, steps: string[] }] sections.'),
});

const recipeInputShape = {
	slug: z.string().describe('Lowercase letters, numbers, underscores, hyphens only.'),
	status: z.enum(RECIPE_STATUSES).optional().describe('Defaults to "draft".'),
	createdOn: z.string().optional().describe('YYYY-MM-DD. Defaults to today.'),
	imagePath: z.string().nullish(),
	category: z.string().nullish(),
	tags: z.array(z.string()).optional(),
	translations: z
		.object({ en: translationInput.optional(), nl: translationInput.optional() })
		.describe('At least one locale (en or nl) is required.'),
};

function jsonResult(data: unknown) {
	return { content: [{ type: 'text' as const, text: JSON.stringify(data, null, 2) }] };
}

function errorResult(error: unknown) {
	const message =
		error && typeof error === 'object' && 'statusMessage' in error && typeof error.statusMessage === 'string'
			? error.statusMessage
			: error instanceof Error
				? error.message
				: 'Unexpected error.';

	return { content: [{ type: 'text' as const, text: message }], isError: true };
}

function recipeUrl(slug: string, translations: Record<string, { title: string } | undefined>) {
	const lang = translations.en?.title ? 'en' : translations.nl?.title ? 'nl' : 'en';
	return `${SITE_URL}/recipes/${lang}/${slug}`;
}

// Builds a fresh MCP server per request (stateless transport). Every tool is
// backed by the same admin recipe utilities the REST agent API uses.
export function buildRecipeMcpServer(event: H3Event) {
	const server = new McpServer(
		{ name: 'jesseleafy-recipes', version: '1.0.0' },
		{ instructions: 'Create, update, search, and read recipes in the Jesseleafy database.' }
	);

	let cachedClient: SupabaseClient | null = null;
	const client = () => (cachedClient ??= getServerSupabaseAdminClient(event));

	async function writeRecipe(args: unknown, mode: 'create' | 'upsert') {
		const input = parseAgentRecipeBody(args);
		const db = client();
		const existing = await getAdminRecipeRecordBySlug(db, input.slug);

		if (mode === 'create' && existing) {
			throw createError({
				statusCode: 409,
				statusMessage: `A recipe with slug "${input.slug}" already exists. Use upsert_recipe to update it.`,
			});
		}

		const target = existing ?? (await createAdminRecipeRecord(db));
		const payload = buildAgentUpdatePayload(input, target);
		const recipe = await updateAdminRecipeRecord(db, target.id, payload);

		if (!recipe) {
			throw createError({ statusCode: 500, statusMessage: 'Recipe could not be saved.' });
		}

		return recipe;
	}

	server.registerTool(
		'create_recipe',
		{
			title: 'Create recipe',
			description: 'Create a new recipe. Fails if the slug already exists — use upsert_recipe to update.',
			inputSchema: recipeInputShape,
		},
		async (args) => {
			try {
				return jsonResult(await writeRecipe(args, 'create'));
			} catch (error) {
				return errorResult(error);
			}
		}
	);

	server.registerTool(
		'upsert_recipe',
		{
			title: 'Upsert recipe',
			description: 'Create or update a recipe by slug (idempotent). Prefer this for edits.',
			inputSchema: recipeInputShape,
		},
		async (args) => {
			try {
				return jsonResult(await writeRecipe(args, 'upsert'));
			} catch (error) {
				return errorResult(error);
			}
		}
	);

	server.registerTool(
		'get_recipe',
		{
			title: 'Get recipe',
			description: 'Return the full record for a single recipe by slug.',
			inputSchema: { slug: z.string() },
		},
		async ({ slug }) => {
			try {
				const recipe = await getAdminRecipeRecordBySlug(client(), slug.trim());

				if (!recipe) {
					return errorResult(createError({ statusCode: 404, statusMessage: `No recipe found with slug "${slug}".` }));
				}

				return jsonResult(recipe);
			} catch (error) {
				return errorResult(error);
			}
		}
	);

	server.registerTool(
		'list_recipes',
		{
			title: 'List recipes',
			description: 'Paginated recipe list. Optional search term, status filter, and page.',
			inputSchema: {
				q: z.string().optional(),
				status: z.enum(['all', ...RECIPE_STATUSES]).optional(),
				page: z.number().int().min(1).optional(),
			},
		},
		async ({ q, status, page }) => {
			try {
				return jsonResult(await listAdminRecipes(client(), { q, status: status ?? 'all', page: page ?? 1 }));
			} catch (error) {
				return errorResult(error);
			}
		}
	);

	// ChatGPT deep research requires `search` + `fetch` with these output shapes.
	server.registerTool(
		'search',
		{
			title: 'Search recipes',
			description: 'Search recipes by title or slug. Returns a list of { id, title, url }.',
			inputSchema: { query: z.string() },
		},
		async ({ query }) => {
			try {
				const { items } = await listAdminRecipes(client(), { q: query, status: 'all', page: 1 });
				const results = items.map((item) => ({
					id: item.slug,
					title: item.titles.en || item.titles.nl || item.slug,
					url: `${SITE_URL}/recipes/${item.titles.en ? 'en' : 'nl'}/${item.slug}`,
				}));

				return jsonResult({ results });
			} catch (error) {
				return errorResult(error);
			}
		}
	);

	server.registerTool(
		'fetch',
		{
			title: 'Fetch recipe',
			description: 'Fetch a single recipe by id (its slug). Returns { id, title, text, url, metadata }.',
			inputSchema: { id: z.string() },
		},
		async ({ id }) => {
			try {
				const recipe = await getAdminRecipeRecordBySlug(client(), id.trim());

				if (!recipe) {
					return errorResult(createError({ statusCode: 404, statusMessage: `No recipe found with slug "${id}".` }));
				}

				const primary = recipe.translations.en?.exists ? recipe.translations.en : recipe.translations.nl;

				return jsonResult({
					id: recipe.slug,
					title: primary?.title || recipe.slug,
					text: JSON.stringify(recipe.translations),
					url: recipeUrl(recipe.slug, recipe.translations),
					metadata: { status: recipe.status, category: recipe.category, tags: recipe.tags },
				});
			} catch (error) {
				return errorResult(error);
			}
		}
	);

	return server;
}

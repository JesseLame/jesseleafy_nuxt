import type { AdminRecipeListResponse, AdminRecipeRecord, RecipeStatus } from '~/types/recipe';
import { RECIPE_STATUSES } from '~/types/recipe';
import { getAdminRecipeRecordBySlug, listAdminRecipes } from '~/server/utils/adminRecipes';
import { requireAgentKey } from '~/server/utils/agentAccess';
import { getServerSupabaseAdminClient } from '~/server/utils/supabase';

function isRecipeStatusFilter(value: unknown): value is 'all' | RecipeStatus {
	return value === 'all' || RECIPE_STATUSES.includes(value as RecipeStatus);
}

// Read recipes back. `?slug=` returns a single full record; otherwise returns a
// paginated list honoring `?q=`, `?status=`, and `?page=`.
// Auth: `Authorization: Bearer <AGENT_API_KEY>` (or `x-agent-key` header).
export default defineEventHandler(async (event): Promise<AdminRecipeRecord | AdminRecipeListResponse> => {
	requireAgentKey(event);

	const client = getServerSupabaseAdminClient(event);
	const query = getQuery(event);

	const slug = typeof query.slug === 'string' ? query.slug.trim() : '';

	if (slug) {
		const recipe = await getAdminRecipeRecordBySlug(client, slug);

		if (!recipe) {
			throw createError({ statusCode: 404, statusMessage: `No recipe found with slug "${slug}".` });
		}

		return recipe;
	}

	const page = Number.parseInt(typeof query.page === 'string' ? query.page : '', 10);
	const status = isRecipeStatusFilter(query.status) ? query.status : 'all';

	return listAdminRecipes(client, {
		page: Number.isFinite(page) && page > 0 ? page : 1,
		status,
		q: typeof query.q === 'string' ? query.q : undefined,
	});
});

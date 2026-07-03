import type { AdminRecipeRecord } from '~/types/recipe';
import { buildAgentUpdatePayload, parseAgentRecipeBody } from '~/server/utils/agentRecipeSchema';
import {
	createAdminRecipeRecord,
	getAdminRecipeIdBySlug,
	updateAdminRecipeRecord,
} from '~/server/utils/adminRecipes';
import { requireAgentKey } from '~/server/utils/agentAccess';
import { getServerSupabaseAdminClient } from '~/server/utils/supabase';

function isHandledError(error: unknown) {
	return Boolean(error && typeof error === 'object' && 'statusCode' in error);
}

// Agent-facing recipe creation (fails if the slug already exists — use PUT to upsert).
// Auth: `Authorization: Bearer <AGENT_API_KEY>` (or `x-agent-key` header).
export default defineEventHandler(async (event): Promise<AdminRecipeRecord> => {
	requireAgentKey(event);

	const input = parseAgentRecipeBody(await readBody(event));
	const client = getServerSupabaseAdminClient(event);

	if (await getAdminRecipeIdBySlug(client, input.slug)) {
		throw createError({
			statusCode: 409,
			statusMessage: `A recipe with slug "${input.slug}" already exists. Use PUT to update it.`,
		});
	}

	// Fresh draft → all translations start as `exists: false`, so provided
	// locales are inserted as new translations.
	const draft = await createAdminRecipeRecord(client);
	const payload = buildAgentUpdatePayload(input, draft);

	try {
		const recipe = await updateAdminRecipeRecord(client, draft.id, payload);

		if (!recipe) {
			throw createError({ statusCode: 500, statusMessage: 'Recipe draft was created but could not be saved.' });
		}

		setResponseStatus(event, 201);
		return recipe;
	} catch (error) {
		if (isHandledError(error)) {
			throw error;
		}

		if (error && typeof error === 'object' && 'code' in error && error.code === '23505') {
			throw createError({ statusCode: 409, statusMessage: 'That slug is already in use by another recipe.' });
		}

		throw error;
	}
});

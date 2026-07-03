import type { AdminRecipeRecord } from '~/types/recipe';
import { buildAgentUpdatePayload, parseAgentRecipeBody } from '~/server/utils/agentRecipeSchema';
import {
	createAdminRecipeRecord,
	getAdminRecipeRecordBySlug,
	updateAdminRecipeRecord,
} from '~/server/utils/adminRecipes';
import { requireAgentKey } from '~/server/utils/agentAccess';
import { getServerSupabaseAdminClient } from '~/server/utils/supabase';

function isHandledError(error: unknown) {
	return Boolean(error && typeof error === 'object' && 'statusCode' in error);
}

// Idempotent upsert by slug: updates the matching recipe if present, otherwise
// creates it. Re-running with the same payload converges to the same record.
// Auth: `Authorization: Bearer <AGENT_API_KEY>` (or `x-agent-key` header).
export default defineEventHandler(async (event): Promise<AdminRecipeRecord> => {
	requireAgentKey(event);

	const input = parseAgentRecipeBody(await readBody(event));
	const client = getServerSupabaseAdminClient(event);

	const existing = await getAdminRecipeRecordBySlug(client, input.slug);
	const target = existing ?? (await createAdminRecipeRecord(client));
	const payload = buildAgentUpdatePayload(input, target);

	try {
		const recipe = await updateAdminRecipeRecord(client, target.id, payload);

		if (!recipe) {
			throw createError({ statusCode: 500, statusMessage: 'Recipe could not be saved.' });
		}

		setResponseStatus(event, existing ? 200 : 201);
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

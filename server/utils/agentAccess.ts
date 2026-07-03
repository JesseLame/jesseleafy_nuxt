import type { H3Event } from 'h3';

function createAgentAccessError(statusCode: number, statusMessage: string) {
	return createError({
		statusCode,
		statusMessage,
	});
}

// Timing-safe-ish comparison to avoid leaking key length/content via response timing.
function keysMatch(provided: string, expected: string) {
	if (provided.length !== expected.length) {
		return false;
	}

	let mismatch = 0;

	for (let i = 0; i < provided.length; i += 1) {
		mismatch |= provided.charCodeAt(i) ^ expected.charCodeAt(i);
	}

	return mismatch === 0;
}

export function requireAgentKey(event: H3Event) {
	const config = useRuntimeConfig(event);
	const expected = config.agentApiKey?.trim();

	if (!expected) {
		throw createAgentAccessError(503, 'The agent recipe API is not configured.');
	}

	const header = getHeader(event, 'authorization');
	const provided = header?.startsWith('Bearer ')
		? header.slice('Bearer '.length).trim()
		: getHeader(event, 'x-agent-key')?.trim() ?? '';

	if (!provided || !keysMatch(provided, expected)) {
		throw createAgentAccessError(401, 'Provide a valid agent API key.');
	}
}

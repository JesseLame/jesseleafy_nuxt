import { toWebRequest } from 'h3';
import { WebStandardStreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js';
import { requireAgentKey } from '~/server/utils/agentAccess';
import { buildRecipeMcpServer } from '~/server/utils/mcpRecipeServer';

// Remote MCP endpoint for ChatGPT (and other MCP clients) at `/mcp`.
// Same static key as the REST agent API: `Authorization: Bearer <NUXT_AGENT_API_KEY>`.
// Stateless streamable HTTP with JSON responses so it works on Vercel serverless.
export default defineEventHandler(async (event): Promise<Response> => {
	requireAgentKey(event);

	const server = buildRecipeMcpServer(event);
	const transport = new WebStandardStreamableHTTPServerTransport({
		sessionIdGenerator: undefined,
		enableJsonResponse: true,
	});

	await server.connect(transport);

	const response = await transport.handleRequest(toWebRequest(event));

	event.node.res.on('close', () => {
		transport.close();
		server.close();
	});

	return response;
});

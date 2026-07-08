import { Buffer } from 'node:buffer';
import { lookup } from 'node:dns/promises';
import { request as httpRequest, type IncomingMessage } from 'node:http';
import { request as httpsRequest } from 'node:https';
import { isIP } from 'node:net';
import { createClient } from '@supabase/supabase-js';
import type { BoardIdeaUploadImage } from '~/types/board';
import {
	BOARD_IDEA_IMAGE_BUCKET,
	BOARD_IDEA_IMAGE_MAX_BYTES,
	sanitizeBoardIdeaImageFileName,
} from '~/utils/boardIdeaImages';

const MAX_REDIRECTS = 3;

const MIME_TYPE_EXTENSIONS: Record<string, string> = {
	'image/avif': 'avif',
	'image/gif': 'gif',
	'image/jpeg': 'jpg',
	'image/png': 'png',
	'image/svg+xml': 'svg',
	'image/webp': 'webp',
};

function createHttpError(statusCode: number, statusMessage: string) {
	return createError({ statusCode, statusMessage });
}

function isLocalHostname(hostname: string) {
	return hostname === 'localhost' || hostname.endsWith('.localhost') || hostname.endsWith('.local');
}

function isPrivateIpv4(address: string) {
	const octets = address.split('.').map((part) => Number(part));

	if (octets.length !== 4 || octets.some((part) => Number.isNaN(part))) {
		return false;
	}

	return (
		octets[0] === 0
		|| octets[0] === 10
		|| octets[0] === 127
		|| (octets[0] === 169 && octets[1] === 254)
		|| (octets[0] === 172 && octets[1] >= 16 && octets[1] <= 31)
		|| (octets[0] === 192 && octets[1] === 168)
	);
}

function isPrivateIpv6(address: string) {
	const normalized = address.toLowerCase();

	return (
		normalized === '::1'
		|| normalized === '::'
		|| normalized.startsWith('fc')
		|| normalized.startsWith('fd')
		|| normalized.startsWith('fe8')
		|| normalized.startsWith('fe9')
		|| normalized.startsWith('fea')
		|| normalized.startsWith('feb')
	);
}

function isBlockedIpAddress(address: string) {
	const version = isIP(address);

	if (version === 4) {
		return isPrivateIpv4(address);
	}

	if (version === 6) {
		return isPrivateIpv6(address);
	}

	return true;
}

interface PinnedAddress {
	address: string;
	family: number;
}

// Validates the URL and returns the concrete IP the request must connect to.
// The caller pins the socket to this exact address so the later connection can
// never re-resolve the hostname to a different (internal) IP — closing the
// DNS-rebinding TOCTOU window between validation and fetch.
async function resolveSafeRemoteUrl(url: URL): Promise<PinnedAddress> {
	if (!['http:', 'https:'].includes(url.protocol)) {
		throw createHttpError(400, 'Only http and https image URLs are allowed.');
	}

	if (!url.hostname || isLocalHostname(url.hostname)) {
		throw createHttpError(400, 'Local image URLs are not allowed.');
	}

	const literalVersion = isIP(url.hostname);

	if (literalVersion) {
		if (isBlockedIpAddress(url.hostname)) {
			throw createHttpError(400, 'Private network image URLs are not allowed.');
		}

		return { address: url.hostname, family: literalVersion };
	}

	const addresses = await lookup(url.hostname, { all: true, verbatim: true });

	if (!addresses.length || addresses.some((entry) => isBlockedIpAddress(entry.address))) {
		throw createHttpError(400, 'Private network image URLs are not allowed.');
	}

	// Every resolved address passed the block check; pin to the first so the
	// socket connects to a validated IP rather than re-resolving.
	const [pinned] = addresses;

	if (!pinned) {
		throw createHttpError(400, 'Private network image URLs are not allowed.');
	}

	return { address: pinned.address, family: pinned.family };
}

// dns.lookup-shaped callback that always yields the pre-validated address,
// ignoring the hostname. Passed to http(s).request so the TCP/TLS socket
// connects to the pinned IP while SNI and certificate validation still use the
// original hostname.
function createPinnedLookup(pinned: PinnedAddress) {
	return (
		_hostname: string,
		options: unknown,
		callback: (err: NodeJS.ErrnoException | null, address: string | Array<{ address: string; family: number }>, family?: number) => void
	) => {
		if (options && typeof options === 'object' && 'all' in options && (options as { all?: boolean }).all) {
			callback(null, [{ address: pinned.address, family: pinned.family }]);
			return;
		}

		callback(null, pinned.address, pinned.family);
	};
}

function requestPinnedImage(url: URL, pinned: PinnedAddress): Promise<IncomingMessage> {
	const requestFn = url.protocol === 'https:' ? httpsRequest : httpRequest;

	return new Promise<IncomingMessage>((resolve, reject) => {
		const request = requestFn(
			url,
			{
				method: 'GET',
				headers: {
					Accept: 'image/*',
				},
				lookup: createPinnedLookup(pinned),
			},
			resolve
		);

		request.on('error', reject);
		request.end();
	});
}

function getExtensionFromContentType(contentType: string) {
	return MIME_TYPE_EXTENSIONS[contentType.toLowerCase()] || 'bin';
}

function getSafeFileName(targetUrl: URL, contentType: string) {
	const rawName = targetUrl.pathname.split('/').pop() || `image.${getExtensionFromContentType(contentType)}`;
	const safeName = sanitizeBoardIdeaImageFileName(rawName);

	if (safeName.includes('.')) {
		return safeName;
	}

	return `${safeName}.${getExtensionFromContentType(contentType)}`;
}

function getHeaderValue(value: string | string[] | undefined) {
	return Array.isArray(value) ? value[0] : value;
}

async function fetchImageWithRedirectValidation(targetUrl: URL) {
	let currentUrl = targetUrl;

	for (let redirectCount = 0; redirectCount <= MAX_REDIRECTS; redirectCount += 1) {
		// Re-validate and re-pin on every hop so redirects can't jump to an
		// internal host either.
		const pinned = await resolveSafeRemoteUrl(currentUrl);
		const response = await requestPinnedImage(currentUrl, pinned);
		const status = response.statusCode ?? 0;

		if ([301, 302, 303, 307, 308].includes(status)) {
			const location = getHeaderValue(response.headers.location);
			response.resume();

			if (!location) {
				throw createHttpError(400, 'Image URL redirect did not include a target.');
			}

			if (redirectCount === MAX_REDIRECTS) {
				throw createHttpError(400, 'Image URL redirected too many times.');
			}

			currentUrl = new URL(location, currentUrl);
			continue;
		}

		if (status < 200 || status >= 300) {
			response.resume();
			throw createHttpError(400, 'Unable to download that image URL.');
		}

		return {
			response,
			finalUrl: currentUrl,
		};
	}

	throw createHttpError(400, 'Unable to download that image URL.');
}

async function readImageResponse(response: IncomingMessage) {
	const contentType = getHeaderValue(response.headers['content-type'])?.split(';')[0]?.trim().toLowerCase() || '';

	if (!contentType.startsWith('image/')) {
		response.resume();
		throw createHttpError(400, 'That URL does not point to an image.');
	}

	const contentLength = Number(getHeaderValue(response.headers['content-length']) || 0);

	if (contentLength > BOARD_IDEA_IMAGE_MAX_BYTES) {
		response.resume();
		throw createHttpError(400, 'Images must be 5 MB or smaller.');
	}

	const chunks: Buffer[] = [];
	let totalBytes = 0;

	for await (const chunk of response) {
		const buffer = chunk as Buffer;
		totalBytes += buffer.byteLength;

		if (totalBytes > BOARD_IDEA_IMAGE_MAX_BYTES) {
			response.destroy();
			throw createHttpError(400, 'Images must be 5 MB or smaller.');
		}

		chunks.push(buffer);
	}

	return {
		buffer: Buffer.concat(chunks),
		contentType,
	};
}

export default defineEventHandler(async (event): Promise<{ boardImage: BoardIdeaUploadImage }> => {
	const runtimeConfig = useRuntimeConfig(event);
	const supabaseUrl = runtimeConfig.public.supabaseUrl;
	const supabasePublishableKey = runtimeConfig.public.supabasePublishableKey;
	const authorization = getHeader(event, 'authorization');

	if (!supabaseUrl || !supabasePublishableKey) {
		throw createHttpError(500, 'Board image imports are unavailable because Supabase is not configured.');
	}

	if (!authorization?.startsWith('Bearer ')) {
		throw createHttpError(401, 'You need to be logged in to import idea images.');
	}

	const accessToken = authorization.slice('Bearer '.length).trim();

	if (!accessToken) {
		throw createHttpError(401, 'You need to be logged in to import idea images.');
	}

	const { url } = await readBody<{ url?: string }>(event);
	const trimmedUrl = url?.trim();

	if (!trimmedUrl) {
		throw createHttpError(400, 'Provide an image URL to import.');
	}

	const supabase = createClient(supabaseUrl, supabasePublishableKey, {
		global: {
			headers: {
				Authorization: `Bearer ${accessToken}`,
			},
		},
		auth: {
			persistSession: false,
			autoRefreshToken: false,
			detectSessionInUrl: false,
		},
	});

	const {
		data: { user },
		error: userError,
	} = await supabase.auth.getUser(accessToken);

	if (userError || !user) {
		throw createHttpError(401, 'You need to be logged in to import idea images.');
	}

	let parsedUrl: URL;

	try {
		parsedUrl = new URL(trimmedUrl);
	} catch {
		throw createHttpError(400, 'Enter a valid image URL.');
	}

	const { response, finalUrl } = await fetchImageWithRedirectValidation(parsedUrl);
	const { buffer, contentType } = await readImageResponse(response);
	const safeName = getSafeFileName(finalUrl, contentType);
	const randomId = globalThis.crypto?.randomUUID?.() || String(Date.now());
	const path = `${user.id}/${Date.now()}-${randomId}-${safeName}`;

	const { error: uploadError } = await supabase.storage.from(BOARD_IDEA_IMAGE_BUCKET).upload(path, buffer, {
		cacheControl: '3600',
		contentType,
		upsert: false,
	});

	if (uploadError) {
		throw createHttpError(400, 'Unable to store that image right now.');
	}

	return {
		boardImage: {
			source: 'upload',
			bucket: BOARD_IDEA_IMAGE_BUCKET,
			path,
		},
	};
});

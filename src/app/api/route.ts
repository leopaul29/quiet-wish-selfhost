import { ACTIONS, ApiError, WRITE_ACTIONS } from '@/server/actions';
import { withinRateLimit } from '@/server/db';

/** Vercel sets these headers itself, so a client cannot forge them there. */
function clientIp(req: Request): string {
    return req.headers.get('x-real-ip')?.trim()
        || req.headers.get('x-forwarded-for')?.split(',')[0].trim()
        || 'unknown';
}

/** The whole API: POST { action, data } returns { data } or { error }. */
export async function POST(req: Request) {
    try {
        const body = await req.json().catch(() => null);
        const handler = ACTIONS.get(body?.action);
        if (!handler) throw new ApiError('Unknown action');

        const ip = clientIp(req);
        if (!await withinRateLimit(ip, 'all')
            || (WRITE_ACTIONS.has(body.action) && !await withinRateLimit(ip, 'write'))) {
            throw new ApiError('Too many requests, try again later', 429);
        }
        return Response.json({ data: await handler(body.data ?? {}) });
    } catch (error) {
        if (error instanceof ApiError) return Response.json({ error: error.message }, { status: error.status });
        // Do not leak database error details to the client
        // Upstash can repeat the failed command in its message, with the text of a card
        console.error('[api]', String(error instanceof Error ? error.stack : error).replace(/, command was: .*/g, ''));
        return Response.json({ error: 'Internal server error' }, { status: 500 });
    }
}

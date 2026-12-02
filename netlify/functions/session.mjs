import { isAuthenticated } from '../lib/auth.mjs';
import { json } from '../lib/http.mjs';

export default async (req) => json({ authenticated: isAuthenticated(req) });

export const config = { path: '/api/session' };

import { createHash, timingSafeEqual } from 'node:crypto';

export interface AuthDecision {
  ok: boolean;
  status: number;
  message: string;
  subject?: string;
}

/**
 * Gate for the /mcp route.
 *
 * BearerTokenAuth is the v1 check for solo private use.
 * An OAuth 2.1 resource server can implement the same method later
 * (introspect the access token, enforce audience, map a subject)
 * without changing the HTTP routes.
 */
export interface AuthProvider {
  authenticate(authorizationHeader: string | undefined): AuthDecision;
}

export class AllowAllAuth implements AuthProvider {
  authenticate(): AuthDecision {
    return { ok: true, status: 200, message: 'ok', subject: 'anonymous' };
  }
}

export class BearerTokenAuth implements AuthProvider {
  constructor(private readonly token: string) {}

  authenticate(authorizationHeader: string | undefined): AuthDecision {
    const header = authorizationHeader?.trim() ?? '';
    const match = /^Bearer\s+(\S+)\s*$/i.exec(header);
    if (!match || !secretsMatch(match[1], this.token)) {
      return { ok: false, status: 401, message: 'Unauthorized' };
    }
    return { ok: true, status: 200, message: 'ok', subject: 'bearer' };
  }
}

export function authFromToken(token: string | undefined): AuthProvider {
  return token ? new BearerTokenAuth(token) : new AllowAllAuth();
}

/** Compare secrets without leaking length or contents through timing. */
export function secretsMatch(presented: string, expected: string): boolean {
  const left = createHash('sha256').update(presented).digest();
  const right = createHash('sha256').update(expected).digest();
  return timingSafeEqual(left, right);
}

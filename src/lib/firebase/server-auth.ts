import { getAdminAuth } from "./admin";

export interface VerifiedRequestUser {
  uid: string;
  email: string | null;
}

/**
 * Verifies a Firebase ID token from the Authorization: Bearer <token> header.
 */
export async function verifyBearerToken(
  request: Request
): Promise<VerifiedRequestUser | null> {
  const authHeader = request.headers.get("authorization");
  if (!authHeader?.startsWith("Bearer ")) {
    return null;
  }
  const token = authHeader.slice("Bearer ".length).trim();
  if (!token) return null;

  const adminAuth = getAdminAuth();
  if (!adminAuth) {
    return null;
  }

  try {
    const decoded = await adminAuth.verifyIdToken(token);
    return {
      uid: decoded.uid,
      email: decoded.email ?? null,
    };
  } catch {
    return null;
  }
}

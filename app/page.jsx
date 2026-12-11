import { cookies } from 'next/headers';
import {
  hasAnyAdminAccount,
  resolveSessionByRawToken,
  SESSION_COOKIE_NAME,
} from '@/lib/server/authSecurity.js';
import { ErrorBoundary } from '@/components/ErrorBoundary.jsx';
import AttackOnCodeApp from '@/components/AttackOnCodeApp.jsx';

export const dynamic = 'force-dynamic';

export default async function HomePage() {
  let initialUser = null;
  let adminSetupAvailable = false;
  let bootstrapSecretRequired = false;
  let emailResetConfigured = false;

  try {
    const cookieStore = await cookies();
    const rawToken = cookieStore.get(SESSION_COOKIE_NAME)?.value || null;
    const [resolved, adminExists] = await Promise.all([
      resolveSessionByRawToken(rawToken),
      hasAnyAdminAccount(),
    ]);
    initialUser = resolved ? resolved.user : null;
    adminSetupAvailable = !adminExists;
    bootstrapSecretRequired =
      !adminExists && Boolean(process.env['ADMIN_BOOTSTRAP_SECRET']?.trim());
    emailResetConfigured = Boolean(
      process.env['RESEND_API_KEY']?.trim() ||
        (process.env['SMTP_HOST']?.trim() &&
          process.env['SMTP_USER']?.trim() &&
          process.env['SMTP_PASS']?.trim())
    );
  } catch (err) {
    console.error('Server initial session check failed:', err);
  }

  return (
    <ErrorBoundary>
      <AttackOnCodeApp
        initialUser={initialUser}
        initialAdminSetupAvailable={adminSetupAvailable}
        initialBootstrapSecretRequired={bootstrapSecretRequired}
        initialEmailResetConfigured={emailResetConfigured}
      />
    </ErrorBoundary>
  );
}

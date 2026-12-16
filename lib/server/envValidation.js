const REQUIRED_DB_VARS = ['SQL_HOST', 'SQL_USER', 'SQL_PASSWORD', 'SQL_DB_NAME'];
const RECOMMENDED_PROD_VARS = ['APP_URL'];

export function validateEnvironment() {
  const missingRequiredForDb = REQUIRED_DB_VARS.filter((k) => !process.env[k]);
  const dbConfigured = missingRequiredForDb.length === 0;
  const partialDbConfig =
    missingRequiredForDb.length > 0 && missingRequiredForDb.length < REQUIRED_DB_VARS.length;

  const hasSmtp = Boolean(
    process.env['SMTP_HOST'] && process.env['SMTP_USER'] && process.env['SMTP_PASS']
  );
  const hasResend = Boolean(process.env['RESEND_API_KEY']);
  const hasFirebaseClient = Boolean(
    process.env['NEXT_PUBLIC_FIREBASE_API_KEY'] && process.env['NEXT_PUBLIC_FIREBASE_PROJECT_ID']
  );
  const hasAdminBootstrap = Boolean(process.env['ADMIN_BOOTSTRAP_SECRET']);
  const missingRecommended = RECOMMENDED_PROD_VARS.filter((k) => !process.env[k]);

  const warnings = [];
  if (partialDbConfig) {
    warnings.push(
      `Partial PostgreSQL environment detected. Missing: ${missingRequiredForDb.join(', ')}. Falling back to local store.`
    );
  }
  if (!dbConfigured && process.env['NODE_ENV'] === 'production') {
    warnings.push('Production server started without SQL_HOST PostgreSQL configuration.');
  }
  if (!hasSmtp && !hasResend) {
    warnings.push('No outbound email provider configured (SMTP_* or RESEND_API_KEY). Password reset emails use local/dev mode.');
  }
  if (missingRecommended.length > 0) {
    warnings.push(`Optional runtime var missing: ${missingRecommended.join(', ')}`);
  }

  return {
    ok: !partialDbConfig && (process.env['NODE_ENV'] !== 'production' || dbConfigured),
    nodeEnv: process.env['NODE_ENV'] || 'development',
    capabilities: {
      postgresql: dbConfigured,
      emailDelivery: hasSmtp || hasResend,
      firebaseClientAuth: hasFirebaseClient,
      adminBootstrap: hasAdminBootstrap,
    },
    missingRecommended,
    warnings,
  };
}

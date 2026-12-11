export async function apiRequest(url, options = {}) {
  const method = options.method || 'GET';
  const headers = {};

  if (method !== 'GET') {
    headers['X-Requested-With'] = 'XMLHttpRequest';
  }
  if (options.body !== undefined) {
    headers['Content-Type'] = 'application/json';
  }

  const response = await fetch(url, {
    method,
    credentials: 'include',
    headers,
    body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
  });

  let data = null;
  try {
    data = await response.json();
  } catch {
    data = null;
  }

  if (!response.ok) {
    const message =
      (data && typeof data === 'object' && typeof data.error === 'string' ? data.error : null) ||
      `Request failed (HTTP ${response.status})`;
    throw new Error(message);
  }

  return data;
}

export function checkPasswordStrength(password) {
  const checks = [
    { label: 'At least 10 characters', met: password.length >= 10 && password.length <= 128 },
    { label: 'Uppercase letter (A-Z)', met: /[A-Z]/.test(password) },
    { label: 'Lowercase letter (a-z)', met: /[a-z]/.test(password) },
    { label: 'Number (0-9)', met: /[0-9]/.test(password) },
    { label: 'Special character (!@#$...)', met: /[^a-zA-Z0-9]/.test(password) },
  ];
  return {
    valid: checks.every((c) => c.met),
    checks,
  };
}

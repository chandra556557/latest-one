/* Lightweight fetch interceptor to attach Authorization and auto-refresh JWT */

const API_BASE_URL = import.meta.env.VITE_API_URL || 'http://localhost:3001';
let isSetup = false;

export interface FetchAuthParams {
  getAccessToken: () => string | null;
  getRefreshToken: () => string | null;
  setAccessToken: (token: string) => void;
  setRefreshToken: (token: string) => void;
}

export function setupFetchAuthInterceptor(params: FetchAuthParams) {
  if (isSetup) return;
  isSetup = true;

  const originalFetch = window.fetch.bind(window);

  window.fetch = async (input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
    const url = typeof input === 'string' ? input : input instanceof URL ? input.toString() : (input as Request).url;

    const method = (init?.method || (input as Request)?.method || 'GET').toUpperCase();

    const isAuthEndpoint =
      url.startsWith(`${API_BASE_URL}/auth/login`) ||
      url.startsWith(`${API_BASE_URL}/auth/register`) ||
      url.startsWith(`${API_BASE_URL}/auth/refresh`);

    const isApiCall = url.startsWith('/api') || url.startsWith(`${API_BASE_URL}/api`);

    // Prepare headers
    const headers = new Headers((init && init.headers) || (input as Request)?.headers || {});
    const skipRefresh = headers.get('x-no-refresh') === 'true';

    // Attach Authorization for API calls
    const accessToken = params.getAccessToken();
    if (!isAuthEndpoint && isApiCall && accessToken) {
      headers.set('Authorization', `Bearer ${accessToken}`);
    }

    if (!headers.has('Accept')) headers.set('Accept', 'application/json');

    const updatedInit: RequestInit = {
      ...init,
      headers,
      method,
    };

    let response = await originalFetch(url, updatedInit);

    // Attempt refresh on unauthorized, only once per request
    if (!isAuthEndpoint && isApiCall && !skipRefresh && (response.status === 401 || response.status === 403)) {
      const refreshToken = params.getRefreshToken();
      if (!refreshToken) return response;

      const refreshRes = await originalFetch(`${API_BASE_URL}/auth/refresh`, {
        method: 'POST',
        headers: {
          Accept: 'application/json',
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ refresh_token: refreshToken }),
      });

      if (refreshRes.ok) {
        const data = await refreshRes.json();
        const newAccess = data?.access_token;
        const newRefresh = data?.refresh_token;
        if (newAccess) {
          params.setAccessToken(newAccess);
          localStorage.setItem('access_token', newAccess);
        }
        if (newRefresh) {
          params.setRefreshToken(newRefresh);
          localStorage.setItem('refresh_token', newRefresh);
        }

        // Retry original request once with new token
        const retryHeaders = new Headers(headers);
        retryHeaders.set('Authorization', `Bearer ${newAccess}`);
        retryHeaders.set('x-no-refresh', 'true');
        const retryInit: RequestInit = { ...updatedInit, headers: retryHeaders };
        response = await originalFetch(url, retryInit);
      }
    }

    return response;
  };
}
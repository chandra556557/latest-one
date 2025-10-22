import { encryptData } from '../utils/encryption';
import type { LoginRequest, RegisterRequest, AuthResponse } from '../types/auth';

const API_BASE_URL = import.meta.env.VITE_API_URL || '';

export class AuthService {
  private baseUrl: string;

  constructor(baseUrl?: string) {
    this.baseUrl = baseUrl || API_BASE_URL;
  }

  async login(credentials: LoginRequest): Promise<AuthResponse> {
    const encryptedPassword = encryptData(credentials.password);

    const response = await fetch(`${this.baseUrl}/auth/login`, {
      method: 'POST',
      headers: {
        'Accept': 'application/json',
        'Content-Type': 'application/x-www-form-urlencoded',
      },
      body: new URLSearchParams({
        username: credentials.username,
        password: encryptedPassword,
      }),
    });

    const data = await response.json();

    if (!response.ok) {
      const errorMessage = this.extractErrorMessage(data);
      throw new Error(errorMessage);
    }

    return data;
  }

  async register(userData: RegisterRequest): Promise<AuthResponse> {
    if (userData.password !== userData.confirm_password) {
      throw new Error('Passwords do not match!');
    }

    const encryptedPassword = encryptData(userData.password);
    const encryptedConfirmPassword = encryptData(userData.confirm_password);

    const response = await fetch(`${this.baseUrl}/auth/register`, {
      method: 'POST',
      headers: {
        'Accept': 'application/json',
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        email: userData.email,
        username: userData.username,
        full_name: userData.full_name,
        company_name: userData.company_name,
        password: encryptedPassword,
        confirm_password: encryptedConfirmPassword,
      }),
    });

    const data = await response.json();

    if (!response.ok) {
      const errorMessage = this.extractErrorMessage(data);
      throw new Error(errorMessage);
    }

    return data;
  }

  async checkHealth(): Promise<boolean> {
    try {
      const response = await fetch(`${this.baseUrl}/touch`, {
        method: 'GET',
        headers: { 'Accept': 'application/json' },
      });
      return response.ok;
    } catch (error) {
      console.error('Health check failed:', error);
      return false;
    }
  }

  setBaseUrl(url: string): void {
    this.baseUrl = url;
  }

  private extractErrorMessage(data: AuthResponse): string {
    if (Array.isArray(data.detail)) {
      return data.detail[0]?.ctx?.reason || 'An error occurred';
    }
    return data.detail || 'An error occurred';
  }
}

export const authService = new AuthService();

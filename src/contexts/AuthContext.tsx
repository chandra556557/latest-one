import React, { createContext, useContext, useState, useEffect, ReactNode } from 'react';
import { authService } from '../services/authService';
import { setupFetchAuthInterceptor } from '../utils/fetchInterceptor';
import type { AuthContextType, User, RegisterRequest } from '../types/auth';

const AuthContext = createContext<AuthContextType | undefined>(undefined);

interface AuthProviderProps {
  children: ReactNode;
}

export function AuthProvider({ children }: AuthProviderProps) {
  const [user, setUser] = useState<User | null>(null);
  const [token, setToken] = useState<string | null>(null);
  const [refreshToken, setRefreshToken] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    const storedToken = localStorage.getItem('access_token');
    const storedRefresh = localStorage.getItem('refresh_token');
    const storedUser = localStorage.getItem('user');

    if (storedToken) setToken(storedToken);
    if (storedRefresh) setRefreshToken(storedRefresh);
    if (storedUser) setUser(JSON.parse(storedUser));

    setIsLoading(false);

    // Initialize global fetch interceptor once
    setupFetchAuthInterceptor({
      getAccessToken: () => token || localStorage.getItem('access_token'),
      getRefreshToken: () => refreshToken || localStorage.getItem('refresh_token'),
      setAccessToken: (t) => setToken(t),
      setRefreshToken: (rt) => setRefreshToken(rt),
    });
  }, []);

  const login = async (username: string, password: string) => {
    try {
      const response = await authService.login({ username, password });
      
      const accessToken = response.access_token;
      const rt = response.refresh_token;
      setToken(accessToken);
      if (rt) setRefreshToken(rt);
      
      // Store tokens
      localStorage.setItem('access_token', accessToken);
      if (rt) localStorage.setItem('refresh_token', rt);
      
      // Prefer user details from server if available
      const userData: User = response.user ?? {
        username,
        email: '',
        full_name: '',
        company_name: '',
      };

      setUser(userData);
      localStorage.setItem('user', JSON.stringify(userData));
    } catch (error) {
      console.error('Login failed:', error);
      throw error;
    }
  };

  const register = async (data: RegisterRequest) => {
    try {
      const response = await authService.register(data);
      const accessToken = response.access_token;
      const rt = response.refresh_token;

      if (accessToken) {
        setToken(accessToken);
        localStorage.setItem('access_token', accessToken);
      }
      if (rt) {
        setRefreshToken(rt);
        localStorage.setItem('refresh_token', rt);
      }

      const userData: User = response.user ?? {
        username: data.username,
        email: data.email,
        full_name: data.full_name,
        company_name: data.company_name,
      };

      setUser(userData);
      localStorage.setItem('user', JSON.stringify(userData));
    } catch (error) {
      console.error('Registration failed:', error);
      throw error;
    }
  };

  const logout = () => {
    setUser(null);
    setToken(null);
    setRefreshToken(null);
    localStorage.removeItem('access_token');
    localStorage.removeItem('refresh_token');
    localStorage.removeItem('user');
  };

  const value: AuthContextType = {
    user,
    isAuthenticated: !!token,
    login,
    register,
    logout,
    token,
  };

  if (isLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-indigo-600"></div>
      </div>
    );
  }

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (context === undefined) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
}

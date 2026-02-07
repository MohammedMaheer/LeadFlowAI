import { createContext, useContext, useEffect, useState } from "react";
import api from "@/lib/api";

interface User {
  id: string;
  email: string;
  name?: string;
  phone?: string;
  company?: string;
  role?: string;
  timezone?: string;
  // Legacy compatibility
  fullName?: string;
  user_metadata?: {
    full_name?: string;
  };
}

interface AuthContextType {
  user: User | null;
  loading: boolean;
  signIn: (email: string, password: string) => Promise<void>;
  signUp: (email: string, password: string, name?: string) => Promise<void>;
  signOut: () => Promise<void>;
  updateProfile: (data: { name?: string; phone?: string; company?: string; role?: string; timezone?: string }) => Promise<void>;
  isAuthenticated: boolean;
}

const AuthContext = createContext<AuthContextType>({
  user: null,
  loading: true,
  signIn: async () => {},
  signUp: async () => {},
  signOut: async () => {},
  updateProfile: async () => {},
  isAuthenticated: false,
});

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);

  // Transform backend user to frontend format
  const transformUser = (backendUser: any): User => ({
    id: backendUser.id,
    email: backendUser.email,
    name: backendUser.name,
    phone: backendUser.phone,
    company: backendUser.company,
    role: backendUser.role,
    timezone: backendUser.timezone,
    // Legacy compatibility
    fullName: backendUser.name,
    user_metadata: {
      full_name: backendUser.name,
    },
  });

  useEffect(() => {
    // Check for existing session
    const checkSession = async () => {
      if (!api.isAuthenticated()) {
        setLoading(false);
        return;
      }

      try {
        const userData = await api.getCurrentUser();
        setUser(transformUser(userData));
      } catch (error) {
        // Token invalid, clear it
        api.setTokens(null);
      } finally {
        setLoading(false);
      }
    };

    checkSession();

    // Listen for logout events (e.g., 401 responses)
    const handleLogout = () => {
      setUser(null);
    };

    window.addEventListener('auth:logout', handleLogout);
    return () => window.removeEventListener('auth:logout', handleLogout);
  }, []);

  const signIn = async (email: string, password: string) => {
    const data = await api.login(email, password);
    setUser(transformUser(data.user));
  };

  const signUp = async (email: string, password: string, name?: string) => {
    const data = await api.register(email, password, name || email.split('@')[0]);
    setUser(transformUser(data.user));
  };

  const signOut = async () => {
    await api.logout();
    setUser(null);
  };

  const updateProfile = async (data: { name?: string; phone?: string; company?: string; role?: string; timezone?: string }) => {
    // Transform 'name' to 'fullName' for the API
    const apiData: { fullName?: string; phone?: string; timezone?: string } = {
      fullName: data.name,
      phone: data.phone,
      timezone: data.timezone,
    };
    const userData = await api.updateProfile(apiData);
    setUser(transformUser(userData));
  };

  return (
    <AuthContext.Provider value={{ 
      user, 
      loading, 
      signIn, 
      signUp, 
      signOut, 
      updateProfile,
      isAuthenticated: !!user,
    }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  return useContext(AuthContext);
}

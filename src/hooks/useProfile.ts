import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/api";
import { useAuth } from "./useAuth";

export interface Profile {
  id: string;
  user_id?: string;
  full_name: string | null;
  email: string | null;
  company: string | null;
  role: string | null;
  avatar_url: string | null;
  created_at?: string;
  updated_at?: string;
}

export function useProfile() {
  const { user } = useAuth();

  return useQuery({
    queryKey: ["profile", user?.id],
    queryFn: async () => {
      if (!user) return null;

      // The user object from getCurrentUser already contains profile data
      const { user: userData } = await api.getCurrentUser();
      
      return {
        id: userData.id,
        user_id: userData.id,
        full_name: userData.fullName || null,
        email: userData.email,
        company: userData.company || null,
        role: userData.role || null,
        avatar_url: userData.avatarUrl || null,
      } as Profile;
    },
    enabled: !!user,
  });
}

export function useUpdateProfile() {
  const queryClient = useQueryClient();
  const { user } = useAuth();

  return useMutation({
    mutationFn: async (updates: Partial<Omit<Profile, "id" | "user_id" | "created_at" | "updated_at">>) => {
      if (!user) throw new Error("User not authenticated");

      const { user: userData } = await api.updateProfile({
        fullName: updates.full_name || undefined,
        phone: undefined, // Add phone field if needed
        timezone: undefined, // Add timezone field if needed
      });
      
      return {
        id: userData.id,
        user_id: userData.id,
        full_name: userData.fullName || null,
        email: userData.email,
        company: null,
        role: null,
        avatar_url: userData.avatarUrl || null,
      } as Profile;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["profile", user?.id] });
    },
  });
}

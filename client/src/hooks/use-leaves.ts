import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { api, buildUrl } from "@shared/routes";
import { type InsertLeave } from "@shared/schema";
import { useToast } from "@/hooks/use-toast";

export function useLeaves(userId?: string) {
  return useQuery({
    queryKey: [api.leaves.list.path, userId],
    queryFn: async () => {
      const url = userId 
        ? `${api.leaves.list.path}?userId=${userId}` 
        : api.leaves.list.path;
        
      const res = await fetch(url, { credentials: "include" });
      if (!res.ok) throw new Error("Failed to fetch leaves");
      const data = await res.json();
      return api.leaves.list.responses[200].parse(data);
    },
  });
}

export function useCreateLeave() {
  const queryClient = useQueryClient();
  const { toast } = useToast();

  return useMutation({
    mutationFn: async (data: InsertLeave) => {
      // Ensure date is formatted properly for API (YYYY-MM-DD)
      const payload = {
        ...data,
        date: new Date(data.date).toISOString().split('T')[0]
      };

      const res = await fetch(api.leaves.create.path, {
        method: api.leaves.create.method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
        credentials: "include",
      });

      if (!res.ok) {
        const error = await res.json();
        throw new Error(error.message || "Failed to create leave request");
      }
      return api.leaves.create.responses[201].parse(await res.json());
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: [api.leaves.list.path] });
      queryClient.invalidateQueries({ queryKey: ["/api/auth/user"] }); // Refresh balance
      toast({ title: "Leave requested successfully" });
    },
    onError: (error: Error) => {
      toast({ 
        title: "Request failed", 
        description: error.message, 
        variant: "destructive" 
      });
    },
  });
}

export function useDeleteLeave() {
  const queryClient = useQueryClient();
  const { toast } = useToast();

  return useMutation({
    mutationFn: async (id: number) => {
      const url = buildUrl(api.leaves.delete.path, { id });
      const res = await fetch(url, { 
        method: api.leaves.delete.method,
        credentials: "include" 
      });
      
      if (!res.ok) throw new Error("Failed to delete leave");
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: [api.leaves.list.path] });
      queryClient.invalidateQueries({ queryKey: ["/api/auth/user"] }); // Refresh balance
      toast({ title: "Leave cancelled successfully" });
    },
    onError: (error: Error) => {
      toast({ 
        title: "Cancellation failed", 
        description: error.message, 
        variant: "destructive" 
      });
    },
  });
}

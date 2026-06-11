import { useQueryClient } from "@tanstack/react-query";

export function useApiCustomFetch() {
  const token = localStorage.getItem("pos_token");
  
  return {
    headers: token ? { Authorization: `Bearer ${token}` } : undefined
  };
}
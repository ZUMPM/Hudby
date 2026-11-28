// Runtime-only environment access for Supabase Edge Functions.
// No provider or platform SDK dependency is involved.
export const secrets = {
  get(name: string): string | undefined {
    return Deno.env.get(name);
  },
};

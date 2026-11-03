// Test-only stand-in for the Base44 runtime alias.
// Production Edge Functions continue to use the real Base44/Supabase runtime.
export const secrets = {
  get(_name: string): string | undefined {
    return undefined;
  },
};

export function createClientFromRequest() {
  throw new Error("The Base44 runtime is unavailable in isolated Deno unit tests.");
}

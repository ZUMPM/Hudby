export type DeletionOperation = readonly [name: string, run: () => Promise<unknown>];

export async function runDeletionOperations(operations: DeletionOperation[]): Promise<string[]> {
  const results = await Promise.allSettled(
    operations.map(([, run]) => Promise.resolve().then(run)),
  );
  return results.flatMap((result, index) =>
    result.status === "rejected" ? [operations[index][0]] : []
  );
}

export type DeletionOperation = readonly [
  name: string,
  run: () => Promise<unknown>,
];

export async function runDeletionOperations(
  operations: DeletionOperation[],
): Promise<string[]> {
  const results = await Promise.allSettled(
    operations.map(([, run]) => Promise.resolve().then(run)),
  );
  return results.flatMap((result, index) =>
    result.status === "rejected" ? [operations[index][0]] : []
  );
}

type StorageListEntry = { name: string; id?: string | null };

type StorageBucketLike = {
  list: (
    path: string,
    options: {
      limit: number;
      offset: number;
      sortBy: { column: "name"; order: "asc" };
    },
  ) => Promise<{
    data: StorageListEntry[] | null;
    error: unknown | null;
  }>;
  remove: (paths: string[]) => Promise<{ error: unknown | null }>;
};

type StorageClientLike = {
  from: (bucket: string) => StorageBucketLike;
};

/**
 * Removes only files stored below the authenticated user's own folder.
 * Folders are traversed recursively because Storage list() returns immediate
 * children only. Pagination and chunked removal avoid silently leaving files
 * behind when a user has many generated assets.
 */
export async function removeUserStorageObjects(
  storage: StorageClientLike,
  bucketName: string,
  userId: string,
): Promise<number> {
  if (!/^[A-Za-z0-9_-]{1,128}$/.test(userId)) {
    throw new Error("Invalid user storage prefix.");
  }

  const bucket = storage.from(bucketName);
  const paths: string[] = [];

  const walk = async (directory: string, depth = 0): Promise<void> => {
    if (depth > 12) {
      throw new Error("Storage folder nesting is unexpectedly deep.");
    }
    let offset = 0;

    while (true) {
      const { data, error } = await bucket.list(directory, {
        limit: 1000,
        offset,
        sortBy: { column: "name", order: "asc" },
      });
      if (error) throw error;

      const entries = Array.isArray(data) ? data : [];
      for (const entry of entries) {
        if (
          typeof entry?.name !== "string" ||
          !entry.name ||
          entry.name === "." ||
          entry.name === ".." ||
          entry.name.includes("/") ||
          entry.name.includes("\\")
        ) {
          throw new Error("Storage returned an invalid folder entry.");
        }

        const path = `${directory}/${entry.name}`;
        if (entry.id !== null && entry.id !== undefined) {
          paths.push(path);
        } else {
          await walk(path, depth + 1);
        }
      }

      if (entries.length < 1000) break;
      offset += entries.length;
    }
  };

  await walk(userId);
  for (let index = 0; index < paths.length; index += 100) {
    const { error } = await bucket.remove(paths.slice(index, index + 100));
    if (error) throw error;
  }

  return paths.length;
}

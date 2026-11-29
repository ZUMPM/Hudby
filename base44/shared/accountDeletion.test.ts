// deno-lint-ignore-file require-await
import {
  removeUserStorageObjects,
  runDeletionOperations,
} from "./accountDeletion.ts";

function assertEquals(actual: unknown, expected: unknown): void {
  if (JSON.stringify(actual) !== JSON.stringify(expected)) {
    throw new Error(
      `Expected ${JSON.stringify(expected)}; got ${JSON.stringify(actual)}`,
    );
  }
}

Deno.test(
  "runs every cleanup operation and reports only failures",
  async () => {
    const completed: string[] = [];
    const failed = await runDeletionOperations([
      ["conversations", async () => {
        completed.push("conversations");
      }],
      ["messages", async () => {
        completed.push("messages");
        throw new Error("database unavailable");
      }],
      ["bots", async () => {
        completed.push("bots");
      }],
    ]);

    assertEquals(completed, ["conversations", "messages", "bots"]);
    assertEquals(failed, ["messages"]);
  },
);

Deno.test(
  "returns no failures when cleanup operations all succeed",
  async () => {
    const failed = await runDeletionOperations([
      ["conversations", async () => undefined],
      ["messages", async () => undefined],
    ]);

    assertEquals(failed, []);
  },
);

type TestStorageEntry = { name: string; id: string | null };

Deno.test(
  "recursively removes files under the requested user prefix",
  async () => {
    const removed: string[] = [];
    const folders: Record<string, TestStorageEntry[]> = {
      "user-123": [
        { name: "chat.png", id: "file-1" },
        { name: "image-studio", id: null },
        { name: "video-studio", id: null },
      ],
      "user-123/image-studio": [{ name: "generated.png", id: "file-2" }],
      "user-123/video-studio": [{ name: "references", id: null }],
      "user-123/video-studio/references": [
        { name: "source.png", id: "file-3" },
      ],
    };
    const storage = {
      from: (bucket: string) => {
        assertEquals(bucket, "chat-attachments");
        return {
          list: async (path: string) => ({
            data: folders[path] || [],
            error: null,
          }),
          remove: async (paths: string[]) => {
            removed.push(...paths);
            return { error: null };
          },
        };
      },
    };

    const count = await removeUserStorageObjects(
      storage,
      "chat-attachments",
      "user-123",
    );
    assertEquals(count, 3);
    assertEquals(removed.sort(), [
      "user-123/chat.png",
      "user-123/image-studio/generated.png",
      "user-123/video-studio/references/source.png",
    ]);
  },
);

Deno.test(
  "rejects unsafe storage prefixes before listing",
  async () => {
    let listed = false;
    const storage = {
      from: () => ({
        list: async () => {
          listed = true;
          return { data: [], error: null };
        },
        remove: async () => ({ error: null }),
      }),
    };

    let rejected = false;
    try {
      await removeUserStorageObjects(
        storage,
        "chat-attachments",
        "../other-user",
      );
    } catch {
      rejected = true;
    }
    assertEquals(rejected, true);
    assertEquals(listed, false);
  },
);

Deno.test(
  "paginates storage listing and removes files in bounded batches",
  async () => {
    const entries = Array.from({ length: 1001 }, (_, index) => ({
      name: `file-${index}.bin`,
      id: `file-${index}`,
    }));
    const listOffsets: number[] = [];
    const removeBatchSizes: number[] = [];
    const storage = {
      from: () => ({
        list: async (
          _path: string,
          options: { limit: number; offset: number },
        ) => {
          listOffsets.push(options.offset);
          return {
            data: entries.slice(options.offset, options.offset + options.limit),
            error: null,
          };
        },
        remove: async (paths: string[]) => {
          removeBatchSizes.push(paths.length);
          return { error: null };
        },
      }),
    };

    const count = await removeUserStorageObjects(
      storage,
      "chat-attachments",
      "user-123",
    );
    assertEquals(count, 1001);
    assertEquals(listOffsets, [0, 1000]);
    assertEquals(removeBatchSizes, [
      100,
      100,
      100,
      100,
      100,
      100,
      100,
      100,
      100,
      100,
      1,
    ]);
  },
);

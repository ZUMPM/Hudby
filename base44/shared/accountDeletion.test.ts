import { assertEquals } from "https://deno.land/std@0.224.0/assert/mod.ts";
import { runDeletionOperations } from "./accountDeletion.ts";

Deno.test("runs every cleanup operation and reports only failures", async () => {
  const completed: string[] = [];
  const failed = await runDeletionOperations([
    ["conversations", async () => { completed.push("conversations"); }],
    ["messages", async () => { completed.push("messages"); throw new Error("database unavailable"); }],
    ["bots", async () => { completed.push("bots"); }],
  ]);

  assertEquals(completed, ["conversations", "messages", "bots"]);
  assertEquals(failed, ["messages"]);
});

Deno.test("returns no failures when cleanup operations all succeed", async () => {
  const failed = await runDeletionOperations([
    ["conversations", async () => undefined],
    ["messages", async () => undefined],
  ]);

  assertEquals(failed, []);
});

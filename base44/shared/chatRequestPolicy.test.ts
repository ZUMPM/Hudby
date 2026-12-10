import { getChatMaxTokens, isWebResearchRequest } from "./chatRequestPolicy.ts";

Deno.test("short conversational Chat keeps the normal output budget", () => {
  if (getChatMaxTokens("Hi, how are you?") !== 4096) throw new Error("Short Chat should use 4096 tokens");
});

Deno.test("web research and source retrieval receive the extended output budget", () => {
  for (const prompt of [
    "Research this topic and retrieve current information from the web.",
    "Read the documentation and compare the relevant sources.",
  ]) {
    if (getChatMaxTokens(prompt) !== 8192) throw new Error("Research tasks should use 8192 tokens");
  }
});

Deno.test("code-building tasks receive the extended output budget", () => {
  for (const prompt of [
    "Build code for a React application.",
    "Implement a TypeScript API endpoint.",
    "Debug this Python script.",
  ]) {
    if (getChatMaxTokens(prompt) !== 8192) throw new Error("Code tasks should use 8192 tokens");
  }
});

Deno.test("ordinary image requests do not automatically receive the extended output budget", () => {
  if (getChatMaxTokens("Create an image of a mountain lake.") !== 4096) throw new Error("Image requests should keep the normal output budget");
});

Deno.test("web retrieval intent is detected even when the web toggle is off", () => {
  if (!isWebResearchRequest("Retrieve and read web information, then summarize the sources.")) {
    throw new Error("Explicit web retrieval requests must be detected");
  }
  if (!isWebResearchRequest("Read the API documentation and fetch the linked reference page.")) {
    throw new Error("Documentation and fetch requests must be detected");
  }
});

Deno.test("ordinary code-reading and conversational requests do not trigger web research", () => {
  if (isWebResearchRequest("Read this code and explain the bug.")) {
    throw new Error("Local code-reading should not trigger web search");
  }
  if (isWebResearchRequest("Hi, how are you?")) {
    throw new Error("Ordinary conversation should not trigger web search");
  }
});

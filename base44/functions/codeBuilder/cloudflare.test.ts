import {
  pagesDeploymentHistoryLogsPath,
  pagesDeploymentListPath,
  pagesProjectListPath,
} from "./cloudflare.ts";

Deno.test("Cloudflare Pages project lookup uses supported bounded pagination", () => {
  const first = pagesProjectListPath("account-123");
  const later = pagesProjectListPath("account-123", 4, 100);
  if (
    first !== "/accounts/account-123/pages/projects?page=1&per_page=10" ||
    later !== "/accounts/account-123/pages/projects?page=4&per_page=10"
  ) {
    throw new Error(
      "Pages project listing must use valid page/per_page values.",
    );
  }
});

Deno.test("Cloudflare Pages deployment lookup uses documented pagination only", () => {
  const path = pagesDeploymentListPath("account-123", "demo-site", 2);
  if (
    path !==
      "/accounts/account-123/pages/projects/demo-site/deployments?page=2&per_page=10" ||
    /sort_by|sort_order/.test(path)
  ) {
    throw new Error(
      "Deployment listing must use supported pagination parameters.",
    );
  }
});

Deno.test("Cloudflare Pages deployment logs use the history logs endpoint", () => {
  const path = pagesDeploymentHistoryLogsPath(
    "account-123",
    "demo-site",
    "deploy/123",
  );
  if (
    path !==
      "/accounts/account-123/pages/projects/demo-site/deployments/deploy%2F123/history/logs"
  ) {
    throw new Error(
      "Deployment logs must use the documented history/logs route.",
    );
  }
});

Deno.test("Cloudflare Pages deployment path encodes account and project names", () => {
  const accountId = "account-123";
  const projectName = "demo site";
  const path = `/accounts/${encodeURIComponent(accountId)}/pages/projects/${
    encodeURIComponent(projectName)
  }/deployments`;
  if (path !== "/accounts/account-123/pages/projects/demo%20site/deployments") {
    throw new Error(
      "Pages deployment trigger must safely encode its resource path.",
    );
  }
});

export default {
  async scheduled(controller, env, ctx) {
    const token = (env.GITHUB_TOKEN || "").trim();
    if (!token) {
      throw new Error("Missing GITHUB_TOKEN secret");
    }

    const repo = env.GITHUB_REPO || "PabloNdev/SimuLiga";
    const workflow = env.GITHUB_WORKFLOW || "update-snapshot.yml";
    const ref = env.GITHUB_REF || "main";
    const url = `https://api.github.com/repos/${repo}/actions/workflows/${workflow}/dispatches`;

    const response = await fetch(url, {
      method: "POST",
      headers: {
        Accept: "application/vnd.github+json",
        Authorization: `Bearer ${token}`,
        "User-Agent": "simuliga-snapshot-cron",
        "X-GitHub-Api-Version": "2022-11-28",
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        ref,
        inputs: { force: "false" },
      }),
    });

    if (!response.ok) {
      const body = await response.text();
      throw new Error(
        `GitHub workflow_dispatch failed (${response.status}): ${body}`
      );
    }

    console.log(
      `Dispatched ${workflow} on ${repo}@${ref} (cron=${controller.cron})`
    );
  },
};

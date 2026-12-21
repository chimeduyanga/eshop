import { describe, expect, it } from "vitest";
import { deployEnv, fromNetlifyContext, isProductionDeploy } from "@/lib/deploy-env";

describe("deployEnv", () => {
  it("is undefined on a local machine", () => {
    expect(deployEnv({})).toBeUndefined();
    expect(isProductionDeploy({})).toBe(false);
  });

  it("reads Vercel's VERCEL_ENV", () => {
    expect(deployEnv({ VERCEL_ENV: "production" })).toBe("production");
    expect(deployEnv({ VERCEL_ENV: "preview" })).toBe("preview");
  });

  it("maps Netlify's CONTEXT", () => {
    expect(deployEnv({ CONTEXT: "production" })).toBe("production");
    expect(deployEnv({ CONTEXT: "deploy-preview" })).toBe("preview");
    expect(deployEnv({ CONTEXT: "branch-deploy" })).toBe("preview");
    expect(deployEnv({ CONTEXT: "dev" })).toBe("development");
    expect(fromNetlifyContext("something-else")).toBeUndefined();
  });

  it("lets an explicit APP_ENV win, and ignores unknown values", () => {
    expect(deployEnv({ APP_ENV: "production", CONTEXT: "deploy-preview" })).toBe("production");
    expect(deployEnv({ APP_ENV: "preview", VERCEL_ENV: "production" })).toBe("preview");
    expect(deployEnv({ APP_ENV: "staging", CONTEXT: "production" })).toBe("production");
  });

  it("Netlify production counts as production for the guards", () => {
    expect(isProductionDeploy({ CONTEXT: "production" })).toBe(true);
    expect(isProductionDeploy({ CONTEXT: "deploy-preview" })).toBe(false);
  });
});

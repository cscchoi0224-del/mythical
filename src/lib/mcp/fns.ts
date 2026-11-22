import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

const credsSchema = z.object({
  deviceId: z.string().regex(/^[a-f0-9]{32}$/i),
  userId: z.string().min(1).max(128),
  accessToken: z.string().min(10).max(12000),
  refreshToken: z.string().min(10).max(12000),
  accessExpiresAt: z.number(),
  captchaToken: z.string().max(12000),
  captchaExpiresAt: z.number(),
  captchaAction: z.string().max(200).optional(),
});

export const mcpOpen = createServerFn({ method: "POST" })
  .validator((input: unknown) => z.object({ creds: credsSchema }).parse(input))
  .handler(async ({ data }) => {
    const { issueLink } = await import("./vault.server");
    return issueLink(data.creds);
  });

export const mcpClose = createServerFn({ method: "POST" })
  .validator((input: unknown) => z.object({ token: z.string().min(8).max(300) }).parse(input))
  .handler(async ({ data }) => {
    const { revokeLink } = await import("./vault.server");
    return { closed: await revokeLink(data.token) };
  });

import { NOT_ADMIN_ERR_MSG, UNAUTHED_ERR_MSG } from '@shared/const';
import { initTRPC, TRPCError } from "@trpc/server";
import superjson from "superjson";
import type { TrpcContext } from "./context";
import { validateApiKey } from "../apiKey";

const t = initTRPC.context<TrpcContext>().create({
  transformer: superjson,
});

export const router = t.router;
export const publicProcedure = t.procedure;

const requireUser = t.middleware(async opts => {
  const { ctx, next } = opts;

  if (!ctx.user) {
    throw new TRPCError({ code: "UNAUTHORIZED", message: UNAUTHED_ERR_MSG });
  }

  return next({
    ctx: {
      ...ctx,
      user: ctx.user,
    },
  });
});

export const protectedProcedure = t.procedure.use(requireUser);

export const adminProcedure = t.procedure.use(
  t.middleware(async opts => {
    const { ctx, next } = opts;

    if (!ctx.user || ctx.user.role !== 'admin') {
      throw new TRPCError({ code: "FORBIDDEN", message: NOT_ADMIN_ERR_MSG });
    }

    return next({
      ctx: {
        ...ctx,
        user: ctx.user,
      },
    });
  }),
);

/**
 * API key authenticated procedure for external applications
 * Validates API key from Authorization header
 */
export const apiKeyProcedure = t.procedure.use(
  t.middleware(async opts => {
    const { ctx, next } = opts;

    // Extract API key from Authorization header
    const authHeader = ctx.req.headers.authorization;
    if (!authHeader || !authHeader.startsWith("Bearer ")) {
      throw new TRPCError({
        code: "UNAUTHORIZED",
        message: "Missing or invalid Authorization header. Use 'Bearer <api-key>'",
      });
    }

    const apiKey = authHeader.substring(7); // Remove "Bearer " prefix

    // Validate the API key
    const userId = await validateApiKey(apiKey);
    if (!userId) {
      throw new TRPCError({
        code: "UNAUTHORIZED",
        message: "Invalid or expired API key",
      });
    }

    // Create a synthetic user context for API key auth
    return next({
      ctx: {
        ...ctx,
        user: {
          id: userId,
          openId: `api-key-user-${userId}`,
          email: null,
          name: null,
          loginMethod: "api-key",
          role: "user",
          createdAt: new Date(),
          updatedAt: new Date(),
          lastSignedIn: new Date(),
        },
      },
    });
  }),
);

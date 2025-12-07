import { NOT_ADMIN_ERR_MSG, UNAUTHED_ERR_MSG } from '@shared/const';
import { initTRPC, TRPCError } from "@trpc/server";
import superjson from "superjson";
import type { TrpcContext } from "./context";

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
 * Shared secret authenticated procedure for external applications
 * Validates shared secret from Authorization header
 */
export const sharedSecretProcedure = t.procedure.use(
  t.middleware(async opts => {
    const { ctx, next } = opts;

    // Extract shared secret from Authorization header
    const authHeader = ctx.req.headers.authorization;
    if (!authHeader || !authHeader.startsWith("Bearer ")) {
      throw new TRPCError({
        code: "UNAUTHORIZED",
        message: "Missing or invalid Authorization header. Use 'Bearer <shared-secret>'",
      });
    }

    const providedSecret = authHeader.substring(7); // Remove "Bearer " prefix
    const expectedSecret = process.env.SCRAPER_API_SECRET;

    if (!expectedSecret) {
      throw new TRPCError({
        code: "INTERNAL_SERVER_ERROR",
        message: "API secret not configured on server",
      });
    }

    // Validate the shared secret
    if (providedSecret !== expectedSecret) {
      throw new TRPCError({
        code: "UNAUTHORIZED",
        message: "Invalid shared secret",
      });
    }

    // Create a synthetic user context for shared secret auth
    // Use a special ID (0) to indicate this is external API access
    return next({
      ctx: {
        ...ctx,
        user: {
          id: 0,
          openId: "external-api-user",
          email: null,
          name: "External API",
          loginMethod: "shared-secret",
          role: "user",
          createdAt: new Date(),
          updatedAt: new Date(),
          lastSignedIn: new Date(),
        },
      },
    });
  }),
);

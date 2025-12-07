import { TRPCError } from "@trpc/server";
import { z } from "zod";
import { createApiKey, deleteApiKey, getUserApiKeys, revokeApiKey } from "./apiKey";
import { protectedProcedure, router } from "./_core/trpc";

export const apiKeyRouter = router({
  /**
   * Create a new API key for the current user
   */
  create: protectedProcedure
    .input(
      z.object({
        name: z.string().min(1, "Name is required"),
        description: z.string().optional(),
        expiresAt: z.date().optional(),
      })
    )
    .mutation(async ({ ctx, input }) => {
      try {
        const result = await createApiKey(
          ctx.user.id,
          input.name,
          input.description,
          input.expiresAt
        );

        return {
          id: result.id,
          key: result.key,
          name: input.name,
          message: "API key created successfully. Save this key in a secure location - you won't be able to see it again.",
        };
      } catch (error) {
        throw new TRPCError({
          code: "INTERNAL_SERVER_ERROR",
          message: error instanceof Error ? error.message : "Failed to create API key",
        });
      }
    }),

  /**
   * List all API keys for the current user
   */
  list: protectedProcedure.query(async ({ ctx }) => {
    try {
      const keys = await getUserApiKeys(ctx.user.id);

      // Don't return the actual key values, just metadata
      return keys.map((key) => ({
        id: key.id,
        name: key.name,
        description: key.description,
        isActive: key.isActive === 1,
        lastUsedAt: key.lastUsedAt,
        createdAt: key.createdAt,
        expiresAt: key.expiresAt,
        // Mask the key for security
        keyPreview: `${key.key.substring(0, 10)}...${key.key.substring(key.key.length - 4)}`,
      }));
    } catch (error) {
      throw new TRPCError({
        code: "INTERNAL_SERVER_ERROR",
        message: error instanceof Error ? error.message : "Failed to list API keys",
      });
    }
  }),

  /**
   * Revoke an API key (disable it without deleting)
   */
  revoke: protectedProcedure
    .input(z.object({ keyId: z.number() }))
    .mutation(async ({ ctx, input }) => {
      try {
        const success = await revokeApiKey(input.keyId, ctx.user.id);

        if (!success) {
          throw new TRPCError({
            code: "NOT_FOUND",
            message: "API key not found or does not belong to you",
          });
        }

        return {
          success: true,
          message: "API key revoked successfully",
        };
      } catch (error) {
        if (error instanceof TRPCError) throw error;
        throw new TRPCError({
          code: "INTERNAL_SERVER_ERROR",
          message: error instanceof Error ? error.message : "Failed to revoke API key",
        });
      }
    }),

  /**
   * Delete an API key permanently
   */
  delete: protectedProcedure
    .input(z.object({ keyId: z.number() }))
    .mutation(async ({ ctx, input }) => {
      try {
        const success = await deleteApiKey(input.keyId, ctx.user.id);

        if (!success) {
          throw new TRPCError({
            code: "NOT_FOUND",
            message: "API key not found or does not belong to you",
          });
        }

        return {
          success: true,
          message: "API key deleted successfully",
        };
      } catch (error) {
        if (error instanceof TRPCError) throw error;
        throw new TRPCError({
          code: "INTERNAL_SERVER_ERROR",
          message: error instanceof Error ? error.message : "Failed to delete API key",
        });
      }
    }),
});

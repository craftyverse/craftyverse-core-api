import type { FastifyReply, FastifyRequest } from "fastify";

/**
 * Handles health checks for the API.
 *
 * @param request - Incoming Fastify request.
 * @param reply - Fastify reply used to send the health payload.
 * @returns A response containing `{ ok: true }` when the service is reachable.
 */
export const healthController = async (
  request: FastifyRequest,
  reply: FastifyReply,
) => {
  return reply.send({ ok: true });
};

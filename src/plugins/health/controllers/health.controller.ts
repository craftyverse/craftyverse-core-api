import type { FastifyReply, FastifyRequest } from "fastify";

export const healthController = async (
  request: FastifyRequest,
  reply: FastifyReply,
) => {
  return reply.send({ ok: true });
};

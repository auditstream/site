import type { RequestHandler } from "express";

export const authMiddleware: RequestHandler = (req, res, next) => {
  const id = req.header("x-user");
  if (!id) {
    res.sendStatus(403);
    return;
  }
  Object.assign(req, { user: { id: id === "none" ? undefined : id } });
  next();
};

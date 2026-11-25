// Express request extensions used by middleware and controllers.
declare global {
  namespace Express {
    interface Request {
      requestId?: string;
      uid?: string;
    }
  }
}

export {};

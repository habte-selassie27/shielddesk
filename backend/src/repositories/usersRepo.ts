import { query } from "../db";

export const usersRepo = {
  async ensure(uid: string): Promise<void> {
    await query("INSERT INTO users (id) VALUES ($1) ON CONFLICT (id) DO NOTHING", [uid]);
  },
  async remove(uid: string): Promise<boolean> {
    const res = await query("DELETE FROM users WHERE id=$1", [uid]);
    return (res.rowCount ?? 0) > 0;
  },
};

import "server-only";
import { parseServerEnv, type ServerEnv } from "./schema";

export { parseServerEnv, EnvError, type ServerEnv } from "./schema";

export const serverEnv: ServerEnv = parseServerEnv(process.env);

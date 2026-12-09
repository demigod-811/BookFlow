// imported first so env vars are loaded before lib/config reads them
import { config } from "dotenv";
config({ path: ".env.local" });
config();

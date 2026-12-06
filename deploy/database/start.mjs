import EmbeddedPostgres from "embedded-postgres";
import { fileURLToPath } from "node:url";
import { mkdirSync } from "node:fs";

const databaseDir = fileURLToPath(new URL("./pgdata", import.meta.url));
mkdirSync(databaseDir, { recursive: true });

const pg = new EmbeddedPostgres({
  databaseDir,
  user: "postgres",
  password: "postgres",
  port: 55432,
  persistent: true,
});

try {
  await pg.initialise();
} catch (error) {
  console.log("database directory already initialised:", error?.message ?? error);
}
await pg.start();

try {
  await pg.createDatabase("personal");
} catch (error) {
  console.log("database may already exist:", error?.message ?? error);
}

console.log("PG_READY 55432");

const shutdown = async () => {
  try {
    await pg.stop();
  } finally {
    process.exit(0);
  }
};

process.on("SIGINT", shutdown);
process.on("SIGTERM", shutdown);

await new Promise(() => {});

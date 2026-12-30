const { execFileSync } = require("node:child_process");
const { PrismaClient } = require("@prisma/client");
const cities = require("./cities.json");
async function setup() {
  if (
    !process.env.DATABASE_URL ||
    (process.env.VERCEL_ENV && process.env.VERCEL_ENV !== "production")
  )
    return;
  if (process.env.DATABASE_URL_UNPOOLED)
    process.env.DATABASE_URL = process.env.DATABASE_URL_UNPOOLED;
  execFileSync(
    process.execPath,
    [
      require("node:path").resolve("node_modules/prisma/build/index.js"),
      "db",
      "push",
      "--schema",
      "server/prisma/schema.prisma",
      "--skip-generate",
    ],
    { stdio: "inherit" },
  );
  const db = new PrismaClient();
  try {
    await db.city.createMany({ data: cities, skipDuplicates: true });
  } finally {
    await db.$disconnect();
  }
}
setup().catch((e) => {
  console.error(e.message);
  process.exitCode = 1;
});

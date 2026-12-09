import "dotenv/config";
import { PrismaClient } from "@prisma/client";
import { PrismaPg } from "@prisma/adapter-pg";

const adapter = new PrismaPg({
  // connectionString: process.env.DATABASE_URL,
  connectionString:
    "postgresql://admin:asad@diamondmarket69$@localhost:5432/bentop_erp?schema=public",
});

const prisma = new PrismaClient({
  adapter,
});

export default prisma;

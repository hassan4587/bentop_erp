import prisma from "./src/lib/prisma.js";

async function test() {
  await prisma.$connect();
  console.log("✅ Connected successfully");
  await prisma.$disconnect();
}

test();

import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();

async function main() {
  console.log("🌱 Starting database seeding...\n");

  // Create test items
  const items = [
    {
      name: "Power Boost",
      description: "Increase your dog's power by 10%",
      price: 100,
      stock: 50,
      category: "boost",
    },
    {
      name: "Speed Boost",
      description: "Increase your dog's speed by 15%",
      price: 150,
      stock: 30,
      category: "boost",
    },
    {
      name: "Golden Collar",
      description: "A rare golden collar for your AiDogg",
      price: 500,
      stock: 10,
      category: "cosmetic",
    },
    {
      name: "Health Potion",
      description: "Restore 50 health points",
      price: 50,
      stock: 100,
      category: "consumable",
    },
    {
      name: "Premium Food",
      description: "Premium dog food that increases stats",
      price: 200,
      stock: 25,
      category: "consumable",
    },
  ];

  for (const item of items) {
    const created = await prisma.item.upsert({
      where: { name: item.name },
      update: item,
      create: item,
    });
    console.log(`✅ Created/Updated item: ${created.name} (ID: ${created.id})`);
  }

  // Create a test user with balance
  const testUser = await prisma.user.upsert({
    where: { email: "test@aidogg.app" },
    update: {
      doggBalance: 10000,
    },
    create: {
      name: "Test User",
      email: "test@aidogg.app",
      telegramId: "999999999",
      doggBalance: 10000,
      tonWalletAddress: "UQTest-Wallet-Address",
    },
  });

  console.log(
    `\n✅ Created/Updated test user: ${testUser.name} (ID: ${testUser.id})`
  );
  console.log(`   Balance: ${testUser.doggBalance} $DOGG`);

  console.log("\n🎉 Database seeding completed!\n");
  console.log("Test Data Summary:");
  console.log(`- Items: ${items.length}`);
  console.log(`- Test User ID: ${testUser.id}`);
  console.log(`- Test User Balance: ${testUser.doggBalance} $DOGG`);
}

main()
  .catch((e) => {
    console.error("❌ Error seeding database:", e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });

import "dotenv/config";
import { PrismaClient } from "@prisma/client";
import { PrismaPg } from "@prisma/adapter-pg";
import * as bcrypt from "bcrypt";

type RestaurantSeed = {
  key: string;
  name: string;
  city: string;
  addressText: string;
  phone: string;
  email: string;
  minOrderAmount: number;
  deliveryFee: number;
  workingHours: Array<{
    day: number;
    opensAt: string;
    closesAt: string;
    isClosed?: boolean;
  }>;
  categories: Array<{
    name: string;
    items: Array<{
      name: string;
      description: string;
      price: number;
      weightGrams: number;
      estimatedCookTime: number;
    }>;
  }>;
};

const SALT_ROUNDS = 10;
const PASSWORD = "Password123!";

const PRIMARY_ADMIN = { email: "admin@localeats.test", role: "ADMIN" as const };
const PRIMARY_CUSTOMER = {
  email: "customer@localeats.test",
  role: "CUSTOMER" as const,
};
const PRIMARY_COURIERS = [
  { email: "courier@localeats.test", displayName: "Courier One" },
  { email: "courier2@localeats.test", displayName: "Courier Two" },
  { email: "courier3@localeats.test", displayName: "Courier Three" },
];

const RESTAURANTS: RestaurantSeed[] = [
  {
    key: "green-bowl",
    name: "Green Bowl",
    city: "Kyiv",
    addressText: "Velyka Vasylkivska 12, Kyiv",
    phone: "+380441000101",
    email: "green.bowl@localeats.test",
    minOrderAmount: 150,
    deliveryFee: 49,
    workingHours: [
      { day: 1, opensAt: "08:00", closesAt: "22:30" },
      { day: 2, opensAt: "08:00", closesAt: "22:30" },
      { day: 3, opensAt: "08:00", closesAt: "22:30" },
      { day: 4, opensAt: "08:00", closesAt: "22:30" },
      { day: 5, opensAt: "08:00", closesAt: "23:00" },
      { day: 6, opensAt: "08:30", closesAt: "23:00" },
      { day: 7, opensAt: "09:00", closesAt: "22:00" },
    ],
    categories: [
      {
        name: "Bowls",
        items: [
          {
            name: "Боул з тунцем",
            description: "Тунець, рис, авокадо, огірок.",
            price: 239,
            weightGrams: 360,
            estimatedCookTime: 15,
          },
          {
            name: "Боул з куркою",
            description: "Курка гриль, рис, овочі.",
            price: 219,
            weightGrams: 380,
            estimatedCookTime: 16,
          },
        ],
      },
      {
        name: "Salads",
        items: [
          {
            name: "Цезар",
            description: "Салат романо, курка, пармезан.",
            price: 189,
            weightGrams: 300,
            estimatedCookTime: 12,
          },
          {
            name: "Салат з креветкою",
            description: "Мікс салату, креветка, соус.",
            price: 209,
            weightGrams: 280,
            estimatedCookTime: 14,
          },
        ],
      },
    ],
  },
  {
    key: "pizza-misto",
    name: "Pizza Misto",
    city: "Kyiv",
    addressText: "Saksahanskoho 20, Kyiv",
    phone: "+380441000102",
    email: "pizza.misto@localeats.test",
    minOrderAmount: 180,
    deliveryFee: 49,
    workingHours: [
      { day: 1, opensAt: "09:00", closesAt: "23:00" },
      { day: 2, opensAt: "09:00", closesAt: "23:00" },
      { day: 3, opensAt: "09:00", closesAt: "23:00" },
      { day: 4, opensAt: "09:00", closesAt: "23:00" },
      { day: 5, opensAt: "09:00", closesAt: "23:30" },
      { day: 6, opensAt: "09:00", closesAt: "23:30" },
      { day: 7, opensAt: "10:00", closesAt: "22:30" },
    ],
    categories: [
      {
        name: "Pizza",
        items: [
          {
            name: "Пепероні",
            description: "Класична піца з пепероні.",
            price: 259,
            weightGrams: 520,
            estimatedCookTime: 20,
          },
          {
            name: "Маргарита",
            description: "Томатний соус, моцарела, базилік.",
            price: 219,
            weightGrams: 500,
            estimatedCookTime: 18,
          },
        ],
      },
      {
        name: "Pasta",
        items: [
          {
            name: "Карбонара",
            description: "Паста з вершковим соусом і беконом.",
            price: 199,
            weightGrams: 340,
            estimatedCookTime: 16,
          },
          {
            name: "Болоньєзе",
            description: "Паста з м’ясним соусом.",
            price: 205,
            weightGrams: 350,
            estimatedCookTime: 17,
          },
        ],
      },
    ],
  },
  {
    key: "sushi-lane",
    name: "Sushi Lane",
    city: "Kyiv",
    addressText: "Zhylianska 44, Kyiv",
    phone: "+380441000103",
    email: "sushi.lane@localeats.test",
    minOrderAmount: 220,
    deliveryFee: 49,
    workingHours: [
      { day: 1, opensAt: "10:00", closesAt: "22:30" },
      { day: 2, opensAt: "10:00", closesAt: "22:30" },
      { day: 3, opensAt: "10:00", closesAt: "22:30" },
      { day: 4, opensAt: "10:00", closesAt: "22:30" },
      { day: 5, opensAt: "10:00", closesAt: "23:00" },
      { day: 6, opensAt: "10:00", closesAt: "23:00" },
      { day: 7, opensAt: "10:30", closesAt: "22:00" },
    ],
    categories: [
      {
        name: "Rolls",
        items: [
          {
            name: "Філадельфія",
            description: "Лосось, сир, огірок.",
            price: 289,
            weightGrams: 280,
            estimatedCookTime: 18,
          },
          {
            name: "Каліфорнія",
            description: "Краб, авокадо, огірок.",
            price: 269,
            weightGrams: 270,
            estimatedCookTime: 18,
          },
          {
            name: "Дракон рол",
            description: "Рол з вугрем, авокадо та соусом унагі.",
            price: 309,
            weightGrams: 290,
            estimatedCookTime: 20,
          },
          {
            name: "Футомакі з лососем",
            description: "Великий рол з лососем, огірком і сиром.",
            price: 279,
            weightGrams: 300,
            estimatedCookTime: 19,
          },
        ],
      },
      {
        name: "Sets",
        items: [
          {
            name: "Сет №1",
            description: "Асорті ролів на компанію.",
            price: 649,
            weightGrams: 820,
            estimatedCookTime: 25,
          },
          {
            name: "Сет №2",
            description: "Великий сет з 4 видів ролів.",
            price: 729,
            weightGrams: 900,
            estimatedCookTime: 28,
          },
        ],
      },
    ],
  },
  {
    key: "burger-port",
    name: "Burger Port",
    city: "Kyiv",
    addressText: "Yaroslaviv Val 8, Kyiv",
    phone: "+380441000104",
    email: "burger.port@localeats.test",
    minOrderAmount: 160,
    deliveryFee: 49,
    workingHours: [
      { day: 1, opensAt: "09:30", closesAt: "22:30" },
      { day: 2, opensAt: "09:30", closesAt: "22:30" },
      { day: 3, opensAt: "09:30", closesAt: "22:30" },
      { day: 4, opensAt: "09:30", closesAt: "22:30" },
      { day: 5, opensAt: "09:30", closesAt: "23:00" },
      { day: 6, opensAt: "09:30", closesAt: "23:00" },
      { day: 7, opensAt: "10:00", closesAt: "22:00" },
    ],
    categories: [
      {
        name: "Burgers",
        items: [
          {
            name: "Подвійний бургер",
            description: "Яловичина, сир, соус.",
            price: 229,
            weightGrams: 360,
            estimatedCookTime: 14,
          },
          {
            name: "Чізбургер",
            description: "Класичний чізбургер.",
            price: 199,
            weightGrams: 320,
            estimatedCookTime: 12,
          },
        ],
      },
      {
        name: "Snacks",
        items: [
          {
            name: "Картопля фрі",
            description: "Хрустка картопля фрі.",
            price: 99,
            weightGrams: 180,
            estimatedCookTime: 8,
          },
          {
            name: "Нагетси",
            description: "Курячі нагетси, 8 шт.",
            price: 129,
            weightGrams: 200,
            estimatedCookTime: 10,
          },
        ],
      },
    ],
  },
  {
    key: "wok-republic",
    name: "Wok Republic",
    city: "Kyiv",
    addressText: "Basseina 5A, Kyiv",
    phone: "+380441000105",
    email: "wok.republic@localeats.test",
    minOrderAmount: 170,
    deliveryFee: 49,
    workingHours: [
      { day: 1, opensAt: "10:00", closesAt: "22:30" },
      { day: 2, opensAt: "10:00", closesAt: "22:30" },
      { day: 3, opensAt: "10:00", closesAt: "22:30" },
      { day: 4, opensAt: "10:00", closesAt: "22:30" },
      { day: 5, opensAt: "10:00", closesAt: "23:00" },
      { day: 6, opensAt: "10:00", closesAt: "23:00" },
      { day: 7, opensAt: "10:30", closesAt: "22:00" },
    ],
    categories: [
      {
        name: "Wok",
        items: [
          {
            name: "Смажений рис з креветкою",
            description: "Рис, креветки, овочі.",
            price: 209,
            weightGrams: 330,
            estimatedCookTime: 14,
          },
          {
            name: "Локшина з куркою",
            description: "Пшенична локшина, курка.",
            price: 199,
            weightGrams: 340,
            estimatedCookTime: 14,
          },
        ],
      },
      {
        name: "Soups",
        items: [
          {
            name: "Том ям",
            description: "Гострий суп з морепродуктами.",
            price: 189,
            weightGrams: 320,
            estimatedCookTime: 12,
          },
          {
            name: "Рамен",
            description: "Суп з локшиною і свининою.",
            price: 195,
            weightGrams: 360,
            estimatedCookTime: 13,
          },
        ],
      },
    ],
  },
  {
    key: "khinkali-house",
    name: "Khinkali House",
    city: "Kyiv",
    addressText: "Lva Tolstoho 3, Kyiv",
    phone: "+380441000106",
    email: "khinkali.house@localeats.test",
    minOrderAmount: 160,
    deliveryFee: 49,
    workingHours: [
      { day: 1, opensAt: "10:30", closesAt: "22:00" },
      { day: 2, opensAt: "10:30", closesAt: "22:00" },
      { day: 3, opensAt: "10:30", closesAt: "22:00" },
      { day: 4, opensAt: "10:30", closesAt: "22:00" },
      { day: 5, opensAt: "10:30", closesAt: "22:30" },
      { day: 6, opensAt: "10:30", closesAt: "22:30" },
      { day: 7, opensAt: "11:00", closesAt: "21:30" },
    ],
    categories: [
      {
        name: "Main",
        items: [
          {
            name: "Хінкалі класичні 5 шт",
            description: "Хінкалі зі свининою та яловичиною.",
            price: 199,
            weightGrams: 370,
            estimatedCookTime: 18,
          },
          {
            name: "Хачапурі по-аджарськи",
            description: "Тісто, сир, яйце.",
            price: 219,
            weightGrams: 420,
            estimatedCookTime: 20,
          },
        ],
      },
    ],
  },
  {
    key: "taco-norte",
    name: "Taco Norte",
    city: "Kyiv",
    addressText: "Shota Rustaveli 15, Kyiv",
    phone: "+380441000107",
    email: "taco.norte@localeats.test",
    minOrderAmount: 140,
    deliveryFee: 49,
    workingHours: [
      { day: 1, opensAt: "09:00", closesAt: "22:00" },
      { day: 2, opensAt: "09:00", closesAt: "22:00" },
      { day: 3, opensAt: "09:00", closesAt: "22:00" },
      { day: 4, opensAt: "09:00", closesAt: "22:00" },
      { day: 5, opensAt: "09:00", closesAt: "22:30" },
      { day: 6, opensAt: "09:00", closesAt: "22:30" },
      { day: 7, opensAt: "10:00", closesAt: "21:30" },
    ],
    categories: [
      {
        name: "Tacos",
        items: [
          {
            name: "Тако з яловичиною",
            description: "Тако з яловичиною і соусом.",
            price: 159,
            weightGrams: 240,
            estimatedCookTime: 11,
          },
          {
            name: "Тако з куркою",
            description: "Тако з куркою та сиром.",
            price: 149,
            weightGrams: 230,
            estimatedCookTime: 10,
          },
        ],
      },
    ],
  },
  {
    key: "sweet-cloud",
    name: "Sweet Cloud",
    city: "Kyiv",
    addressText: "Antonovycha 33, Kyiv",
    phone: "+380441000108",
    email: "sweet.cloud@localeats.test",
    minOrderAmount: 120,
    deliveryFee: 49,
    workingHours: [
      { day: 1, opensAt: "08:30", closesAt: "21:30" },
      { day: 2, opensAt: "08:30", closesAt: "21:30" },
      { day: 3, opensAt: "08:30", closesAt: "21:30" },
      { day: 4, opensAt: "08:30", closesAt: "21:30" },
      { day: 5, opensAt: "08:30", closesAt: "22:00" },
      { day: 6, opensAt: "09:00", closesAt: "22:00" },
      { day: 7, opensAt: "09:00", closesAt: "21:00" },
    ],
    categories: [
      {
        name: "Desserts",
        items: [
          {
            name: "Чізкейк класичний",
            description: "Ніжний чізкейк.",
            price: 129,
            weightGrams: 160,
            estimatedCookTime: 6,
          },
          {
            name: "Тірамісу",
            description: "Класичний італійський десерт.",
            price: 139,
            weightGrams: 170,
            estimatedCookTime: 6,
          },
        ],
      },
    ],
  },
];

const RESTAURANT_COVER_BY_NAME: Record<string, string> = {
  "Green Bowl":
    "https://images.unsplash.com/photo-1540420773420-3366772f4999?auto=format&fit=crop&w=1200&q=80",
  "Pizza Misto":
    "https://images.unsplash.com/photo-1513104890138-7c749659a591?auto=format&fit=crop&w=1200&q=80",
  "Sushi Lane":
    "https://images.unsplash.com/photo-1579871494447-9811cf80d66c?auto=format&fit=crop&w=1200&q=80",
  "Burger Port":
    "https://images.unsplash.com/photo-1568901346375-23c9450c58cd?auto=format&fit=crop&w=1200&q=80",
  "Wok Republic":
    "https://images.unsplash.com/photo-1512058564366-18510be2db19?auto=format&fit=crop&w=1200&q=80",
  "Khinkali House":
    "https://images.unsplash.com/photo-1625944525903-b5f26d84be4f?auto=format&fit=crop&w=1200&q=80",
  "Taco Norte":
    "https://images.unsplash.com/photo-1599974579688-8dbdd335c77f?auto=format&fit=crop&w=1200&q=80",
  "Sweet Cloud":
    "https://images.unsplash.com/photo-1565958011703-44f9829ba187?auto=format&fit=crop&w=1200&q=80",
};

const DISH_IMAGE_BY_NAME: Record<string, string> = {
  "Боул з тунцем":
    "https://images.unsplash.com/photo-1547592180-85f173990554?auto=format&fit=crop&w=700&q=80",
  "Боул з куркою":
    "https://images.unsplash.com/photo-1512621776951-a57141f2eefd?auto=format&fit=crop&w=700&q=80",
  Цезар:
    "https://images.unsplash.com/photo-1550304943-4f24f54ddde9?auto=format&fit=crop&w=700&q=80",
  "Салат з креветкою":
    "https://images.unsplash.com/photo-1546069901-ba9599a7e63c?auto=format&fit=crop&w=700&q=80",
  Пепероні:
    "https://images.unsplash.com/photo-1628840042765-356cda07504e?auto=format&fit=crop&w=700&q=80",
  Маргарита:
    "https://images.unsplash.com/photo-1604382354936-07c5d9983bd3?auto=format&fit=crop&w=700&q=80",
  Карбонара:
    "https://images.unsplash.com/photo-1612874742237-6526221588e3?auto=format&fit=crop&w=700&q=80",
  Болоньєзе:
    "https://images.unsplash.com/photo-1622973536968-3ead9e780960?auto=format&fit=crop&w=700&q=80",
  Філадельфія:
    "https://images.unsplash.com/photo-1553621042-f6e147245754?auto=format&fit=crop&w=700&q=80",
  Каліфорнія:
    "https://images.unsplash.com/photo-1611143669185-af224c5e3252?auto=format&fit=crop&w=700&q=80",
  "Дракон рол":
    "https://images.unsplash.com/photo-1617196034796-73dfa7b1fd56?auto=format&fit=crop&w=700&q=80",
  "Футомакі з лососем":
    "https://images.unsplash.com/photo-1579871494447-9811cf80d66c?auto=format&fit=crop&w=700&q=80",
  "Сет №1":
    "https://images.pexels.com/photos/11783273/pexels-photo-11783273.jpeg?auto=compress&cs=tinysrgb&w=700",
  "Сет №2":
    "https://images.pexels.com/photos/36292344/pexels-photo-36292344.jpeg?auto=compress&cs=tinysrgb&w=700",
  "Подвійний бургер":
    "https://images.unsplash.com/photo-1550547660-d9450f859349?auto=format&fit=crop&w=700&q=80",
  Чізбургер:
    "https://images.unsplash.com/photo-1571091718767-18b5b1457add?auto=format&fit=crop&w=700&q=80",
  "Картопля фрі":
    "https://images.unsplash.com/photo-1576107232684-1279f390859f?auto=format&fit=crop&w=700&q=80",
  Нагетси:
    "https://images.unsplash.com/photo-1562967914-608f82629710?auto=format&fit=crop&w=700&q=80",
  "Смажений рис з креветкою":
    "https://images.unsplash.com/photo-1559847844-5315695dadae?auto=format&fit=crop&w=700&q=80&v=20260527",
  "Локшина з куркою":
    "https://images.unsplash.com/photo-1473093295043-cdd812d0e601?auto=format&fit=crop&w=700&q=80",
  "Том ям":
    "https://images.unsplash.com/photo-1626200419199-391ae4be7a41?auto=format&fit=crop&w=700&q=80",
  Рамен:
    "https://upload.wikimedia.org/wikipedia/commons/thumb/2/23/Ramen%2C_sopa_de_fideus.jpg/1280px-Ramen%2C_sopa_de_fideus.jpg",
  "Хінкалі класичні 5 шт":
    "https://images.unsplash.com/photo-1633436375795-12b3b339712f?auto=format&fit=crop&w=700&q=80",
  "Хачапурі по-аджарськи":
    "https://images.unsplash.com/photo-1658841697853-4d8f696ea7b7?auto=format&fit=crop&w=700&q=80",
  "Тако з яловичиною":
    "https://images.unsplash.com/photo-1552332386-f8dd00dc2f85?auto=format&fit=crop&w=700&q=80&v=20260527",
  "Тако з куркою":
    "https://vigorspices.com.ua/wp-content/uploads/2023/07/kuryachi-tako-scaled.jpeg",
  "Чізкейк класичний":
    "https://images.unsplash.com/photo-1533134242443-d4fd215305ad?auto=format&fit=crop&w=700&q=80",
  Тірамісу:
    "https://images.unsplash.com/photo-1571877227200-a0d98ea607e9?auto=format&fit=crop&w=700&q=80",
};

function managerEmailByKey(key: string): string {
  return `manager.${key}@localeats.test`;
}

async function upsertUser(
  prisma: PrismaClient,
  email: string,
  role: "ADMIN" | "CUSTOMER" | "RESTAURANT_MANAGER" | "COURIER",
  passwordHash: string,
) {
  return prisma.user.upsert({
    where: { email },
    update: { role, status: "ACTIVE", passwordHash },
    create: { email, role, status: "ACTIVE", passwordHash },
  });
}

async function main() {
  const adapter = new PrismaPg({ connectionString: process.env.DATABASE_URL! });
  const prisma = new (PrismaClient as any)({ adapter }) as PrismaClient;

  try {
    const passwordHash = await bcrypt.hash(PASSWORD, SALT_ROUNDS);

    const adminUser = await upsertUser(
      prisma,
      PRIMARY_ADMIN.email,
      PRIMARY_ADMIN.role,
      passwordHash,
    );
    const customerUser = await upsertUser(
      prisma,
      PRIMARY_CUSTOMER.email,
      PRIMARY_CUSTOMER.role,
      passwordHash,
    );

    const customerProfile = await prisma.customerProfile.upsert({
      where: { userId: customerUser.id },
      update: { displayName: "Main Customer" },
      create: { userId: customerUser.id, displayName: "Main Customer" },
    });

    const existingAddress = await prisma.customerAddress.findFirst({
      where: { customerId: customerProfile.id },
    });
    if (!existingAddress) {
      await prisma.customerAddress.create({
        data: {
          customerId: customerProfile.id,
          label: "Home",
          city: "Kyiv",
          street: "Khreshchatyk",
          building: "1",
          apartment: "10",
          isDefault: true,
        },
      });
    }

    const courierAccounts: Array<{ email: string; profileId: string }> = [];
    for (const courier of PRIMARY_COURIERS) {
      const courierUser = await upsertUser(
        prisma,
        courier.email,
        "COURIER",
        passwordHash,
      );
      const profile = await prisma.courierProfile.upsert({
        where: { userId: courierUser.id },
        update: {
          displayName: courier.displayName,
          verificationStatus: "VERIFIED",
          verifiedAt: new Date(),
          profileStatus: "ACTIVE",
          availabilityStatus: "ONLINE",
          vehicleType: "BICYCLE",
          deliveryRadiusKm: 10,
        },
        create: {
          userId: courierUser.id,
          displayName: courier.displayName,
          verificationStatus: "VERIFIED",
          verifiedAt: new Date(),
          profileStatus: "ACTIVE",
          availabilityStatus: "ONLINE",
          vehicleType: "BICYCLE",
          deliveryRadiusKm: 10,
        },
      });
      courierAccounts.push({ email: courier.email, profileId: profile.id });
    }

    const managerAccounts: Array<{ restaurant: string; email: string }> = [];

    for (const rest of RESTAURANTS) {
      const managerEmail = managerEmailByKey(rest.key);
      const managerUser = await upsertUser(
        prisma,
        managerEmail,
        "RESTAURANT_MANAGER",
        passwordHash,
      );

      const existingRestaurant = await prisma.restaurant.findFirst({
        where: { OR: [{ email: rest.email }, { name: rest.name }] },
      });
      const restaurant = existingRestaurant
        ? await prisma.restaurant.update({
            where: { id: existingRestaurant.id },
            data: {
              name: rest.name,
              cuisine:
                rest.name === "Green Bowl"
                  ? "Здорова їжа"
                  : rest.name.includes("Pizza")
                    ? "Італійська"
                    : rest.name.includes("Sushi")
                      ? "Японська"
                      : rest.name.includes("Khinkali")
                        ? "Грузинська"
                        : "Інша кухня",
              description: `${rest.name} demo restaurant`,
              coverUrl: RESTAURANT_COVER_BY_NAME[rest.name] ?? null,
              city: rest.city,
              addressText: rest.addressText,
              phone: rest.phone,
              email: rest.email,
              verificationStatus: "VERIFIED",
              verifiedAt: new Date(),
              status: "ACTIVE",
              minOrderAmount: rest.minOrderAmount,
              deliveryFee: rest.deliveryFee,
            },
          })
        : await prisma.restaurant.create({
            data: {
              name: rest.name,
              cuisine:
                rest.name === "Green Bowl"
                  ? "Здорова їжа"
                  : rest.name.includes("Pizza")
                    ? "Італійська"
                    : rest.name.includes("Sushi")
                      ? "Японська"
                      : rest.name.includes("Khinkali")
                        ? "Грузинська"
                        : "Інша кухня",
              description: `${rest.name} demo restaurant`,
              coverUrl: RESTAURANT_COVER_BY_NAME[rest.name] ?? null,
              city: rest.city,
              addressText: rest.addressText,
              phone: rest.phone,
              email: rest.email,
              verificationStatus: "VERIFIED",
              verifiedAt: new Date(),
              status: "ACTIVE",
              minOrderAmount: rest.minOrderAmount,
              deliveryFee: rest.deliveryFee,
            },
          });

      await prisma.restaurantStaff.upsert({
        where: {
          uq_restaurant_staff_restaurant_user: {
            restaurantId: restaurant.id,
            userId: managerUser.id,
          },
        },
        update: { role: "OWNER" },
        create: {
          restaurantId: restaurant.id,
          userId: managerUser.id,
          role: "OWNER",
        },
      });

      for (const wh of rest.workingHours) {
        await prisma.restaurantWorkingHour.upsert({
          where: {
            uq_restaurant_working_hours_day: {
              restaurantId: restaurant.id,
              dayOfWeek: wh.day,
            },
          },
          update: {
            opensAt: wh.opensAt,
            closesAt: wh.closesAt,
            isClosed: wh.isClosed ?? false,
          },
          create: {
            restaurantId: restaurant.id,
            dayOfWeek: wh.day,
            opensAt: wh.opensAt,
            closesAt: wh.closesAt,
            isClosed: wh.isClosed ?? false,
          },
        });
      }

      let categoryPosition = 1;
      for (const category of rest.categories) {
        const existingCategory = await prisma.menuCategory.findFirst({
          where: {
            restaurantId: restaurant.id,
            name: category.name,
          },
        });
        const categoryRow = existingCategory
          ? await prisma.menuCategory.update({
              where: { id: existingCategory.id },
              data: {
                position: categoryPosition,
                isActive: true,
              },
            })
          : await prisma.menuCategory.create({
              data: {
                restaurantId: restaurant.id,
                name: category.name,
                position: categoryPosition,
                isActive: true,
              },
            });
        categoryPosition += 1;

        for (const item of category.items) {
          const existingItem = await prisma.menuItem.findFirst({
            where: { restaurantId: restaurant.id, name: item.name },
          });
          if (existingItem) {
            await prisma.menuItem.update({
              where: { id: existingItem.id },
              data: {
                categoryId: categoryRow.id,
                description: item.description,
                imageUrl: DISH_IMAGE_BY_NAME[item.name] ?? null,
                price: item.price,
                status: "AVAILABLE",
                weightGrams: item.weightGrams,
                estimatedCookTime: item.estimatedCookTime,
                isPopular: true,
              },
            });
          } else {
            await prisma.menuItem.create({
              data: {
                restaurantId: restaurant.id,
                categoryId: categoryRow.id,
                name: item.name,
                description: item.description,
                imageUrl: DISH_IMAGE_BY_NAME[item.name] ?? null,
                price: item.price,
                status: "AVAILABLE",
                weightGrams: item.weightGrams,
                estimatedCookTime: item.estimatedCookTime,
                isPopular: true,
              },
            });
          }
        }
      }

      // Keep menu strictly in sync with the seed config.
      const expectedCategoryNames = new Set(
        rest.categories.map((category) => category.name),
      );
      const expectedItemNames = new Set(
        rest.categories.flatMap((category) =>
          category.items.map((item) => item.name),
        ),
      );

      await prisma.menuItem.deleteMany({
        where: {
          restaurantId: restaurant.id,
          name: { notIn: Array.from(expectedItemNames) },
        },
      });

      await prisma.menuCategory.deleteMany({
        where: {
          restaurantId: restaurant.id,
          name: { notIn: Array.from(expectedCategoryNames) },
        },
      });

      managerAccounts.push({ restaurant: rest.name, email: managerEmail });
    }

    console.log("\nSeed completed.");
    console.log(`\nPassword for all seeded accounts: ${PASSWORD}`);
    console.log("\nAdmin:");
    console.log(`  ${PRIMARY_ADMIN.email}`);
    console.log("\nCustomer:");
    console.log(`  ${PRIMARY_CUSTOMER.email}`);
    console.log("\nCouriers:");
    for (const courier of courierAccounts) {
      console.log(`  ${courier.email} (profile: ${courier.profileId})`);
    }
    console.log("\nManagers by restaurant:");
    for (const manager of managerAccounts) {
      console.log(`  ${manager.restaurant}: ${manager.email}`);
    }
  } finally {
    await (prisma as any).$disconnect();
  }
}

main().catch((err) => {
  console.error("Seed failed:", err);
  process.exit(1);
});

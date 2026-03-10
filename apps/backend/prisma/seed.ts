import {
  DeliveryMode,
  EquipmentCategory,
  EquipmentCondition,
  FuelPolicy,
  OwnerType,
  Prisma,
  PrismaClient,
  UserRole
} from "@prisma/client";

const prisma = new PrismaClient();

interface OwnerSeed {
  fullName: string;
  phone: string;
  baseLocationText: string;
  ownerType: OwnerType;
}

interface CategorySeedConfig {
  category: EquipmentCategory;
  titles: string[];
  locations: string[];
  ratesCentsPerHour: number[];
  deliveryMode: DeliveryMode;
  deliveryFeesDollars: string[];
  minBookingHours: number;
  requiresOperator: boolean;
  condition: EquipmentCondition;
  fuelPolicy: FuelPolicy;
  photoQuery: string;
}

interface SeedEquipmentItem {
  category: EquipmentCategory;
  title: string;
  description: string;
  brand: string;
  model: string;
  year: number;
  condition: EquipmentCondition;
  locationText: string;
  deliveryMode: DeliveryMode;
  deliveryFee: Prisma.Decimal | null;
  requiresOperator: boolean;
  fuelPolicy: FuelPolicy;
  minBookingHours: number;
  baseRateCentsPerHour: number;
  ownerPhone: string;
  photoUrl: string;
}

const OWNERS: OwnerSeed[] = [
  {
    fullName: "Green Valley Equipment Ltd.",
    phone: "14165551001",
    baseLocationText: "Guelph, Ontario",
    ownerType: OwnerType.BUSINESS
  },
  {
    fullName: "Maple Ridge Agri Rentals",
    phone: "14165551002",
    baseLocationText: "London, Ontario",
    ownerType: OwnerType.BUSINESS
  },
  {
    fullName: "Northfield Farm Machines",
    phone: "14165551003",
    baseLocationText: "Kitchener, Ontario",
    ownerType: OwnerType.BUSINESS
  },
  {
    fullName: "Prairie Point Equipment",
    phone: "14165551004",
    baseLocationText: "Ottawa, Ontario",
    ownerType: OwnerType.BUSINESS
  },
  {
    fullName: "Lakeside Tractor Services",
    phone: "14165551005",
    baseLocationText: "Hamilton, Ontario",
    ownerType: OwnerType.INDIVIDUAL
  },
  {
    fullName: "Durham Agri Fleet",
    phone: "14165551006",
    baseLocationText: "Oshawa, Ontario",
    ownerType: OwnerType.BUSINESS
  }
];

const CATEGORY_CONFIGS: CategorySeedConfig[] = [
  {
    category: EquipmentCategory.TRACTOR,
    titles: [
      "John Deere 6120M Utility Tractor",
      "New Holland T5.120 Field Tractor",
      "Case IH Farmall 110A",
      "Massey Ferguson 5711 Dyna-4",
      "Kubota M6-131 Deluxe",
      "Deutz-Fahr 6155 Tractor"
    ],
    locations: ["Guelph, Ontario", "London, Ontario", "Kitchener, Ontario", "Cambridge, Ontario", "Woodstock, Ontario", "Brantford, Ontario"],
    ratesCentsPerHour: [9800, 9600, 10200, 9400, 10600, 9900],
    deliveryMode: DeliveryMode.OWNER_DELIVERS,
    deliveryFeesDollars: ["35.00", "30.00", "32.00", "29.00", "34.00", "31.00"],
    minBookingHours: 2,
    requiresOperator: false,
    condition: EquipmentCondition.GOOD,
    fuelPolicy: FuelPolicy.RENTER_PAYS,
    photoQuery: "farm tractor closeup"
  },
  {
    category: EquipmentCategory.ROTAVATOR,
    titles: [
      "Shaktiman 6FT Rotavator",
      "Mahindra Gyrovator 7FT",
      "FieldKing RT 6.5 Rotavator",
      "Landforce RX Rotary Tiller",
      "Kverneland NG-H Rotavator",
      "Maschio B 205 Rotary Tiller"
    ],
    locations: ["Niagara, Ontario", "Burlington, Ontario", "Milton, Ontario", "St. Catharines, Ontario", "Orangeville, Ontario", "Barrie, Ontario"],
    ratesCentsPerHour: [5200, 5400, 5000, 5600, 5800, 5500],
    deliveryMode: DeliveryMode.PICKUP_ONLY,
    deliveryFeesDollars: ["0.00", "0.00", "0.00", "0.00", "0.00", "0.00"],
    minBookingHours: 2,
    requiresOperator: false,
    condition: EquipmentCondition.GOOD,
    fuelPolicy: FuelPolicy.RENTER_PAYS,
    photoQuery: "rotavator rotary tiller equipment"
  },
  {
    category: EquipmentCategory.HARVESTER,
    titles: [
      "John Deere S770 Harvester",
      "Case IH Axial-Flow 7150",
      "New Holland CR7.90 Combine",
      "CLAAS LEXION 670",
      "Massey Ferguson Ideal 8T",
      "Gleaner S98 Combine"
    ],
    locations: ["Ottawa, Ontario", "Kingston, Ontario", "Belleville, Ontario", "Cornwall, Ontario", "Peterborough, Ontario", "Lindsay, Ontario"],
    ratesCentsPerHour: [19800, 20500, 19400, 21200, 20800, 20100],
    deliveryMode: DeliveryMode.OWNER_DELIVERS,
    deliveryFeesDollars: ["55.00", "60.00", "58.00", "62.00", "59.00", "57.00"],
    minBookingHours: 4,
    requiresOperator: true,
    condition: EquipmentCondition.GOOD,
    fuelPolicy: FuelPolicy.RENTER_PAYS,
    photoQuery: "combine harvester machine"
  },
  {
    category: EquipmentCategory.THRESHER,
    titles: [
      "AgriMax Grain Thresher 450",
      "PowerThresh Pro 500",
      "FieldClean Turbo Thresher",
      "HarvestMate 420 Separator",
      "PrairieFlow Thresher XT",
      "GrainCut Compact Thresher"
    ],
    locations: ["Sudbury, Ontario", "Timmins, Ontario", "North Bay, Ontario", "Sault Ste. Marie, Ontario", "Thunder Bay, Ontario", "Kenora, Ontario"],
    ratesCentsPerHour: [7800, 7600, 8000, 7400, 8200, 7900],
    deliveryMode: DeliveryMode.OWNER_DELIVERS,
    deliveryFeesDollars: ["45.00", "42.00", "48.00", "41.00", "50.00", "44.00"],
    minBookingHours: 3,
    requiresOperator: true,
    condition: EquipmentCondition.FAIR,
    fuelPolicy: FuelPolicy.OWNER_PAYS,
    photoQuery: "grain thresher agricultural machine"
  },
  {
    category: EquipmentCategory.SPRAYER,
    titles: [
      "John Deere R4045 Sprayer",
      "Hardi Navigator 4000",
      "Case IH Patriot 3250",
      "Miller Nitro 7310",
      "Bargam Grimpeur 4000",
      "AgriMist 1200 Boom Sprayer"
    ],
    locations: ["Mississauga, Ontario", "Brampton, Ontario", "Vaughan, Ontario", "Markham, Ontario", "Richmond Hill, Ontario", "Pickering, Ontario"],
    ratesCentsPerHour: [4800, 5200, 5100, 5500, 5300, 5000],
    deliveryMode: DeliveryMode.OWNER_DELIVERS,
    deliveryFeesDollars: ["28.00", "30.00", "32.00", "35.00", "31.00", "29.00"],
    minBookingHours: 2,
    requiresOperator: false,
    condition: EquipmentCondition.GOOD,
    fuelPolicy: FuelPolicy.INCLUDED,
    photoQuery: "farm sprayer boom equipment"
  },
  {
    category: EquipmentCategory.TROLLEY,
    titles: [
      "FarmPro 10T Trolley",
      "AgriHaul Tandem Trolley",
      "HarvestLine 8T Trailer",
      "HeavyHaul Farm Wagon 12T",
      "RuralMove Steel Trolley",
      "FieldRunner Produce Trailer"
    ],
    locations: ["Oshawa, Ontario", "Whitby, Ontario", "Ajax, Ontario", "Clarington, Ontario", "Cobourg, Ontario", "Port Hope, Ontario"],
    ratesCentsPerHour: [3600, 3900, 3500, 4100, 3700, 3800],
    deliveryMode: DeliveryMode.PICKUP_ONLY,
    deliveryFeesDollars: ["0.00", "0.00", "0.00", "0.00", "0.00", "0.00"],
    minBookingHours: 2,
    requiresOperator: false,
    condition: EquipmentCondition.GOOD,
    fuelPolicy: FuelPolicy.INCLUDED,
    photoQuery: "farm trolley trailer wagon"
  },
  {
    category: EquipmentCategory.OTHER,
    titles: [
      "Krone Round Baler 1250",
      "Great Plains Seeder 3P600",
      "Lemken Disc Harrow Rubin",
      "Land Pride Post Hole Digger",
      "Vaderstad Carrier Cultivator",
      "ManureBoss Spreader 3000"
    ],
    locations: ["Waterloo, Ontario", "Elmira, Ontario", "Listowel, Ontario", "Stratford, Ontario", "St. Thomas, Ontario", "Leamington, Ontario"],
    ratesCentsPerHour: [6200, 6800, 7100, 5900, 7400, 6600],
    deliveryMode: DeliveryMode.OWNER_DELIVERS,
    deliveryFeesDollars: ["26.00", "30.00", "33.00", "25.00", "34.00", "29.00"],
    minBookingHours: 2,
    requiresOperator: false,
    condition: EquipmentCondition.GOOD,
    fuelPolicy: FuelPolicy.RENTER_PAYS,
    photoQuery: "agricultural implement equipment"
  }
];

function toDataUri(svg: string): string {
  return `data:image/svg+xml;charset=UTF-8,${encodeURIComponent(svg)}`;
}

function categoryPalette(category: EquipmentCategory): { bgA: string; bgB: string; accent: string } {
  switch (category) {
    case EquipmentCategory.TRACTOR:
      return { bgA: "#2e5b3b", bgB: "#5da271", accent: "#f3e29c" };
    case EquipmentCategory.ROTAVATOR:
      return { bgA: "#6a3f1f", bgB: "#b56b36", accent: "#f8d8a3" };
    case EquipmentCategory.HARVESTER:
      return { bgA: "#204a6b", bgB: "#4c82a8", accent: "#c7e7ff" };
    case EquipmentCategory.THRESHER:
      return { bgA: "#513452", bgB: "#8b5d8e", accent: "#f0d8f3" };
    case EquipmentCategory.SPRAYER:
      return { bgA: "#2f5c5a", bgB: "#4f928e", accent: "#d1f5f1" };
    case EquipmentCategory.TROLLEY:
      return { bgA: "#5b4e2f", bgB: "#9f8752", accent: "#f4e9c9" };
    case EquipmentCategory.OTHER:
      return { bgA: "#404a57", bgB: "#66758b", accent: "#dce8f8" };
    default:
      return { bgA: "#2f3740", bgB: "#556171", accent: "#e0e7ef" };
  }
}

function buildPhotoUrl(category: EquipmentCategory, title: string, location: string): string {
  const palette = categoryPalette(category);
  const safeTitle = title.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  const safeCategory = category.replace(/_/g, " ");
  const safeLocation = location.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

  const svg = `
<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="800" viewBox="0 0 1200 800">
  <defs>
    <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="${palette.bgA}" />
      <stop offset="100%" stop-color="${palette.bgB}" />
    </linearGradient>
  </defs>
  <rect width="1200" height="800" fill="url(#bg)" />
  <circle cx="1010" cy="130" r="110" fill="${palette.accent}" opacity="0.2"/>
  <rect x="85" y="620" width="1030" height="88" rx="22" fill="#00000025"/>
  <text x="95" y="150" font-size="44" font-family="Arial, sans-serif" fill="${palette.accent}" font-weight="700">${safeCategory}</text>
  <text x="95" y="245" font-size="56" font-family="Arial, sans-serif" fill="#ffffff" font-weight="700">${safeTitle}</text>
  <text x="95" y="315" font-size="34" font-family="Arial, sans-serif" fill="#ffffffcc">Ontario Farm Equipment</text>
  <text x="95" y="685" font-size="30" font-family="Arial, sans-serif" fill="#ffffff">${safeLocation}</text>
  <rect x="760" y="420" width="300" height="120" rx="20" fill="#ffffff20" stroke="#ffffff55" stroke-width="2"/>
  <text x="790" y="492" font-size="34" font-family="Arial, sans-serif" fill="#ffffff" font-weight="700">AgriRent</text>
</svg>
`.trim();

  return toDataUri(svg);
}

function splitTitleForBrandAndModel(title: string): { brand: string; model: string } {
  const parts = title.split(" ");
  return {
    brand: parts[0] ?? "FarmTech",
    model: parts.slice(1).join(" ") || "Standard"
  };
}

async function ensureOwner(input: OwnerSeed): Promise<string> {
  const existingUser = await prisma.user.findUnique({
    where: {
      phone: input.phone
    }
  });

  let ownerId: string;

  if (!existingUser) {
    const createdOwner = await prisma.user.create({
      data: {
        role: UserRole.OWNER,
        fullName: input.fullName,
        phone: input.phone,
        isActive: true
      }
    });
    ownerId = createdOwner.id;
  } else {
    if (existingUser.role !== UserRole.OWNER) {
      throw new Error(`User with phone ${input.phone} exists but is not an OWNER`);
    }

    const updatedOwner = await prisma.user.update({
      where: {
        id: existingUser.id
      },
      data: {
        fullName: input.fullName,
        isActive: true
      }
    });
    ownerId = updatedOwner.id;
  }

  await prisma.ownerProfile.upsert({
    where: {
      userId: ownerId
    },
    create: {
      userId: ownerId,
      ownerType: input.ownerType,
      serviceRadiusKm: 60,
      baseLocationText: input.baseLocationText
    },
    update: {
      ownerType: input.ownerType,
      baseLocationText: input.baseLocationText,
      serviceRadiusKm: 60
    }
  });

  return ownerId;
}

function buildSeedItems(ownerPhones: string[]): SeedEquipmentItem[] {
  const items: SeedEquipmentItem[] = [];
  let ownerCursor = 0;

  for (const config of CATEGORY_CONFIGS) {
    for (let index = 0; index < config.titles.length; index += 1) {
      const title = config.titles[index];
      const { brand, model } = splitTitleForBrandAndModel(title);
      const deliveryFeeValue =
        config.deliveryMode === DeliveryMode.OWNER_DELIVERS
          ? new Prisma.Decimal(config.deliveryFeesDollars[index] ?? "0.00")
          : null;

      items.push({
        category: config.category,
        title,
        description: `${title} available for Ontario farm operations and seasonal workload support.`,
        brand,
        model,
        year: 2018 + (index % 7),
        condition: config.condition,
        locationText: config.locations[index],
        deliveryMode: config.deliveryMode,
        deliveryFee: deliveryFeeValue,
        requiresOperator: config.requiresOperator,
        fuelPolicy: config.fuelPolicy,
        minBookingHours: config.minBookingHours,
        baseRateCentsPerHour: config.ratesCentsPerHour[index],
        ownerPhone: ownerPhones[ownerCursor % ownerPhones.length],
        photoUrl: buildPhotoUrl(config.category, title, config.locations[index])
      });

      ownerCursor += 1;
    }
  }

  return items;
}

async function upsertEquipment(item: SeedEquipmentItem, ownerId: string): Promise<void> {
  const existing = await prisma.equipment.findFirst({
    where: {
      title: item.title,
      category: item.category
    },
    select: {
      id: true
    }
  });

  const baseData: Prisma.EquipmentUncheckedCreateInput = {
    ownerId,
    category: item.category,
    title: item.title,
    description: item.description,
    brand: item.brand,
    model: item.model,
    year: item.year,
    condition: item.condition,
    locationText: item.locationText,
    deliveryMode: item.deliveryMode,
    deliveryFee: item.deliveryFee,
    requiresOperator: item.requiresOperator,
    fuelPolicy: item.fuelPolicy,
    minBookingHours: item.minBookingHours,
    baseRateCentsPerHour: item.baseRateCentsPerHour,
    isActive: true
  };

  if (!existing) {
    await prisma.equipment.create({
      data: {
        ...baseData,
        photos: {
          create: [
            {
              url: item.photoUrl,
              sortOrder: 0
            }
          ]
        }
      }
    });
    return;
  }

  await prisma.equipment.update({
    where: {
      id: existing.id
    },
    data: baseData
  });

  await prisma.equipmentPhoto.deleteMany({
    where: {
      equipmentId: existing.id
    }
  });

  await prisma.equipmentPhoto.create({
    data: {
      equipmentId: existing.id,
      url: item.photoUrl,
      sortOrder: 0
    }
  });
}

async function main() {
  const ownerIdByPhone = new Map<string, string>();

  for (const owner of OWNERS) {
    const ownerId = await ensureOwner(owner);
    ownerIdByPhone.set(owner.phone, ownerId);
  }

  await prisma.equipment.updateMany({
    data: {
      isActive: false
    }
  });

  const seedItems = buildSeedItems(OWNERS.map((owner) => owner.phone));

  for (const item of seedItems) {
    const ownerId = ownerIdByPhone.get(item.ownerPhone);
    if (!ownerId) {
      throw new Error(`Missing owner for phone ${item.ownerPhone}`);
    }

    await upsertEquipment(item, ownerId);
  }

  const activeCounts = await prisma.equipment.groupBy({
    by: ["category"],
    where: {
      isActive: true
    },
    _count: {
      _all: true
    }
  });

  const activeCountMap = new Map<EquipmentCategory, number>();
  for (const row of activeCounts) {
    activeCountMap.set(row.category, row._count._all);
  }

  for (const category of Object.values(EquipmentCategory)) {
    const count = activeCountMap.get(category) ?? 0;
    if (count < 6) {
      throw new Error(`Seed validation failed: category ${category} has only ${count} active equipment`);
    }
  }

  console.log("Seed complete with Ontario inventory. Active equipment counts by category:");
  for (const category of Object.values(EquipmentCategory)) {
    console.log(`- ${category}: ${activeCountMap.get(category) ?? 0}`);
  }
}

main()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });

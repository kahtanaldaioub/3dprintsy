import { Product } from "../models/Product.js";

export const starterProducts = [
  {
    slug: "articulated-dragon",
    nameEn: "Articulated Dragon",
    nameAr: "تنين مفصلي",
    descriptionEn: "Flexible 3D-printed dragon figure.",
    descriptionAr: "مجسم تنين مرن ومفصلي.",
    category: "toys",
    priceSyp: 85000,
    inventory: 12,
    imageStyle: "dragon",
    featured: true
  },
  {
    slug: "flexi-octopus",
    nameEn: "Flexi Octopus",
    nameAr: "أخطبوط مرن",
    descriptionEn: "Cute articulated octopus toy.",
    descriptionAr: "لعبة أخطبوط بتصميم مرن.",
    category: "toys",
    priceSyp: 45000,
    inventory: 20,
    imageStyle: "octopus",
    featured: true
  },
  {
    slug: "phone-stand",
    nameEn: "Phone Stand",
    nameAr: "حامل هاتف",
    descriptionEn: "Compact stand for smartphones.",
    descriptionAr: "حامل عملي للهواتف الذكية.",
    category: "accessories",
    priceSyp: 35000,
    inventory: 25,
    imageStyle: "phoneStand",
    featured: true
  },
  {
    slug: "headphone-stand",
    nameEn: "Headphone Stand",
    nameAr: "حامل سماعات",
    descriptionEn: "Minimalist headphone holder.",
    descriptionAr: "حامل سماعات بتصميم عصري.",
    category: "accessories",
    priceSyp: 65000,
    inventory: 10,
    imageStyle: "headphoneStand",
    featured: false
  },
  {
    slug: "desk-organizer",
    nameEn: "Desk Organizer",
    nameAr: "منظم مكتب",
    descriptionEn: "Organizer for stationery and accessories.",
    descriptionAr: "منظم للأقلام وأدوات المكتب.",
    category: "home",
    priceSyp: 75000,
    inventory: 8,
    imageStyle: "organizer",
    featured: true
  },
  {
    slug: "geometric-vase",
    nameEn: "Geometric Vase",
    nameAr: "مزهرية هندسية",
    descriptionEn: "Modern geometric decorative vase.",
    descriptionAr: "مزهرية زخرفية بتصميم هندسي.",
    category: "decor",
    priceSyp: 95000,
    inventory: 6,
    imageStyle: "vase",
    featured: false
  },
  {
    slug: "moon-lamp",
    nameEn: "Moon Lamp",
    nameAr: "مصباح القمر",
    descriptionEn: "Decorative moon-shaped lamp.",
    descriptionAr: "مصباح ديكوري بتصميم القمر.",
    category: "decor",
    priceSyp: 180000,
    inventory: 5,
    imageStyle: "moonLamp",
    featured: true
  },
  {
    slug: "custom-keychain",
    nameEn: "Custom Keychain",
    nameAr: "ميدالية مفاتيح مخصصة",
    descriptionEn: "Personalized 3D-printed keychain.",
    descriptionAr: "ميدالية مفاتيح قابلة للتخصيص.",
    category: "gifts",
    priceSyp: 20000,
    inventory: 50,
    imageStyle: "keychain",
    featured: false
  },
  {
    slug: "mini-planter",
    nameEn: "Mini Planter",
    nameAr: "أصيص نباتات صغير",
    descriptionEn: "Small decorative plant pot.",
    descriptionAr: "أصيص صغير للنباتات.",
    category: "home",
    priceSyp: 40000,
    inventory: 15,
    imageStyle: "planter",
    featured: false
  },
  {
    slug: "cable-organizer",
    nameEn: "Cable Organizer",
    nameAr: "منظم كابلات",
    descriptionEn: "Keeps cables organized.",
    descriptionAr: "منظم لترتيب الكابلات.",
    category: "accessories",
    priceSyp: 15000,
    inventory: 40,
    imageStyle: "cableOrganizer",
    featured: false
  },
  {
    slug: "chess-set",
    nameEn: "Chess Set",
    nameAr: "مجموعة شطرنج",
    descriptionEn: "3D-printed chess pieces and board.",
    descriptionAr: "مجموعة شطرنج مطبوعة ثلاثياً.",
    category: "toys",
    priceSyp: 220000,
    inventory: 4,
    imageStyle: "chessSet",
    featured: true
  },
  {
    slug: "book-holder",
    nameEn: "Book Holder",
    nameAr: "حامل كتب",
    descriptionEn: "Practical book support.",
    descriptionAr: "حامل عملي للكتب.",
    category: "home",
    priceSyp: 55000,
    inventory: 12,
    imageStyle: "bookHolder",
    featured: false
  },
  {
    slug: "architectural-model",
    nameEn: "Architectural Model",
    nameAr: "مجسم معماري",
    descriptionEn: "Custom miniature architectural model.",
    descriptionAr: "مجسم معماري مصغر حسب الطلب.",
    category: "custom",
    priceSyp: 250000,
    inventory: 3,
    imageStyle: "architecture",
    featured: false
  },
  {
    slug: "name-plate",
    nameEn: "Name Plate",
    nameAr: "لوحة اسم شخصية",
    descriptionEn: "Customizable 3D-printed nameplate.",
    descriptionAr: "لوحة اسم قابلة للتخصيص.",
    category: "gifts",
    priceSyp: 35000,
    inventory: 20,
    imageStyle: "nameplate",
    featured: false
  },
  {
    slug: "miniature-car",
    nameEn: "Miniature Car",
    nameAr: "سيارة مصغرة",
    descriptionEn: "Detailed miniature car model.",
    descriptionAr: "مجسم سيارة مصغر.",
    category: "collectibles",
    priceSyp: 70000,
    inventory: 10,
    imageStyle: "miniCar",
    featured: false
  }
];

const retiredStarterProducts = [
  ["ribbed-planter", "Ribbed Planter", "أصيص مخدد"],
  ["arc-desk-lamp", "Arc Desk Lamp", "مصباح قوسي للمكتب"],
  ["modular-desk-tray", "Modular Desk Tray", "منظم مكتب معياري"],
  ["wall-hook-set", "Wall Hook Set", "طقم علاقات حائط"],
  ["keepsake-box", "Keepsake Box", "صندوق تذكارات"],
  ["personalized-name-tag", "Personalized Name Tag", "بطاقة اسم مخصصة"],
  ["custom-spare-part", "Custom Spare Part", "قطعة بديلة مخصصة"]
];

export async function seedStarterProducts() {
  for (const product of starterProducts) {
    await Product.updateOne(
      { slug: product.slug },
      { $setOnInsert: product },
      { upsert: true }
    );
  }

  for (const [slug, nameEn, nameAr] of retiredStarterProducts) {
    await Product.updateOne(
      { slug, nameEn, nameAr, active: { $ne: false } },
      { $set: { active: false } }
    );
  }
}

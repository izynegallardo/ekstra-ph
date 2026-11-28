import 'dotenv/config';
import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from "@prisma/client";

const adapter = new PrismaPg({ connectionString: process.env.DATABASE_URL })
const prisma = new PrismaClient({ adapter })

const CATEGORIES = [
    {
        slug: 'PABILI',
        label: 'Pabili',
        description: 'Grocery runs, pharmacy pickup, line queuing, and local delivery.',
        icon: 'shopping-bag',
        sortOrder: 1,
    },
    {
        slug: 'PAKYAW',
        label: 'Pakyawan',
        description: 'Yard cleaning, car washing, gardening, and home decluttering.',
        icon: 'home',
        sortOrder: 2,
    },
    {
        slug: 'LIPAT_GAMIT',
        label: 'Lipat Gamit',
        description: 'Furniture moving, appliance hauling, and event setup.',
        icon: 'truck',
        sortOrder: 3,
    },
    {
        slug: 'KUMPUNI',
        label: 'Kumpuni',
        description: 'Minor plumbing, electrical fixes, furniture assembly, and wall mounting.',
        icon: 'wrench',
        sortOrder: 4,
    },
    {
        slug: 'KATUWANG',
        label: 'Katuwang',
        description: 'Event support, temporary store staff, and flyer distribution.',
        icon: 'users',
        sortOrder: 5,
    },
    {
        slug: 'OTHER',
        label: 'Iba Pa (Other Chores)',
        description: 'Any quick favor, custom errand, or odd job not covered in the categories above.',
        icon: 'more-horizontal',
        sortOrder: 99,
    }
];

async function main() {
    for (const category of CATEGORIES) {
        await prisma.taskCategory.upsert({
            where: { slug: category.slug },
            update: {},
            create: category
        })
    }

    console.log('Seeded task categories successfully')
}

main()
    .catch(error => {
        console.error(error)
        process.exit(1)
    })
    .finally(async () => {
        await prisma.$disconnect()
    })
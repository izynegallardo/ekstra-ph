import 'dotenv/config'
import { PrismaPg } from '@prisma/adapter-pg'
import { AddressType, EscrowStatus, KycStatus, MessageType, PrismaClient, Role, TaskStatus } from "@prisma/client"
import * as argon2 from 'argon2'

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
]

async function main() {
    const categoryBySlug = new Map<string, string>()
    for (const category of CATEGORIES) {
        const record = await prisma.taskCategory.upsert({
            where: { slug: category.slug },
            update: {},
            create: category
        })
        categoryBySlug.set(record.slug, record.id)
    }

    const demoPasswordHash = await argon2.hash('EkstraDemo123!')

    const customerMaria = await prisma.user.upsert({
        where: { phone: '09171112233' },
        update: {},
        create: {
            firstName: 'Maria',
            middleName: 'Clara',
            lastName: 'Santos',
            phone: '09171112233',
            email: 'maria.customer@gmail.com',
            passwordHash: demoPasswordHash,
            roles: [Role.CUSTOMER],
            activeRole: Role.CUSTOMER,
            kycStatus: KycStatus.VERIFIED,
            primaryBarangay: 'Poblacion',
            primaryCity: 'Pandi',
            ratingAvg: 5.0,
            ratingCount: 1,
        },
    })

    const workerJuan = await prisma.user.upsert({
        where: { phone: '09184445566' },
        update: {},
        create: {
            firstName: 'Juan',
            lastName: 'Dela Cruz',
            suffix: 'Jr.',
            phone: '09184445566',
            email: 'juan.worker@gmail.com',
            passwordHash: demoPasswordHash,
            roles: [Role.CUSTOMER, Role.WORKER],
            activeRole: Role.WORKER,
            kycStatus: KycStatus.VERIFIED,
            qrCodeUrl: 'https://placehold.co/320x320/png?text=GCash+QR+Juan',
            payoutPhone: '09184445566',
            primaryBarangay: 'Poblacion',
            primaryCity: 'Pandi',
            isOnline: true,
            ratingAvg: 4.9,
            ratingCount: 2,
        },
    })

    const dualUserPaolo = await prisma.user.upsert({
        where: { phone: '09197778899' },
        update: {},
        create: {
            firstName: 'Paolo',
            lastName: 'Reyes',
            phone: '09197778899',
            email: 'paolo.demo@gmail.com',
            passwordHash: demoPasswordHash,
            roles: [Role.CUSTOMER, Role.WORKER],
            activeRole: Role.CUSTOMER,
            kycStatus: KycStatus.VERIFIED,
            qrCodeUrl: 'https://placehold.co/320x320/png?text=Maya+QR+Paolo',
            payoutPhone: '09197778899',
            primaryBarangay: 'Diliman',
            primaryCity: 'Quezon City',
            isOnline: false,
            ratingAvg: 5.0,
            ratingCount: 1,
        },
    })

    const ensureAddress = async (data: {
        userId: string
        label: string
        type: AddressType
        isDefault: boolean
        street: string
        barangay: string
        city: string
        province?: string
        region: string
        landmark: string
        latitude: number
        longitude: number
    }) => {
        const existing = await prisma.address.findFirst({
            where: { userId: data.userId, label: data.label },
        })
        if (existing) return existing
        return prisma.address.create({ data })
    }

    const pandiHome = await ensureAddress({
        userId: customerMaria.id,
        label: 'Bahay (Pandi)',
        type: AddressType.HOME,
        isDefault: true,
        street: 'Jose Bernardo Street',
        barangay: 'Poblacion',
        city: 'Pandi',
        province: 'Bulacan',
        region: 'Region III',
        landmark: 'Tapat ng 7-Eleven',
        latitude: 14.8648,
        longitude: 120.9578,
    })

    const pandiPharmacy = await ensureAddress({
        userId: customerMaria.id,
        label: 'R. Dela Cruz Pharmacy',
        type: AddressType.STORE,
        isDefault: false,
        street: 'J.P Rizal Street',
        barangay: 'Poblacion',
        city: 'Pandi',
        province: 'Bulacan',
        region: 'Region III',
        landmark: 'Pandi Balagtas Crossing',
        latitude: 14.86535,
        longitude: 120.95710,
    })

    const qcCondo = await ensureAddress({
        userId: dualUserPaolo.id,
        label: 'QC Condo',
        type: AddressType.HOME,
        isDefault: true,
        street: 'Katipunan Ave',
        barangay: 'Diliman',
        city: 'Quezon City',
        region: 'NCR',
        landmark: 'Near UP Town Center',
        latitude: 14.6507,
        longitude: 121.0749,
    })

    const existingDemoTask = await prisma.task.findFirst({
        where: { customerId: customerMaria.id, title: 'Pabili ng Biogesic at Gatorade' },
    })

    if (!existingDemoTask) {
        // Task A: OPEN Pabili task in Pandi (ready for worker feed)
        await prisma.task.create({
            data: {
                title: 'Pabili ng Biogesic at Gatorade',
                description:
                    '10 pcs Biogesic + 2 bottles Blue Gatorade from Mercury Drug Crossing.',
                categoryId: categoryBySlug.get('PABILI')!,
                status: TaskStatus.OPEN,
                budgetCentavos: 8000, // ₱80.00 service fee
                itemBudgetCentavos: 25000, // ₱250.00 item budget
                pabiliFundingMethod: 'WORKER_ABONO',
                paymentMethod: 'DIRECT_QR',
                addressId: pandiHome.id,
                pickupAddressId: pandiPharmacy.id,
                handoffPin: '4821',
                expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000),
                customerId: customerMaria.id,
            },
        })

        // Task B: OPEN Lipat Gamit task in Quezon City
        await prisma.task.create({
            data: {
                title: 'Buhat ng Study Table at Office Chair (2nd Floor)',
                description:
                    'Need 1 extra hand to carry a disassembled desk from lobby to unit.',
                categoryId: categoryBySlug.get('LIPAT_GAMIT')!,
                status: TaskStatus.OPEN,
                budgetCentavos: 25000, // ₱250.00
                paymentMethod: 'IN_APP_WALLET',
                addressId: qcCondo.id,
                handoffPin: '9104',
                expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000),
                customerId: dualUserPaolo.id,
            },
        })

        // Task C: COMPLETED Pabili task with DIRECT_QR Payment + Chat + Two-Way Reviews
        const completedTask = await prisma.task.create({
            data: {
                title: 'Pabili ng 5kg Dinorado Rice at Itlog',
                description: 'Sa Pandi Public Market, 1 tray medium eggs + 5kg rice.',
                categoryId: categoryBySlug.get('PABILI')!,
                status: TaskStatus.COMPLETED,
                budgetCentavos: 10000, // ₱100.00
                itemBudgetCentavos: 55000, // ₱550.00
                pabiliFundingMethod: 'WORKER_ABONO',
                paymentMethod: 'DIRECT_QR',
                addressId: pandiHome.id,
                receiptUrl: 'https://placehold.co/400x600/png?text=Market+Receipt+PHP520',
                handoffPin: '1234',
                assignedAt: new Date(Date.now() - 3 * 60 * 60 * 1000),
                purchasedAt: new Date(Date.now() - 2 * 60 * 60 * 1000),
                completedAt: new Date(Date.now() - 1 * 60 * 60 * 1000),
                customerId: customerMaria.id,
                workerId: workerJuan.id,
                payment: {
                    create: {
                        amountCentavos: 65000,
                        itemReceiptCentavos: 52000,
                        releasedCentavos: 62000,
                        method: 'DIRECT_QR',
                        escrowStatus: EscrowStatus.RELEASED,
                        releasedAt: new Date(Date.now() - 1 * 60 * 60 * 1000),
                    },
                },
                messages: {
                    create: [
                        {
                            type: MessageType.TEXT,
                            content: "On the way na po ako sa palengke Ma'am Maria!",
                            senderId: workerJuan.id,
                        },
                        {
                            type: MessageType.IMAGE,
                            content: 'https://placehold.co/400x600/png?text=Market+Receipt+PHP520',
                            senderId: workerJuan.id,
                        },
                        {
                            type: MessageType.TEXT,
                            content: 'Salamat Kuya, Na-scan ko na po GCash QR niyo.',
                            senderId: customerMaria.id,
                        },
                    ],
                },
                reviews: {
                    create: [
                        {
                            reviewerId: customerMaria.id,
                            revieweeId: workerJuan.id,
                            rating: 5,
                            comment: 'Sobrang bilis at maayos kausap si Kuya Juan!',
                        },
                        {
                            reviewerId: workerJuan.id,
                            revieweeId: customerMaria.id,
                            rating: 5,
                            comment: 'Madaling kausap at mabilis magbayad via QR.',
                        },
                    ],
                },
            },
        })

        console.log(`Seeded completed demo task: ${completedTask.id}`)
    }

    console.log('Seeded Ekstra categories, demo users, tasks, payments, and reviews.')
    console.log('Demo Login Password (all accounts): EkstraDemo123!')
    console.log('  Customer : maria.customer@gmail.com (09171112233)')
    console.log('  Worker   : juan.worker@gmail.com    (09184445566)')
    console.log('  Dual-Role: paolo.demo@gmail.com     (09197778899)')
}

main()
    .catch(error => {
        console.error(error)
        process.exit(1)
    })
    .finally(async () => {
        await prisma.$disconnect()
    })
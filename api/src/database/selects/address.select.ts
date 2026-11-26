import { Prisma } from '@prisma/client';

export const ADDRESS_SELECT = {
  id: true,
  label: true,
  type: true,
  isDefault: true,
  house_number: true,
  street: true,
  barangay: true,
  city: true,
  province: true,
  region: true,
  postalCode: true,
  landmark: true,
  latitude: true,
  longitude: true,
  createdAt: true,
  updatedAt: true,
} satisfies Prisma.AddressSelect;

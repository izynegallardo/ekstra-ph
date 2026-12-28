-- CreateTable
CREATE TABLE "psgc_provinces" (
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "regionCode" TEXT NOT NULL,
    "isNcr" BOOLEAN NOT NULL DEFAULT false,

    CONSTRAINT "psgc_provinces_pkey" PRIMARY KEY ("code")
);

-- CreateTable
CREATE TABLE "psgc_cities" (
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "provinceCode" TEXT NOT NULL,
    "isCity" BOOLEAN NOT NULL DEFAULT false,
    "isMunicipality" BOOLEAN NOT NULL DEFAULT false,

    CONSTRAINT "psgc_cities_pkey" PRIMARY KEY ("code")
);

-- CreateTable
CREATE TABLE "psgc_barangays" (
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "cityCode" TEXT NOT NULL,

    CONSTRAINT "psgc_barangays_pkey" PRIMARY KEY ("code")
);

-- CreateIndex
CREATE INDEX "psgc_provinces_name_idx" ON "psgc_provinces"("name");

-- CreateIndex
CREATE INDEX "psgc_cities_provinceCode_name_idx" ON "psgc_cities"("provinceCode", "name");

-- CreateIndex
CREATE INDEX "psgc_barangays_cityCode_name_idx" ON "psgc_barangays"("cityCode", "name");

-- AddForeignKey
ALTER TABLE "psgc_cities" ADD CONSTRAINT "psgc_cities_provinceCode_fkey" FOREIGN KEY ("provinceCode") REFERENCES "psgc_provinces"("code") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "psgc_barangays" ADD CONSTRAINT "psgc_barangays_cityCode_fkey" FOREIGN KEY ("cityCode") REFERENCES "psgc_cities"("code") ON DELETE CASCADE ON UPDATE CASCADE;

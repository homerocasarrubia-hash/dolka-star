-- CreateTable
CREATE TABLE "ClubMiembro" (
    "id" SERIAL NOT NULL,
    "telefono" TEXT NOT NULL,
    "nombre" TEXT NOT NULL,
    "puntos" INTEGER NOT NULL DEFAULT 0,
    "creadoEn" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "ClubMiembro_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ClubMovimiento" (
    "id" SERIAL NOT NULL,
    "miembroId" INTEGER NOT NULL,
    "tipo" TEXT NOT NULL,
    "puntos" INTEGER NOT NULL,
    "monto" INTEGER,
    "local" TEXT,
    "origen" TEXT NOT NULL,
    "nota" TEXT,
    "creadoEn" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ClubMovimiento_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "ClubMiembro_telefono_key" ON "ClubMiembro"("telefono");

-- CreateIndex
CREATE INDEX "ClubMovimiento_miembroId_creadoEn_idx" ON "ClubMovimiento"("miembroId", "creadoEn");

-- AddForeignKey
ALTER TABLE "ClubMovimiento" ADD CONSTRAINT "ClubMovimiento_miembroId_fkey" FOREIGN KEY ("miembroId") REFERENCES "ClubMiembro"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

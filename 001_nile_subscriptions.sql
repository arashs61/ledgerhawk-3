-- @polsia:user-owned — additive, Nile-only staging schema.
-- Apply once to a backed-up staging database, never from an application request.
-- Module-owned auth migrations are intentionally untouched.
BEGIN;

CREATE TABLE "SubscriptionCounter" (
  "id" TEXT PRIMARY KEY,
  "value" INTEGER NOT NULL CHECK ("value" BETWEEN 1 AND 999999)
);

CREATE TABLE "SubscriptionInvoice" (
  "id" TEXT PRIMARY KEY,
  "userId" TEXT NOT NULL,
  "network" TEXT NOT NULL CHECK ("network" = 'nile'),
  "planId" TEXT NOT NULL,
  "months" INTEGER NOT NULL,
  "amountUnits" BIGINT NOT NULL,
  "recipient" TEXT NOT NULL CHECK ("recipient" = 'TCU83hZPBtbk7XoXkSV3wgVar1owYw8bcS'),
  "token" TEXT NOT NULL CHECK ("token" = 'TXYZopYRdj2D9XRtbG411XZZ3kM5VkAeBf'),
  "status" TEXT NOT NULL DEFAULT 'OPEN' CHECK ("status" IN ('OPEN', 'EXPIRED', 'PAID')),
  "openKey" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "expiresAt" TIMESTAMP(3) NOT NULL,
  CHECK ("expiresAt" > "createdAt"),
  CHECK (("status" = 'OPEN' AND "openKey" IS NOT NULL AND "openKey" = 'nile:' || "userId") OR ("status" <> 'OPEN' AND "openKey" IS NULL)),
  CHECK (
    ("planId" = 'monthly' AND "months" = 1 AND "amountUnits" BETWEEN 15000001 AND 15999999) OR
    ("planId" = 'quarterly' AND "months" = 3 AND "amountUnits" BETWEEN 42000001 AND 42999999) OR
    ("planId" = 'half-year' AND "months" = 6 AND "amountUnits" BETWEEN 78000001 AND 78999999) OR
    ("planId" = 'yearly' AND "months" = 12 AND "amountUnits" BETWEEN 144000001 AND 144999999)
  )
);
CREATE UNIQUE INDEX "SubscriptionInvoice_openKey_key" ON "SubscriptionInvoice"("openKey");
CREATE UNIQUE INDEX "SubscriptionInvoice_network_amountUnits_key" ON "SubscriptionInvoice"("network", "amountUnits");
CREATE INDEX "SubscriptionInvoice_userId_network_createdAt_idx" ON "SubscriptionInvoice"("userId", "network", "createdAt");

CREATE TABLE "SubscriptionPayment" (
  "id" TEXT PRIMARY KEY,
  "invoiceId" TEXT NOT NULL REFERENCES "SubscriptionInvoice"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  "network" TEXT NOT NULL CHECK ("network" = 'nile'),
  "txId" TEXT NOT NULL CHECK ("txId" ~ '^[0-9a-f]{64}$'),
  "eventIndex" INTEGER NOT NULL CHECK ("eventIndex" >= 0),
  "evidence" JSONB NOT NULL,
  "paidAt" TIMESTAMP(3) NOT NULL,
  "grantedUntil" TIMESTAMP(3) NOT NULL CHECK ("grantedUntil" > "paidAt")
);
CREATE UNIQUE INDEX "SubscriptionPayment_invoiceId_key" ON "SubscriptionPayment"("invoiceId");
CREATE UNIQUE INDEX "SubscriptionPayment_network_txId_key" ON "SubscriptionPayment"("network", "txId");

CREATE TABLE "SubscriptionMembership" (
  "id" TEXT PRIMARY KEY,
  "userId" TEXT NOT NULL,
  "network" TEXT NOT NULL CHECK ("network" = 'nile'),
  "expiresAt" TIMESTAMP(3) NOT NULL
);
CREATE UNIQUE INDEX "SubscriptionMembership_userId_network_key" ON "SubscriptionMembership"("userId", "network");

CREATE TABLE "SubscriptionRateLimit" (
  "key" TEXT PRIMARY KEY,
  "window" BIGINT NOT NULL,
  "count" INTEGER NOT NULL CHECK ("count" > 0)
);

CREATE TABLE "SubscriptionAudit" (
  "id" TEXT PRIMARY KEY,
  "userId" TEXT NOT NULL,
  "invoiceId" TEXT,
  "txId" TEXT,
  "code" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX "SubscriptionAudit_userId_createdAt_idx" ON "SubscriptionAudit"("userId", "createdAt");

COMMIT;

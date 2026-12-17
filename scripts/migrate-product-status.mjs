// One-time, idempotent migration from the pre-moderation product statuses
// to the moderation workflow. Safe to re-run.
//
//   draft      -> pending   (was private)
//   published  -> approved  (was public)
//   missing    -> approved  (very old records were public)
//   null       -> approved
//
// Run from api/: node scripts/migrate-product-status.mjs
import mongoose from "mongoose"
import dotenv from "dotenv"

dotenv.config()

await mongoose.connect(process.env.DB_URI, { dbName: "PIXELMART" })
const products = mongoose.connection.collection("products")

const results = {
  publishedToApproved: (
    await products.updateMany({ status: "published" }, { $set: { status: "approved" } })
  ).modifiedCount,
  draftToPending: (
    await products.updateMany({ status: "draft" }, { $set: { status: "pending" } })
  ).modifiedCount,
  missingToApproved: (
    await products.updateMany({ status: { $exists: false } }, { $set: { status: "approved" } })
  ).modifiedCount,
  nullToApproved: (
    await products.updateMany({ status: null }, { $set: { status: "approved" } })
  ).modifiedCount,
}

console.log("product status migration:", results)
await mongoose.disconnect()

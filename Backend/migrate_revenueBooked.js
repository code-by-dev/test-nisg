const mongoose = require("mongoose");
require("dotenv").config({ path: '../.env' });

// Mongoose schema connection to update existing documents
mongoose.connect(process.env.MONGO_URI || "mongodb://localhost:27017/nisg")
.then(async () => {
  console.log("Connected to DB, starting migration...");
  
  // Directly access the collection to avoid schema casting issues
  const collection = mongoose.connection.collection('projectcodes');

  // Update records where revenueBooked is a string
  const resStr = await collection.updateMany(
    { revenueBooked: { $type: "string" } },
    { $set: { revenueBooked: [] } }
  );
  
  // Update records where revenueBooked is a number
  const resNum = await collection.updateMany(
    { revenueBooked: { $type: "number" } },
    { $set: { revenueBooked: [] } }
  );

  console.log(`Migration complete.`);
  console.log(`Converted string records: ${resStr.modifiedCount}`);
  console.log(`Converted number records: ${resNum.modifiedCount}`);
  
  process.exit(0);
})
.catch(err => {
  console.error(err);
  process.exit(1);
});

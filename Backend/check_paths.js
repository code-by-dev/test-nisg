const { connectDb } = require('./src/config/db');
const JobApplication = require('./src/models/JobApplication');
const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '..', '.env') });

async function check() {
  try {
    await connectDb(process.env.MONGO_URI);
    const apps = await JobApplication.find({ 
      resumePath: { $regex: /1778574107555-697353/ } 
    });
    console.log('APPS FOUND:', apps.length);
    apps.forEach(a => {
      console.log('ID:', a._id);
      console.log('Name:', a.fullName);
      console.log('Path:', a.resumePath);
    });
    process.exit(0);
  } catch (err) {
    console.error(err);
    process.exit(1);
  }
}
check();

const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '..', '.env') });
const { connectDb } = require('./src/config/db');
const JobApplication = require('./src/models/JobApplication');

async function check() {
  try {
    const uri = process.env.MONGO_URI;
    console.log('Connecting to:', uri ? uri.substring(0, 20) + '...' : 'undefined');
    await connectDb(uri);
    const latest = await JobApplication.findOne().sort({ createdAt: -1 });
    if (latest) {
      console.log('LATEST APPLICATION:');
      console.log('ID:', latest._id);
      console.log('Name:', latest.fullName);
      console.log('Resume Path:', latest.resumePath);
      console.log('Resume Filename:', latest.resumeFileName);
      console.log('Created At:', latest.createdAt);
    } else {
      console.log('No applications found.');
    }
    process.exit(0);
  } catch (err) {
    console.error(err);
    process.exit(1);
  }
}

check();

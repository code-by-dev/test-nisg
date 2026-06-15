const mongoose = require('mongoose');
require('dotenv').config({ path: '../.env' });

async function main() {
  try {
    await mongoose.connect(process.env.MONGO_URI || process.env.MONGODB_URI);
    const db = mongoose.connection.db;
    
    const app = await db.collection('jobapplications').findOne({_id: new mongoose.Types.ObjectId('6a2fe6c9d0e27b2c30379c12')});
    if (!app) {
      console.log('Application not found');
      return;
    }
    console.log('Resume Path:', app.resumePath);
    
    if (app.resumePath && app.resumePath.startsWith('mongofile:')) {
      const mId = app.resumePath.replace('mongofile:', '');
      const doc = await MongoFile.findById(mId);
      console.log('Doc get data:', !!doc.get('data'), 'typeof:', typeof doc.get('data'));
      
      if (mFile.gridfsId) {
        const gridFile = await db.collection('documents.files').findOne({_id: mFile.gridfsId});
        console.log('GridFS file exists?', !!gridFile);
        if (gridFile) console.log('GridFS file length:', gridFile.length);
      }
    }
  } catch (err) {
    console.error(err);
  } finally {
    mongoose.disconnect();
  }
}

main();

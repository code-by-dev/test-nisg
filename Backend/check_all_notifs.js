const mongoose = require('mongoose');
const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '../.env') });

const Notification = require('./src/models/Notification');

async function check() {
    try {
        await mongoose.connect(process.env.MONGO_URI || 'mongodb://localhost:27017/nisg-hr');
        console.log("Connected to DB");

        const allBadNotifs = await Notification.find({
            $or: [
                { relatedNote: null },
                { relatedNote: { $exists: false } }
            ]
        });

        console.log(`Found ${allBadNotifs.length} notifications with missing/null relatedNote`);
        allBadNotifs.forEach(n => {
            console.log(`ID: ${n._id}, Type: ${n.type}, Message: ${n.message}`);
        });

        process.exit(0);
    } catch (err) {
        console.error(err);
        process.exit(1);
    }
}

check();

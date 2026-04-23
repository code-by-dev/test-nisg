const mongoose = require('mongoose');
const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '../.env') });

const Notification = require('./src/models/Notification');

async function check() {
    try {
        await mongoose.connect(process.env.MONGO_URI || 'mongodb://localhost:27017/nisg-hr');
        console.log("Connected to DB");

        const badNotifs = await Notification.find({
            type: 'NoteReceived',
            $or: [
                { relatedNote: null },
                { relatedNote: { $exists: false } }
            ]
        });

        console.log(`Found ${badNotifs.length} bad notifications`);
        badNotifs.forEach(n => {
            console.log(`ID: ${n._id}, Message: ${n.message}, CreatedAt: ${n.createdAt}`);
        });

        process.exit(0);
    } catch (err) {
        console.error(err);
        process.exit(1);
    }
}

check();

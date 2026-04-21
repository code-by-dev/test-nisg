require('dotenv').config({ path: '../.env' });
const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');
mongoose.connect(process.env.MONGO_URI).then(async () => {
  const User = require('./src/models/User');
  const user = await User.findOne({ email: 'dev123@nisg.com' });
  const passwords = ['123456', 'Admin@1234', 'admin', 'password', 'dev123', 'Dev@1234', 'nisg@123', 'Nisg@123'];
  for (const p of passwords) {
    const match = await bcrypt.compare(p, user.password);
    console.log(`${p}: ${match}`);
  }
  process.exit();
}).catch(e => { console.error(e.message); process.exit(1); });

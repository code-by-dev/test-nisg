const path = require('path');
require('dotenv').config({ path: path.resolve(__dirname, '..', '.env') });
const mongoose = require('mongoose');
const Payroll = require('./src/models/Payroll');
(async () => {
  try {
    await mongoose.connect(process.env.MONGO_URI, { useNewUrlParser: true, useUnifiedTopology: true });
    const total = await Payroll.countDocuments();
    const sample = await Payroll.find({}).limit(10).lean();
    console.log('TOTAL', total);
    console.log('SAMPLE', sample.map(r => ({ _id: r._id, project: r.project, month: r.month, year: r.year, monthLabel: r.monthLabel, employeeCode: r.employeeCode, employeeId: r.employeeId })));
    await mongoose.disconnect();
  } catch (err) {
    console.error(err);
    process.exit(1);
  }
})();

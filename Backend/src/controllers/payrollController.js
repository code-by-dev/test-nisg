const ExcelJS = require("exceljs");
const Payroll = require("../models/Payroll");

exports.exportPayrollExcel = async (req, res) => {
  try {
    const { month, project } = req.body;

    let filter = {};

    if (month && month !== "all") {
      filter.month = month;
    }

    if (project && project !== "all") {
      // Use case-insensitive regex for project search
      filter.project = { $regex: project, $options: "i" };
    }

    // 🔥 IMPORTANT (fast query)
    const data = await Payroll.find(filter).lean();

    const workbook = new ExcelJS.Workbook();
    const worksheet = workbook.addWorksheet("Payroll");

    // 🔥 Headers (added all the fields including LWP, exitDate, etc.)
    worksheet.columns = [
      { header: "Employee Name", key: "name", width: 25 },
      { header: "Project", key: "project", width: 20 },
      { header: "Month", key: "month", width: 15 },
      { header: "Seat No / Pay Code", key: "seatNo", width: 15 },
      { header: "Leave Without Pay", key: "leaveWithoutPay", width: 15 },
      { header: "Last Working Day", key: "lastWorkingDay", width: 15 },
      { header: "Exit Date", key: "exitDate", width: 15 }
    ];

    // 🔥 Data fill
    data.forEach(emp => {
      worksheet.addRow({
        name: emp.name,
        project: emp.project,
        month: emp.month,
        seatNo: emp.seatNo,
        leaveWithoutPay: emp.leaveWithoutPay,
        lastWorkingDay: emp.lastWorkingDay,
        exitDate: emp.exitDate
      });
    });

    // 🔥 Styling (professional look)
    worksheet.getRow(1).font = { bold: true };

    // 🔥 Response
    res.setHeader(
      "Content-Type",
      "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
    );

    res.setHeader(
      "Content-Disposition",
      "attachment; filename=payroll.xlsx"
    );

    await workbook.xlsx.write(res);
    res.end();

  } catch (error) {
    console.error(error);
    res.status(500).json({ message: "Excel generation failed" });
  }
};
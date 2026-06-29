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

    // 🔥 Headers (added all the fields including LWP, exitDate, year, and project code)
    worksheet.columns = [
      { header: "Employee Name", key: "name", width: 25 },
      { header: "Employee Code", key: "employeeCode", width: 18 },
      { header: "Project", key: "project", width: 20 },
      { header: "Project Name", key: "projectName", width: 24 },
      { header: "Project Code", key: "projectCode", width: 18 },
      { header: "Month", key: "month", width: 12 },
      { header: "Year", key: "year", width: 10 },
      { header: "Seat No / Pay Code", key: "seatNo", width: 18 },
      { header: "Leave Without Pay", key: "leaveWithoutPay", width: 18 },
      { header: "Last Working Day", key: "lastWorkingDay", width: 16 },
      { header: "Exit Date", key: "exitDate", width: 16 },
      { header: "HR SPOC", key: "hrSpoc", width: 18 },
      { header: "Remark", key: "remark", width: 25 }
    ];

    // 🔥 Data fill
    data.forEach(emp => {
      worksheet.addRow({
        name: emp.name,
        employeeCode: emp.employeeCode,
        project: emp.project,
        projectName: emp.projectName || emp.project,
        projectCode: emp.projectCode || emp.project,
        month: emp.month,
        year: emp.year,
        seatNo: emp.seatNo,
        leaveWithoutPay: emp.leaveWithoutPay,
        lastWorkingDay: emp.lastWorkingDay,
        exitDate: emp.exitDate,
        hrSpoc: emp.hrSpoc,
        remark: emp.remark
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

exports.getPayrollHistory = async (req, res) => {
  try {
    const {
      project,
      month,
      year,
      employeeName,
      employeeCode,
      page = 1,
      limit = 20
    } = req.query;

    const filter = {};

    if (project && project !== "all") {
      filter.$or = [
        { project: { $regex: project, $options: "i" } },
        { projectName: { $regex: project, $options: "i" } },
        { projectCode: { $regex: project, $options: "i" } }
      ];
    }

    if (month && month !== "all") {
      filter.month = month;
    }

    if (year && year !== "all") {
      filter.year = year;
    }

    if (employeeName) {
      filter.name = { $regex: employeeName, $options: "i" };
    }

    if (employeeCode) {
      filter.employeeCode = { $regex: employeeCode, $options: "i" };
    }

    if (req.query.employeeIds) {
      const ids = req.query.employeeIds.split(",").map(id => id.trim()).filter(Boolean);
      if (ids.length) {
        filter.employeeId = { $in: ids };
      }
    }

    if (req.query.employeeCodes) {
      const codes = req.query.employeeCodes.split(",").map(code => code.trim()).filter(Boolean);
      if (codes.length) {
        filter.employeeCode = { $in: codes };
      }
    }

    const applySpocFilter = req.query.filterBySpoc === 'true';
    
    if (applySpocFilter) {
      let userId = null;
      let userEmail = null;
      const authHeader = req.headers.authorization || "";
      if (authHeader.startsWith("Bearer ")) {
        const token = authHeader.slice(7);
        try {
          const jwt = require("jsonwebtoken");
          const SECRET_KEY = process.env.JWT_SECRET || "your-secret-key-change-in-production";
          const decoded = jwt.verify(token, SECRET_KEY);
          userId = decoded.userId;
          userEmail = decoded.email;
        } catch (_) {}
      }

      if (userId && userEmail) {
        const Project = require("../models/Project");
        const escapeRegExp = (string) => string.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
        const userProjects = await Project.find({
          $or: [
            { createdBy: userId },
            { hrSpoc: { $regex: escapeRegExp(userEmail), $options: "i" } }
          ]
        }).select("projectCode projectName").lean();

        const pCodes = userProjects.map(p => p.projectCode).filter(Boolean);
        const pNames = userProjects.map(p => p.projectName).filter(Boolean);

        if (pCodes.length === 0 && pNames.length === 0) {
          filter._id = null;
        } else {
          filter.$and = filter.$and || [];
          filter.$and.push({
            $or: [
              { project: { $in: pNames } },
              { project: { $in: pCodes } },
              { projectName: { $in: pNames } },
              { projectCode: { $in: pCodes } }
            ]
          });
        }
      } else {
        filter._id = null;
      }
    }

    const pageNumber = Math.max(parseInt(page, 10) || 1, 1);
    const pageSize = Math.min(Math.max(parseInt(limit, 10) || 20, 1), 100);

    const total = await Payroll.countDocuments(filter);
    const items = await Payroll.find(filter)
      .sort({ updatedAt: -1 })
      .skip((pageNumber - 1) * pageSize)
      .limit(pageSize)
      .lean();

    res.json({
      total,
      page: pageNumber,
      limit: pageSize,
      totalPages: Math.ceil(total / pageSize),
      items
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
};

exports.getPayrollEntry = async (req, res) => {
  try {
    const { id } = req.params;
    if (!id) {
      return res.status(400).json({ error: "Payroll entry id is required" });
    }

    const payroll = await Payroll.findById(id).lean();
    if (!payroll) {
      return res.status(404).json({ error: "Payroll entry not found" });
    }

    res.json(payroll);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
};

exports.updatePayrollEntry = async (req, res) => {
  try {
    const { id } = req.params;
    const updates = req.body || {};

    if (!id) {
      return res.status(400).json({ error: "Payroll entry id is required" });
    }

    const allowedFields = {
      employeeId: updates.employeeId,
      name: updates.name,
      employeeCode: updates.employeeCode,
      project: updates.project,
      projectName: updates.projectName,
      projectCode: updates.projectCode,
      month: updates.month,
      year: updates.year,
      monthLabel: updates.monthLabel,
      seatNo: updates.seatNo,
      lastWorkingDay: updates.lastWorkingDay,
      leaveWithoutPay: updates.leaveWithoutPay,
      exitDate: updates.exitDate,
      hrSpoc: updates.hrSpoc,
      remark: updates.remark,
      sheetName: updates.sheetName
    };

    const payload = Object.keys(allowedFields).reduce((acc, key) => {
      if (allowedFields[key] !== undefined) {
        acc[key] = allowedFields[key];
      }
      return acc;
    }, {});

    const updated = await Payroll.findByIdAndUpdate(id, payload, {
      new: true
    });

    if (!updated) {
      return res.status(404).json({ error: "Payroll entry not found" });
    }

    res.json({ message: "Payroll updated successfully", updated });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
};


        document.addEventListener("DOMContentLoaded", () => {
            const invoiceSection = document.getElementById("sectionInvoice");

            if (invoiceSection) {
                invoiceSection.style.display = "block";
            }
        });

        function switchInvTab(tab) {
            const pForm = document.getElementById('invPanelForm');
            const pList = document.getElementById('invPanelList');
            const pDetails = document.getElementById('invPanelDetails');

            const tForm = document.getElementById('invTabForm');
            const tList = document.getElementById('invTabList');
            const tDetails = document.getElementById('invTabDetails');

            // Hide all panels
            [pForm, pList, pDetails].forEach(p => { if (p) p.style.display = 'none'; });

            // Reset all tab styles
            [tForm, tList, tDetails].forEach(t => {
                if (!t) return;
                t.style.color = '#666';
                t.style.borderBottom = '3px solid transparent';
                t.style.background = 'none';
            });

            // Show selected panel
            if (tab === 'form') {
                if (pForm) pForm.style.display = '';
                if (tForm) {
                    tForm.style.color = '#006db7';
                    tForm.style.borderBottom = '3px solid #006db7';
                    tForm.style.background = '#eef4fb';
                }
            } else if (tab === 'list') {
                if (pList) pList.style.display = '';
                if (tList) {
                    tList.style.color = '#006db7';
                    tList.style.borderBottom = '3px solid #006db7';
                    tList.style.background = '#eef4fb';
                }
                renderSubmittedInvoices();
            } else if (tab === 'details') {
                if (pDetails) pDetails.style.display = '';
                if (tDetails) {
                    tDetails.style.color = '#006db7';
                    tDetails.style.borderBottom = '3px solid #006db7';
                    tDetails.style.background = '#eef4fb';
                }
            }
        }


        async function submitInvoiceRequest() {
            const month = document.getElementById('invMonth').value;
            const projectFull = document.getElementById('invProjectName').value.trim();
            const ctc = parseFloat(document.getElementById('invCTC').value);
            const workingDays = parseInt(document.getElementById('invWorkingDays').value);
            const payDays = parseFloat(document.getElementById('invPaydays').value);
            const adminFeePercent = parseFloat(document.getElementById('invAdminFeePercent').value);
            const invoiceNo = document.getElementById('invInvoiceNo').value.trim();
            const invoiceDate = document.getElementById('invInvoiceDate').value;
            const invoiceMonth = document.getElementById('invInvoiceMonth').value;

            const bankAccountName = document.getElementById('invBankAccountName').value.trim();
            const bankAccountNo = document.getElementById('invBankAccountNo').value.trim();
            const bankIfsc = document.getElementById('invBankIfsc').value.trim().toUpperCase();
            const bankName = document.getElementById('invBankName').value.trim();
            const regCin = document.getElementById('invRegCin').value.trim().toUpperCase();
            const regPan = document.getElementById('invRegPan').value.trim().toUpperCase();
            const regGstn = document.getElementById('invRegGstn').value.trim().toUpperCase();
            const regStateCode = document.getElementById('invRegStateCode').value.trim();
            const regHsnSac = document.getElementById('invRegHsnSac').value.trim();

            const sigFileInput = document.getElementById('invSignatureFile');

            if (!month || !projectFull || isNaN(ctc) || isNaN(workingDays) || isNaN(payDays) || isNaN(adminFeePercent) || !invoiceNo || !invoiceDate ||
                !bankAccountName || !bankAccountNo || !bankIfsc || !bankName || !regCin || !regPan || !regGstn || !regStateCode || !regHsnSac) {
                alert('Please fill all required fields, including Bank and Registration Details.');
                return;
            }

            const btn = document.getElementById('invSubmitBtn');
            const btnBank = document.getElementById('invSubmitBtnBank');
            if (btn) { btn.disabled = true; btn.textContent = 'Preparing Invoice...'; }
            if (btnBank) { btnBank.disabled = true; btnBank.textContent = 'Preparing Invoice...'; }

            const match = projectFull.match(/^(.*?) \((.*?)\)$/);
            const projectName = match ? match[1] : projectFull;
            const projectCode = match ? match[2] : "";

            // 1. Fetch Recipient Details
            let toName = "";
            let toDesignation = "";
            let toAddress1 = "";
            let toAddress2 = "";
            let toGstNo = "";
            let toState = "";
            let toRef = "";

            try {
                const res = await fetch(`${API_BASE}/invoice-details`, {
                    method: 'GET',
                    headers: getAuthHeaders()
                });
                const data = await res.json();
                const records = data.invoiceDetails || [];
                const record = records.find(r =>
                    (r.projectName && projectName && r.projectName.toLowerCase() === projectName.toLowerCase()) ||
                    (r.projectName && projectCode && r.projectName.includes(projectCode))
                );

                if (record) {
                    toName = record.toName || '';
                    toDesignation = record.toDesignation || '';
                    toAddress1 = record.toAddress1 || '';
                    toAddress2 = record.toAddress2 || '';
                    toGstNo = record.gstNo || '';
                    toState = record.state || '';
                    toRef = record.ref || '';
                } else {
                    // Fallback to form inputs
                    toName = document.getElementById('detailsToName')?.value || "";
                    toDesignation = document.getElementById('detailsToDesignation')?.value || "";
                    toAddress1 = document.getElementById('detailsToAddress1')?.value || "";
                    toAddress2 = document.getElementById('detailsToAddress2')?.value || "";
                    toGstNo = document.getElementById('detailsGstNo')?.value || "";
                    toState = document.getElementById('detailsState')?.value || "";
                    toRef = document.getElementById('detailsRef')?.value || "";
                }
            } catch (err) {
                console.error("Error fetching invoice recipient details:", err);
            }

            // 2. Fetch Annexure Attendance Data
            const year = document.getElementById('invYear')?.value || new Date().getFullYear().toString();
            let annexureData = [];
            try {
                const empRes = await fetch(`${API_BASE}/onboarding/list?projectCode=${encodeURIComponent(projectCode)}`);
                const empData = await empRes.json();
                const employees = empData.items || empData || [];

                const monthArr = month.split(',').filter(Boolean);
                let monthQuery = '';
                monthArr.forEach(m => {
                    monthQuery += `&month[]=${encodeURIComponent(m)}`;
                });

                const attRes = await fetch(`${API_BASE}/attendance?projectId=${encodeURIComponent(projectCode)}${monthQuery}&year=${encodeURIComponent(year)}`);
                const responseData = await attRes.json();
                const savedRecords = responseData.success ? responseData.data : responseData;

                if (!savedRecords || savedRecords.length === 0) {
                    alert('⚠️ No saved attendance / monthly payout records found for this project in this month. Please fill and save the attendance sheet first.');
                    if (btn) { btn.disabled = false; btn.textContent = 'Generate Invoice'; }
                    if (btnBank) { btnBank.disabled = false; btnBank.textContent = 'Generate Invoice & Annexure (With Bank)'; }
                    return;
                }

                annexureData = savedRecords.map((rec, idx) => {
                    const emp = employees.find(e => String(e.employeeCode || '').trim() === String(rec.employeeCode || '').trim()) || {};

                    const recMonth = rec.month || monthArr[0];
                    const recYear = rec.year || year;
                    const recDaysInMonth = getDaysInMonthForYear(recMonth, parseInt(recYear));

                    const paydays = rec.payday != null ? rec.payday : recDaysInMonth;
                    let remarks = rec.remark || '';
                    const lastWorkingDay = rec.lastWorkingDay || emp.lastWorkingDay || '';

                    const backupRate = emp.monthlyCTC || emp.ctc || emp.monthlySalary || 0;
                    const calcResult = calculateProRataSalary(rec, recMonth, recYear, paydays, backupRate);

                    // Prefer the calculated rate if it's a pro-rata month, else prefer saved monthlyRate from Attendance Sheet
                    const monthlyRate = calcResult.isProRata ? calcResult.monthlyRate : ((rec.monthlyRate != null && rec.monthlyRate !== '') ? parseFloat(rec.monthlyRate) : calcResult.monthlyRate);
                    const salaryPaid = (recDaysInMonth > 0) ? (monthlyRate / recDaysInMonth) * paydays : 0;

                    let displayRemarks = remarks;
                    if (calcResult.isProRata) {
                        displayRemarks = calcResult.proRataRemarks + (remarks ? " | " + remarks : "");
                    }

                    return {
                        serialNo: idx + 1,
                        employeeCode: rec.employeeCode || '',
                        employeeName: rec.employeeName || emp.employeeName || '',
                        designation: emp.employeeDesignation || '',
                        dateOfJoining: emp.dateOfJoining || '',
                        lastWorkingDay: lastWorkingDay || '—',
                        paydays: paydays,
                        monthlyRate: monthlyRate,
                        salaryPaid: salaryPaid,
                        remarks: displayRemarks
                    };
                });
            } catch (annexErr) {
                console.error("Error compiling annexure data:", annexErr);
            }

            // 3. Upload Signature File
            let signatureFileId = null;
            let signatureFileName = "";

            if (sigFileInput.files && sigFileInput.files.length > 0) {
                btn.textContent = 'Uploading Signature...';
                const sigFile = sigFileInput.files[0];
                signatureFileName = sigFile.name;

                try {
                    const formData = new FormData();
                    formData.append('file', sigFile);
                    formData.append('category', 'other');
                    formData.append('relatedEntityType', 'Invoice');

                    const fileRes = await fetch(`${API_BASE}/files/upload`, {
                        method: 'POST',
                        headers: {
                            'Authorization': `Bearer ${localStorage.getItem('token')}`
                        },
                        body: formData
                    });

                    const fileData = await fileRes.json();
                    if (!fileData.success) {
                        alert('Failed to upload signature image: ' + (fileData.message || 'Unknown error'));
                        btn.disabled = false;
                        btn.textContent = 'Generate Invoice';
                        return;
                    }

                    signatureFileId = fileData.data.fileId || fileData.data._id;
                } catch (fileErr) {
                    console.error("Error uploading signature file:", fileErr);
                    alert('Error uploading signature image. Please try again.');
                    btn.disabled = false;
                    btn.textContent = 'Generate Invoice';
                    return;
                }
            }

            // 4. Calculate Final Financials & Prepare Payload
            const salaryBilled = parseFloat(document.getElementById('invCalcSalary').value); // Rounded CTC
            const adminFee = parseFloat(document.getElementById('invCalcAdminFee').value); // Rounded Admin Fee
            const gst = parseFloat(document.getElementById('invCalcGST').value); // Decimal GST
            const totalAmount = parseFloat(document.getElementById('invCalcTotal').value); // Rounded Total

            const subTotal = salaryBilled + adminFee; // Rounded Sub Total
            const cgst = gst / 2;
            const sgst = gst / 2;

            const payload = {
                // Old fields for backward-compatibility
                month: getSelectedMonths().join(', '),
                projectName,
                ctc: salaryBilled, // Use rounded value for consistency
                workingDays,
                payDays,
                adminFeePercent,
                salaryBilled,
                adminFee,
                gst,
                totalAmount,
                invoiceNo,
                invoiceDate,
                invoiceMonth,
                signatureFileId,
                signatureFileName,
                bankAccountName,
                bankAccountNo,
                bankIfsc,
                bankName,
                regCin,
                regPan,
                regGstn,
                regStateCode,
                regHsnSac,

                // New fields
                projectId: projectCode,
                year,
                to: {
                    name: toName,
                    designation: toDesignation,
                    address: toAddress1 + (toAddress2 ? ", " + toAddress2 : ""),
                    gstNo: toGstNo,
                    state: toState,
                    refWorkOrder: toRef
                },
                ctcAmount: salaryBilled,
                managementFeesPercent: adminFeePercent,
                managementFeesAmount: adminFee,
                subTotal,
                cgst,
                sgst,
                total: totalAmount,
                amountInWords: numberToIndianWords(totalAmount),
                bankDetails: {
                    accountNo: bankAccountNo,
                    ifsCode: bankIfsc,
                    cin: regCin,
                    panNo: regPan,
                    gstnNo: regGstn,
                    stateCode: regStateCode,
                    hsnSac: regHsnSac
                },
                annexureData,
                status: 'pending',
                generatedBy: localStorage.getItem('employeeName') || "Admin"
            };

            if (btn) btn.textContent = 'Saving Invoice...';
            if (btnBank) btnBank.textContent = 'Saving Invoice...';

            try {
                const res = await fetch(`${API_BASE}/invoices`, {
                    method: 'POST',
                    headers: getAuthHeaders(),
                    body: JSON.stringify(payload)
                });

                const data = await res.json();
                if (data.success) {
                    alert('Invoice generated and sent to Accounts.');
                    document.getElementById('raiseInvoiceForm').reset();
                    document.getElementById('invSignatureFileName').textContent = 'No file chosen';
                    document.getElementById('invSignatureFileName').style.color = '#64748b';
                    if (document.getElementById('invDocumentFileName')) {
                        document.getElementById('invDocumentFileName').textContent = 'No file chosen';
                        document.getElementById('invDocumentFileName').style.color = '#64748b';
                    }
                    calculateInvoice();

                    setTimeout(() => {
                        switchInvTab('list');
                    }, 500);
                } else {
                    alert(data.message || 'Failed to submit invoice.');
                }
            } catch (err) {
                console.error(err);
                alert('Connection error. Please try again.');
            } finally {
                if (btn) { btn.disabled = false; btn.textContent = 'Generate Invoice'; }
                if (btnBank) { btnBank.disabled = false; btnBank.textContent = 'Generate Invoice'; }
            }
        }

        


        function printInvoice() {
            window.print();
        }


        

        function closeInvoicePreviewModal() {
            document.getElementById('invoicePreviewModal').style.display = 'none';
        }

        async function submitInvoiceDetails() {
            const g = (id) => (document.getElementById(id)?.value || '').trim();

            const payload = {
                projectName: g('detailsProjectName'),
                invoiceNo: g('invInvoiceNo'),
                invoiceDate: g('invInvoiceDate'),
                invoiceMonth: g('invInvoiceMonth'),
                toName: g('detailsToName'),
                toDesignation: g('detailsToDesignation'),
                toAddress1: g('detailsToAddress1'),
                toAddress2: g('detailsToAddress2'),
                gstNo: g('detailsGstNo').toUpperCase(),
                state: g('detailsState'),
                ref: g('detailsRef'),
            };

            if (!payload.projectName) {
                showInvDetailsMessage('Please fill in at least Project Name.', 'error');
                return;
            }

            const btn = document.getElementById('invDetailsSubmitBtn');
            btn.disabled = true;
            btn.textContent = 'Submitting...';

            try {
                const res = await fetch(`${API_BASE}/invoice-details`, {
                    method: 'POST',
                    headers: getAuthHeaders(),
                    body: JSON.stringify(payload),
                });
                const data = await res.json();
                if (data.success) {
                    showInvDetailsMessage('✅ Invoice details saved successfully!', 'success');
                    // Clear all fields
                    ['detailsProjectName', 'invInvoiceNo', 'invInvoiceDate', 'invInvoiceMonth',
                        'detailsToName', 'detailsToDesignation', 'detailsToAddress1', 'detailsToAddress2',
                        'detailsGstNo', 'detailsState', 'detailsRef'].forEach(id => {
                            const el = document.getElementById(id);
                            if (el) el.value = '';
                        });
                } else {
                    showInvDetailsMessage(data.message || 'Failed to save invoice details.', 'error');
                }
            } catch (err) {
                console.error(err);
                showInvDetailsMessage('Connection error. Please try again.', 'error');
            } finally {
                btn.disabled = false;
                btn.textContent = 'Submit Invoice Details';
            }
        }


        function updateInvoiceCTCField(currentTableTotal) {
            let overallTotal = 0;
            window.currentModalMonthsList.forEach((m, idx) => {
                if (idx === window.currentModalMonthIndex) {
                    overallTotal += currentTableTotal;
                } else {
                    overallTotal += (window.currentModalMonthTotalsMap[m] || 0);
                }
            });

            const ctcInput = document.getElementById('invCTC');
            if (ctcInput) {
                ctcInput.value = overallTotal.toFixed(2);
                if (typeof calculateInvoice === 'function') {
                    calculateInvoice();
                }
            }
        }

        function showInvMessage(text, type) {
            const el = document.getElementById('invMessage');
            el.textContent = text;
            el.className = type;
            el.style.display = 'block';
            if (type === "error") {
                el.style.background = "#f8d7da";
                el.style.border = "1px solid #f5c6cb";
                el.style.color = "#721c24";
            } else {
                el.style.background = "#d4edda";
                el.style.border = "1px solid #c3e6cb";
                el.style.color = "#155724";
            }
        }

        function showInvDetailsMessage(text, type) {
            const el = document.getElementById('invDetailsMessage');
            el.textContent = text;
            el.style.display = 'block';
            if (type === 'error') {
                el.style.background = '#f8d7da';
                el.style.border = '1px solid #f5c6cb';
                el.style.color = '#721c24';
            } else {
                el.style.background = '#d4edda';
                el.style.border = '1px solid #c3e6cb';
                el.style.color = '#155724';
            }
        }

        

    

// --- Injected Functions ---
function calculateInvoice() {
      const ctc = parseFloat(document.getElementById('invCTC').value) || 0;
      const otherAmount = parseFloat(document.getElementById('invOtherAmount').value) || 0;
      const workingDays = parseFloat(document.getElementById('invWorkingDays').value) || 0;
      const payDays = parseFloat(document.getElementById('invPaydays').value) || 0;
      const adminFeePercent = parseFloat(document.getElementById('invAdminFeePercent').value) || 0;

      let salaryBilled = ctc;

      const adminFee = (adminFeePercent / 100) * salaryBilled;
      const salaryToBeBilled = salaryBilled + adminFee;
      const gst = 0.18 * (salaryToBeBilled + otherAmount);
      const totalAmount = salaryToBeBilled + otherAmount + gst;

      const roundedCtc = Math.round(salaryBilled);
      const roundedAdminFee = Math.round(adminFee);
      const roundedTotal = Math.round(totalAmount);

      document.getElementById('invCalcSalary').value = roundedCtc;
      document.getElementById('invCalcAdminFee').value = roundedAdminFee;
      document.getElementById('invCalcGST').value = gst ? gst.toFixed(2) : '0.00';
      document.getElementById('invCalcTotal').value = roundedTotal.toFixed(2);
    }

async function submitInvoiceRequest() {
      const month = document.getElementById('invMonth').value;
      const projectFull = document.getElementById('invProjectName').value.trim();
      const ctc = parseFloat(document.getElementById('invCTC').value);
      const invDescription = document.getElementById('invDescription').value.trim();
      const workingDays = parseInt(document.getElementById('invWorkingDays').value);
      const payDays = parseFloat(document.getElementById('invPaydays').value);
      const adminFeePercent = parseFloat(document.getElementById('invAdminFeePercent').value) || 0;
      const invoiceNo = document.getElementById('invInvoiceNo').value.trim();
      const invoiceDate = document.getElementById('invInvoiceDate').value;
      const invoiceMonth = document.getElementById('invInvoiceMonth').value;

      const bankAccountName = document.getElementById('invBankAccountName').value.trim();
      const bankAccountNo = document.getElementById('invBankAccountNo').value.trim();
      const bankIfsc = document.getElementById('invBankIfsc').value.trim().toUpperCase();
      const bankName = document.getElementById('invBankName').value.trim();
      const regCin = document.getElementById('invRegCin').value.trim().toUpperCase();
      const regPan = document.getElementById('invRegPan').value.trim().toUpperCase();
      const regGstn = document.getElementById('invRegGstn').value.trim().toUpperCase();
      const regStateCode = document.getElementById('invRegStateCode').value.trim();
      const regHsnSac = document.getElementById('invRegHsnSac').value.trim();

      const sigFileInput = document.getElementById('invSignatureFile');

      if (!month || !projectFull || isNaN(ctc) || isNaN(workingDays) || isNaN(payDays) || !invoiceNo || !invoiceDate ||
        !bankAccountName || !bankAccountNo || !bankIfsc || !bankName || !regCin || !regPan || !regGstn || !regStateCode || !regHsnSac) {
        alert('Please fill all required fields, including Bank and Registration Details.');
        return;
      }

      const btn = document.getElementById('invSubmitBtn');
      const btnBank = document.getElementById('invSubmitBtnBank');
      if (btn) { btn.disabled = true; btn.textContent = 'Preparing Invoice...'; }
      if (btnBank) { btnBank.disabled = true; btnBank.textContent = 'Preparing Invoice...'; }

      const match = projectFull.match(/^(.*?) \((.*?)\)$/);
      const projectName = match ? match[1] : projectFull;
      const projectCode = match ? match[2] : "";

      // 1. Fetch Recipient Details
      let toName = "";
      let toDesignation = "";
      let toAddress1 = "";
      let toAddress2 = "";
      let toGstNo = "";
      let toState = "";
      let toRef = "";

      try {
        const res = await fetch(`${API_BASE}/invoice-details`, {
          method: 'GET',
          headers: getAuthHeaders()
        });
        const data = await res.json();
        const records = data.invoiceDetails || [];
        const record = records.find(r =>
          (r.projectName && projectName && r.projectName.toLowerCase() === projectName.toLowerCase()) ||
          (r.projectName && projectCode && r.projectName.includes(projectCode))
        );

        if (record) {
          toName = record.toName || '';
          toDesignation = record.toDesignation || '';
          toAddress1 = record.toAddress1 || '';
          toAddress2 = record.toAddress2 || '';
          toGstNo = record.gstNo || '';
          toState = record.state || '';
          toRef = record.ref || '';
        } else {
          // Fallback to form inputs
          toName = document.getElementById('detailsToName')?.value || "";
          toDesignation = document.getElementById('detailsToDesignation')?.value || "";
          toAddress1 = document.getElementById('detailsToAddress1')?.value || "";
          toAddress2 = document.getElementById('detailsToAddress2')?.value || "";
          toGstNo = document.getElementById('detailsGstNo')?.value || "";
          toState = document.getElementById('detailsState')?.value || "";
          toRef = document.getElementById('detailsRef')?.value || "";
        }
      } catch (err) {
        console.error("Error fetching invoice recipient details:", err);
      }

      // 2. Fetch Annexure Attendance Data
      const year = document.getElementById('invYear')?.value || new Date().getFullYear().toString();
      let annexureData = [];
      try {
        const empRes = await fetch(`${API_BASE}/onboarding/list?projectCode=${encodeURIComponent(projectCode)}`);
        const empData = await empRes.json();
        const employees = empData.items || empData || [];

        const monthArr = month.split(',').filter(Boolean);
        let monthQuery = '';
        monthArr.forEach(m => {
          monthQuery += `&month[]=${encodeURIComponent(m)}`;
        });

        const attRes = await fetch(`${API_BASE}/attendance?projectId=${encodeURIComponent(projectCode)}${monthQuery}&year=${encodeURIComponent(year)}`);
        const responseData = await attRes.json();
        const savedRecords = responseData.success ? responseData.data : responseData;

        if (!savedRecords || savedRecords.length === 0) {
          alert('⚠️ No saved attendance / monthly payout records found for this project in this month. Please fill and save the attendance sheet first.');
          if (btn) { btn.disabled = false; btn.textContent = 'Generate Invoice'; }
          if (btnBank) { btnBank.disabled = false; btnBank.textContent = 'Generate Invoice & Annexure (With Bank)'; }
          return;
        }

        annexureData = savedRecords.map((rec, idx) => {
          const emp = employees.find(e => String(e.employeeCode || '').trim() === String(rec.employeeCode || '').trim()) || {};

          const recMonth = rec.month || monthArr[0];
          const recYear = rec.year || year;
          const recDaysInMonth = getDaysInMonthForYear(recMonth, parseInt(recYear));

          const paydays = rec.payday != null ? rec.payday : recDaysInMonth;
          let remarks = rec.remark || '';
          const lastWorkingDay = rec.lastWorkingDay || emp.lastWorkingDay || '';

          const backupRate = emp.monthlyCTC || emp.ctc || emp.monthlySalary || 0;
          const calcResult = calculateProRataSalary(rec, recMonth, recYear, paydays, backupRate);

          // Prefer the calculated rate if it's a pro-rata month, else prefer saved monthlyRate from Attendance Sheet
          const monthlyRate = calcResult.isProRata ? calcResult.monthlyRate : ((rec.monthlyRate != null && rec.monthlyRate !== '') ? parseFloat(rec.monthlyRate) : calcResult.monthlyRate);
          const salaryPaid = (recDaysInMonth > 0) ? (monthlyRate / recDaysInMonth) * paydays : 0;

          let displayRemarks = remarks;
          if (calcResult.isProRata) {
            displayRemarks = calcResult.proRataRemarks + (remarks ? " | " + remarks : "");
          }

          return {
            serialNo: idx + 1,
            employeeCode: rec.employeeCode || '',
            employeeName: rec.employeeName || emp.employeeName || '',
            designation: emp.employeeDesignation || '',
            dateOfJoining: emp.dateOfJoining || '',
            lastWorkingDay: lastWorkingDay || '—',
            paydays: paydays,
            monthlyRate: monthlyRate,
            salaryPaid: salaryPaid,
            remarks: displayRemarks
          };
        });
      } catch (annexErr) {
        console.error("Error compiling annexure data:", annexErr);
      }

      // 3. Upload Signature File
      let signatureFileId = null;
      let signatureFileName = "";

      if (sigFileInput.files && sigFileInput.files.length > 0) {
        btn.textContent = 'Uploading Signature...';
        const sigFile = sigFileInput.files[0];
        signatureFileName = sigFile.name;

        try {
          const formData = new FormData();
          formData.append('file', sigFile);
          formData.append('category', 'other');
          formData.append('relatedEntityType', 'Invoice');

          const fileRes = await fetch(`${API_BASE}/files/upload`, {
            method: 'POST',
            headers: {
              'Authorization': `Bearer ${localStorage.getItem('token')}`
            },
            body: formData
          });

          const fileData = await fileRes.json();
          if (!fileData.success) {
            alert('Failed to upload signature image: ' + (fileData.message || 'Unknown error'));
            btn.disabled = false;
            btn.textContent = 'Generate Invoice';
            return;
          }

          signatureFileId = fileData.data.fileId || fileData.data._id;
        } catch (fileErr) {
          console.error("Error uploading signature file:", fileErr);
          alert('Error uploading signature image. Please try again.');
          btn.disabled = false;
          btn.textContent = 'Generate Invoice';
          return;
        }
      }

      // 4. Calculate Final Financials & Prepare Payload
      const salaryBilled = parseFloat(document.getElementById('invCalcSalary').value); // Rounded CTC
      const adminFee = parseFloat(document.getElementById('invCalcAdminFee').value); // Rounded Admin Fee
      const gst = parseFloat(document.getElementById('invCalcGST').value); // Decimal GST
      const totalAmount = parseFloat(document.getElementById('invCalcTotal').value); // Rounded Total

      const otherAmount = parseFloat(document.getElementById('invOtherAmount').value) || 0;
      const otherAmountDesc = document.getElementById('invOtherAmountDesc').value.trim() || 'Other Amount';

      const subTotal = salaryBilled + adminFee + otherAmount; // Rounded Sub Total
      const cgst = gst / 2;
      const sgst = gst / 2;

      const payload = {
        // Old fields for backward-compatibility
        month: getSelectedMonths().join(', '),
        projectName,
        ctc: salaryBilled, // Use rounded value for consistency
        workingDays,
        payDays,
        adminFeePercent,
        salaryBilled,
        adminFee,
        gst,
        totalAmount,
        description: invDescription,
        invoiceNo,
        invoiceDate,
        invoiceMonth,
        signatureFileId,
        signatureFileName,
        bankAccountName,
        bankAccountNo,
        bankIfsc,
        bankName,
        regCin,
        regPan,
        regGstn,
        regStateCode,
        regHsnSac,

        // New fields
        projectId: projectCode,
        projectCode: projectCode,
        year,
        to: {
          name: toName,
          designation: toDesignation,
          address: toAddress1 + (toAddress2 ? ", " + toAddress2 : ""),
          gstNo: toGstNo,
          state: toState,
          refWorkOrder: toRef
        },
        ctcAmount: salaryBilled,
        managementFeesPercent: adminFeePercent,
        managementFeesAmount: adminFee,
        otherAmount: otherAmount,
        otherAmountDesc: otherAmountDesc,
        subTotal,
        cgst,
        sgst,
        total: totalAmount,
        amountInWords: numberToIndianWords(totalAmount),
        bankDetails: {
          accountNo: bankAccountNo,
          ifsCode: bankIfsc,
          cin: regCin,
          panNo: regPan,
          gstnNo: regGstn,
          stateCode: regStateCode,
          hsnSac: regHsnSac
        },
        annexureData,
        status: 'pending',
        generatedBy: localStorage.getItem('employeeName') || "Admin"
      };

      if (btn) btn.textContent = 'Saving Invoice...';
      if (btnBank) btnBank.textContent = 'Saving Invoice...';

      try {
        const res = await fetch(`${API_BASE}/invoices`, {
          method: 'POST',
          headers: getAuthHeaders(),
          body: JSON.stringify(payload)
        });

        const data = await res.json();
        if (data.success) {
          alert('Invoice generated and sent to Accounts.');
          document.getElementById('raiseInvoiceForm').reset();
          document.getElementById('invSignatureFileName').textContent = 'No file chosen';
          document.getElementById('invSignatureFileName').style.color = '#64748b';
          if (document.getElementById('invDocumentFileName')) {
            document.getElementById('invDocumentFileName').textContent = 'No file chosen';
            document.getElementById('invDocumentFileName').style.color = '#64748b';
          }
          calculateInvoice();

          setTimeout(() => {
            switchInvTab('list');
          }, 500);
        } else {
          alert(data.message || 'Failed to submit invoice.');
        }
      } catch (err) {
        console.error(err);
        alert('Connection error. Please try again.');
      } finally {
        if (btn) { btn.disabled = false; btn.textContent = 'Generate Invoice'; }
        if (btnBank) { btnBank.disabled = false; btnBank.textContent = 'Generate Invoice'; }
      }
    }

    window._previewSignatureUrl = "";

    function handleDocumentFileChange(input) {
      const span = document.getElementById('invDocumentFileName');
      if (input.files && input.files[0]) {
        span.textContent = input.files[0].name;
        span.style.color = '#28a745';
      } else {
        span.textContent = 'No file chosen';
        span.style.color = '#64748b';
      }
    }

    function handleSignatureFileChange(input) {
      const span = document.getElementById('invSignatureFileName');
      if (input.files && input.files[0]) {
        span.textContent = input.files[0].name;
        span.style.color = '#28a745';

        // Read signature image temporarily for preview
        const reader = new FileReader();
        reader.onload = function (e) {
          window._previewSignatureUrl = e.target.result;
        };
        reader.readAsDataURL(input.files[0]);
      } else {
        span.textContent = 'No file chosen';
        span.style.color = '#64748b';
        window._previewSignatureUrl = "";
      }
    }

    function formatIndianCurrency(num, showDecimals = true) {
      if (isNaN(num)) return "0";
      const parts = num.toFixed(2).split('.');
      let lastThree = parts[0].substring(parts[0].length - 3);
      const otherParts = parts[0].substring(0, parts[0].length - 3);
      if (otherParts !== '') {
        lastThree = ',' + lastThree;
      }
      const res = otherParts.replace(/\B(?=(\d{2})+(?!\d))/g, ",") + lastThree;
      if (showDecimals) {
        const dec = parseFloat(parts[1]);
        if (dec === 0) {
          return res; // No decimals if it's .00
        }
        return res + "." + parts[1].replace(/0+$/, "");
      }
      return res;
    }

async function previewInvoice() {
      const month = document.getElementById('invMonth').value;
      const projectFull = document.getElementById('invProjectName').value.trim();
      const ctc = parseFloat(document.getElementById('invCTC').value);
      const invDescription = (document.getElementById('invDescription')?.value || '').trim();
      const workingDays = parseInt(document.getElementById('invWorkingDays').value);
      const payDays = parseFloat(document.getElementById('invPaydays').value);
      const adminFeePercent = parseFloat(document.getElementById('invAdminFeePercent').value) || 0;
      const invoiceNo = document.getElementById('invInvoiceNo').value.trim();
      const invoiceDate = document.getElementById('invInvoiceDate').value;
      const invoiceMonth = document.getElementById('invInvoiceMonth').value;

      const bankAccountName = document.getElementById('invBankAccountName').value.trim();
      const bankAccountNo = document.getElementById('invBankAccountNo').value.trim();
      const bankIfsc = document.getElementById('invBankIfsc').value.trim().toUpperCase();
      const bankName = document.getElementById('invBankName').value.trim();
      const regCin = document.getElementById('invRegCin').value.trim().toUpperCase();
      const regPan = document.getElementById('invRegPan').value.trim().toUpperCase();
      const regGstn = document.getElementById('invRegGstn').value.trim().toUpperCase();
      const regStateCode = document.getElementById('invRegStateCode').value.trim();
      const regHsnSac = document.getElementById('invRegHsnSac').value.trim();

      if (!month || !projectFull || isNaN(ctc) || isNaN(workingDays) || isNaN(payDays) || !invoiceNo || !invoiceDate ||
        !bankAccountName || !bankAccountNo || !bankIfsc || !bankName || !regCin || !regPan || !regGstn || !regStateCode || !regHsnSac) {
        alert('Please fill all required fields, including Bank and Registration Details, before previewing.');
        return;
      }

      const match = projectFull.match(/^(.*?) \((.*?)\)$/);
      const projectName = match ? match[1] : projectFull;
      const projectCode = match ? match[2] : "";

      // Fill dynamic preview text
      document.getElementById('prevInvoiceNo').textContent = invoiceNo;

      // Format Date to DD-MM-YYYY
      let formattedDate = invoiceDate;
      if (invoiceDate) {
        const dParts = invoiceDate.split('-');
        if (dParts.length === 3) {
          formattedDate = `${dParts[2]}-${dParts[1]}-${dParts[0]}`;
        }
      }
      document.getElementById('prevInvoiceDate').textContent = formattedDate;
      document.getElementById('prevInvoiceMonth').textContent = invoiceMonth;
      document.getElementById('prevProjectName').textContent = projectName;

      // Default empty recipient details
      document.getElementById('prevToName').textContent = "";
      document.getElementById('prevToDesignation').textContent = "";
      document.getElementById('prevToAddress1').textContent = "";
      document.getElementById('prevToAddress2').textContent = "";
      document.getElementById('prevToGstNo').textContent = "";
      document.getElementById('prevToState').textContent = "";
      document.getElementById('prevRef').textContent = "";

      // Fetch saved recipient details from /api/invoice-details for the current project
      try {
        const res = await fetch(`${API_BASE}/invoice-details`, {
          method: 'GET',
          headers: getAuthHeaders()
        });
        const data = await res.json();
        const records = data.invoiceDetails || [];
        const record = records.find(r =>
          (r.projectName && projectName && r.projectName.toLowerCase() === projectName.toLowerCase()) ||
          (r.projectName && projectCode && r.projectName.includes(projectCode))
        );

        if (record) {
          document.getElementById('prevToName').textContent = record.toName || '';
          document.getElementById('prevToDesignation').textContent = record.toDesignation || '';
          document.getElementById('prevToAddress1').textContent = record.toAddress1 || '';
          document.getElementById('prevToAddress2').textContent = record.toAddress2 || '';
          document.getElementById('prevToGstNo').textContent = record.gstNo || '';
          document.getElementById('prevToState').textContent = record.state || '';
          const refText = record.ref || '';
          document.getElementById('prevRef').textContent = refText.toLowerCase().startsWith("work order") ? refText : (refText ? "Work order – " + refText : '');
        } else {
          // Fallback to whatever is currently filled in the main form recipient details tab if any
          const detToName = document.getElementById('detailsToName')?.value;
          const detToDesg = document.getElementById('detailsToDesignation')?.value;
          const detToAddr1 = document.getElementById('detailsToAddress1')?.value;
          const detToAddr2 = document.getElementById('detailsToAddress2')?.value;
          const detGst = document.getElementById('detailsGstNo')?.value;
          const detState = document.getElementById('detailsState')?.value;
          const detRef = document.getElementById('detailsRef')?.value;

          document.getElementById('prevToName').textContent = detToName || "";
          document.getElementById('prevToDesignation').textContent = detToDesg || "";
          document.getElementById('prevToAddress1').textContent = detToAddr1 || "";
          document.getElementById('prevToAddress2').textContent = detToAddr2 || "";
          document.getElementById('prevToGstNo').textContent = detGst || "";
          document.getElementById('prevToState').textContent = detState || "";
          const refText = detRef || '';
          document.getElementById('prevRef').textContent = refText.toLowerCase().startsWith("work order") ? refText : (refText ? "Work order – " + refText : '');
        }
      } catch (err) {
        console.error("Error loading invoice details for preview:", err);
      }

      // Calculate and format financial tables
      const salaryBilled = parseFloat(document.getElementById('invCalcSalary').value) || 0;
      const adminFee = parseFloat(document.getElementById('invCalcAdminFee').value) || 0;
      const gst = parseFloat(document.getElementById('invCalcGST').value) || 0;
      const totalAmount = parseFloat(document.getElementById('invCalcTotal').value) || 0;

      const otherAmount = parseFloat(document.getElementById('invOtherAmount').value) || 0;
      const otherAmountDesc = document.getElementById('invOtherAmountDesc').value.trim() || 'Other Amount';

      const subTotal = salaryBilled + adminFee + otherAmount;
      const cgst = gst / 2;
      const sgst = gst / 2;

      // Calculate round off: difference between rounded total and exact unrounded total
      const exactTotal = subTotal + cgst + sgst;
      const roundOff = totalAmount - exactTotal;

      document.getElementById('prevAdminFeePercentLabel').textContent = adminFeePercent || 0;
      const adminFeeRow = document.getElementById('prevAdminFeeRow');
      if (adminFeeRow) {
        if (!adminFeePercent || adminFeePercent === 0) {
          adminFeeRow.style.display = 'none';
        } else {
          adminFeeRow.style.display = '';
        }
      }

      const otherAmountRow = document.getElementById('prevOtherAmountRow');
      if (otherAmountRow) {
        if (!otherAmount || otherAmount === 0) {
          otherAmountRow.style.display = 'none';
        } else {
          otherAmountRow.style.display = '';
          document.getElementById('prevOtherAmountDesc').textContent = otherAmountDesc;
          document.getElementById('prevOtherAmountVal').textContent = formatIndianCurrency(otherAmount);
        }
      }

      const descEl = document.getElementById('prevCtcDescription');
      if (descEl) descEl.textContent = invDescription || 'CTC of the employees';
      document.getElementById('prevCtcAmount').textContent = formatIndianCurrency(salaryBilled);
      document.getElementById('prevAdminFeeAmount').textContent = formatIndianCurrency(adminFee);
      document.getElementById('prevSubTotalAmount').textContent = formatIndianCurrency(subTotal);
      document.getElementById('prevGstAmount').textContent = formatIndianCurrency(gst);
      document.getElementById('prevRoundOff').textContent = (roundOff >= 0 ? "+" : "") + roundOff.toFixed(2);
      document.getElementById('prevTotalAmount').textContent = formatIndianCurrency(totalAmount, false) + ".00";

      // Amount in words
      document.getElementById('prevAmountInWords').textContent = numberToIndianWords(totalAmount);

      // Bank Details
      document.getElementById('prevBankHolderName').textContent = bankAccountName;
      document.getElementById('prevBankAccountNo').textContent = bankAccountNo;
      document.getElementById('prevBankIfsc').textContent = bankIfsc;
      document.getElementById('prevBankNameAndAddress').textContent = bankName;

      // Registration details
      document.getElementById('prevRegCin').textContent = regCin;
      document.getElementById('prevRegPan').textContent = regPan;
      document.getElementById('prevRegGstn').textContent = regGstn;
      document.getElementById('prevRegStateCode').textContent = regStateCode;
      document.getElementById('prevRegHsnSac').textContent = regHsnSac;

      // Signature display
      const sigImgContainer = document.getElementById('prevSignatureContainer');
      const prevSigImg = document.getElementById('prevSignatureImg');
      if (window._previewSignatureUrl) {
        prevSigImg.src = window._previewSignatureUrl;
        sigImgContainer.style.display = 'flex';
      } else {
        sigImgContainer.style.display = 'none';
      }

      // Display Modal
      document.getElementById('invoicePreviewModal').style.display = 'flex';
    }

async function renderSubmittedInvoices() {
      const tbody = document.getElementById('submittedInvoicesBody');
      tbody.innerHTML = '<tr><td colspan="7" style="text-align:center;">Loading...</td></tr>';

      try {
        const res = await fetch(`${API_BASE}/invoices`, {
          headers: getAuthHeaders()
        });
        const data = await res.json();
        window.submittedInvoicesList = data.invoices || [];

        if (data.success && data.invoices.length > 0) {
          let html = '';
          data.invoices.forEach(inv => {
            html += `
              <tr style="border-bottom: 1px solid #e0e5f0;">
                <td>${inv.month}</td>
                <td>${inv.projectName}</td>
                <td>${formatIndianCurrency(inv.salaryBilled || inv.ctcAmount || 0)}</td>
                <td>${formatIndianCurrency(inv.adminFee || inv.managementFeesAmount || 0)}</td>
                <td>${formatIndianCurrency(inv.gst || 0)}</td>
                <td style="font-weight:bold;color:#006db7;">${formatIndianCurrency(inv.totalAmount || inv.total || 0, false)}.00</td>
                <td style="text-align:center; position:relative;">
                  <div style="position:relative; display:inline-block;">
                    <button type="button" onclick="toggleInvoiceActionDropdown(event, '${inv._id}')" style="padding:6px 12px; font-size:12px; background:#006db7; color:white; border:none; border-radius:6px; font-weight:600; cursor:pointer; display:inline-flex; align-items:center; gap:4px; transition: all 0.2s;" onmouseover="this.style.background='#005a96'" onmouseout="this.style.background='#006db7'">
                      👁️ View <span style="font-size:9px;">▼</span>
                    </button>
                    <div id="action-dropdown-${inv._id}" class="invoice-action-dropdown" style="display:none; position:absolute; right:0; top:100%; background-color:#fff; min-width:180px; box-shadow:0px 8px 16px 0px rgba(0,0,0,0.15); z-index:100; border-radius:8px; border:1px solid #e2e8f0; margin-top:4px; overflow:hidden; padding:4px 0;">
                      <a href="#" onclick="viewSubmittedTaxInvoice(event, '${inv._id}')" style="color:#334155; padding:8px 16px; text-decoration:none; display:block; font-size:13px; text-align:left; font-weight:500; transition:all 0.2s;" onmouseover="this.style.background='#f1f5f9'" onmouseout="this.style.background='none'">📄 Tax Invoice</a>
                      <a href="#" onclick="viewSubmittedAnnexure(event, '${inv._id}')" style="color:#334155; padding:8px 16px; text-decoration:none; display:block; font-size:13px; text-align:left; font-weight:500; transition:all 0.2s;" onmouseover="this.style.background='#f1f5f9'" onmouseout="this.style.background='none'">📊 Annexure-I (Attendance)</a>
                      <a href="#" onclick="viewSubmittedCalculations(event, '${inv._id}')" style="color:#334155; padding:8px 16px; text-decoration:none; display:block; font-size:13px; text-align:left; font-weight:500; transition:all 0.2s;" onmouseover="this.style.background='#f1f5f9'" onmouseout="this.style.background='none'">🧮 Calculations</a>
                    </div>
                  </div>
                </td>
              </tr>
            `;
          });
          tbody.innerHTML = html;
        } else {
          tbody.innerHTML = '<tr><td colspan="7" style="text-align:center;color:#777;">No invoices submitted yet.</td></tr>';
        }
      } catch (err) {
        console.error(err);
        tbody.innerHTML = '<tr><td colspan="7" style="text-align:center;color:red;">Failed to load invoices.</td></tr>';
      }
    }

function handleDocumentFileChange(input) {
      const span = document.getElementById('invDocumentFileName');
      if (input.files && input.files[0]) {
        span.textContent = input.files[0].name;
        span.style.color = '#28a745';
      } else {
        span.textContent = 'No file chosen';
        span.style.color = '#64748b';
      }
    }

function handleSignatureFileChange(input) {
      const span = document.getElementById('invSignatureFileName');
      if (input.files && input.files[0]) {
        span.textContent = input.files[0].name;
        span.style.color = '#28a745';

        // Read signature image temporarily for preview
        const reader = new FileReader();
        reader.onload = function (e) {
          window._previewSignatureUrl = e.target.result;
        };
        reader.readAsDataURL(input.files[0]);
      } else {
        span.textContent = 'No file chosen';
        span.style.color = '#64748b';
        window._previewSignatureUrl = "";
      }
    }

function numberToIndianWords(num) {
      if (isNaN(num)) return "";
      num = Math.round(num);
      if (num === 0) return "Rupees Zero Only";

      const a = [
        "", "One", "Two", "Three", "Four", "Five", "Six", "Seven", "Eight", "Nine", "Ten",
        "Eleven", "Twelve", "Thirteen", "Fourteen", "Fifteen", "Sixteen", "Seventeen", "Eighteen", "Nineteen"
      ];
      const b = ["", "", "Twenty", "Thirty", "Forty", "Fifty", "Sixty", "Seventy", "Eighty", "Ninety"];

      function g(n) {
        if (n < 20) return a[n];
        const digit = n % 10;
        return b[Math.floor(n / 10)] + (digit ? " " + a[digit] : "");
      }

      function convert(n) {
        if (n < 100) return g(n);
        if (n < 1000) return a[Math.floor(n / 100)] + " Hundred" + (n % 100 ? " " + convert(n % 100) : "");
        if (n < 100000) return convert(Math.floor(n / 1000)) + " Thousand" + (n % 1000 ? " " + convert(n % 1000) : "");
        if (n < 10000000) return convert(Math.floor(n / 100000)) + " Lakh" + (n % 100000 ? " " + convert(n % 100000) : "");
        return convert(Math.floor(n / 10000000)) + " Crore" + (n % 10000000 ? " " + convert(n % 10000000) : "");
      }

      let words = convert(num);
      return "Rupees " + words.trim().replace(/\s+/g, " ") + " Only";
    }

async function openFinalTableModal() {
      const projectFull = document.getElementById('invProjectName').value;
      const monthArr = getSelectedMonths();
      const year = document.getElementById('invYear').value;

      if (!projectFull || monthArr.length === 0 || !year) {
        alert('Please select Project Name, at least one Month, and Year first.');
        return;
      }

      // Extract project name from "Project Name (Code)"
      const match = projectFull.match(/^(.*?) \((.*?)\)$/);
      const projectName = match ? match[1] : projectFull;
      const projectCode = match ? match[2] : "";

      if (!projectCode) {
        alert('Invalid project code. Please select a valid project from the dropdown list.');
        return;
      }

      // Reset buttons to default state (Show Update, Hide Save)
      const updateBtn = document.getElementById('modalUpdateBtn');
      const saveBtn = document.getElementById('modalSaveBtn');
      if (updateBtn) updateBtn.style.display = 'inline-block';
      if (saveBtn) saveBtn.style.display = 'none';

      const tbody = document.getElementById('modalTableBody');
      tbody.innerHTML = '<tr><td colspan="10" style="text-align:center; padding: 20px;"><span style="color:#006db7; font-weight:600;">⌛ Loading attendance data...</span></td></tr>';

      // Show modal
      document.getElementById('finalTableModal').style.display = 'flex';
      document.getElementById('modalMonthNav').style.display = 'none'; // Hide until loaded
      document.getElementById('modalMonthTitle').textContent = `Loading...`;

      // Sort months chronologically
      const monthNames = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
      monthArr.sort((a, b) => monthNames.indexOf(a) - monthNames.indexOf(b));

      // Initialize state
      window.currentModalMonthsList = monthArr;
      window.currentModalYear = year;
      window.currentModalProjectCode = projectCode;
      window.currentModalProjectName = projectName;
      window.currentModalDataMap = {};
      window.currentModalMonthTotalsMap = {};

      try {
        // Fetch employee list for the project
        const empRes = await fetch(`${API_BASE}/onboarding/list?projectCode=${encodeURIComponent(projectCode)}`);
        const empData = await empRes.json();
        window.currentModalEmployees = empData.items || empData || [];

        // Fetch attendance for each month individually
        const fetchPromises = monthArr.map(async (m) => {
          const attRes = await fetch(`${API_BASE}/attendance?projectId=${encodeURIComponent(projectCode)}&month=${encodeURIComponent(m)}&year=${encodeURIComponent(year)}`);
          const responseData = await attRes.json();
          const savedRecords = responseData.success ? responseData.data : responseData;
          window.currentModalDataMap[m] = savedRecords || [];

          // Pre-calculate total for this month if records exist
          let monthTotal = 0;
          if (savedRecords && savedRecords.length > 0) {
            savedRecords.forEach(rec => {
              const emp = window.currentModalEmployees.find(e => String(e.employeeCode || '').trim() === String(rec.employeeCode || '').trim()) || {};
              const recDaysInMonth = getDaysInMonthForYear(m, parseInt(year));
              const paydays = rec.payday != null ? rec.payday : recDaysInMonth;
              const backupRate = emp.monthlyCTC || emp.ctc || emp.monthlySalary || 0;
              const calcResult = calculateProRataSalary(rec, m, year, paydays, backupRate);
              monthTotal += calcResult.salaryPaid;
            });
          }
          window.currentModalMonthTotalsMap[m] = monthTotal;
        });

        await Promise.all(fetchPromises);

        window.currentModalMonthIndex = 0;
        renderFinalTableMonth(window.currentModalMonthIndex);

      } catch (err) {
        console.error("Error loading final table data:", err);
        tbody.innerHTML = '<tr><td colspan="10" style="text-align:center; padding: 20px; color: #e74c3c; font-weight:600;">⚠️ Error fetching attendance data. Please try again.</td></tr>';
        document.getElementById('modalTotalMonthlyRate').textContent = '₹ 0.00';
        document.getElementById('modalTotalSalaryPaid').textContent = '₹ 0.00';
      }
    }

function closeFinalTableModal() {
      document.getElementById('finalTableModal').style.display = 'none';
    }

async function renderFinalTableMonth(index) {
      const month = window.currentModalMonthsList[index];
      const year = window.currentModalYear;
      const employees = window.currentModalEmployees;
      const savedRecords = window.currentModalDataMap[month] || [];
      window.currentModalRecords = savedRecords; // For saveModalChanges compatibility

      // Update Nav UI
      const navEl = document.getElementById('modalMonthNav');
      if (window.currentModalMonthsList.length > 1) {
        navEl.style.display = 'flex';
        const shortYear = year.toString().slice(-2);
        document.getElementById('modalMonthIndicator').textContent = `${month}-${shortYear} (${index + 1} of ${window.currentModalMonthsList.length})`;

        document.getElementById('modalPrevBtn').disabled = (index === 0);
        document.getElementById('modalPrevBtn').style.opacity = (index === 0) ? '0.5' : '1';
        document.getElementById('modalPrevBtn').style.cursor = (index === 0) ? 'not-allowed' : 'pointer';

        document.getElementById('modalNextBtn').disabled = (index === window.currentModalMonthsList.length - 1);
        document.getElementById('modalNextBtn').style.opacity = (index === window.currentModalMonthsList.length - 1) ? '0.5' : '1';
        document.getElementById('modalNextBtn').style.cursor = (index === window.currentModalMonthsList.length - 1) ? 'not-allowed' : 'pointer';
      } else {
        navEl.style.display = 'none';
      }

      document.getElementById('modalMonthTitle').textContent = `For the Month of ${month} ${year}`;

      const tbody = document.getElementById('modalTableBody');

      if (!savedRecords || savedRecords.length === 0) {
        tbody.innerHTML = `<tr><td colspan="10" style="text-align:center; padding: 20px; color: #e74c3c; font-weight:600;">⚠️ No saved attendance / monthly payout records found for ${month} ${year}. Please fill and save the attendance sheet first.</td></tr>`;
        document.getElementById('modalTotalMonthlyRate').textContent = '₹ 0.00';
        document.getElementById('modalTotalSalaryPaid').textContent = '₹ 0.00';

        const updateBtn = document.getElementById('modalUpdateBtn');
        if (updateBtn) updateBtn.style.display = 'none';

        window.currentModalMonthTotalsMap[month] = 0;
        updateInvoiceCTCField(0);
        return;
      }

      // Restore update button
      const updateBtn = document.getElementById('modalUpdateBtn');
      const saveBtn = document.getElementById('modalSaveBtn');
      if (updateBtn) updateBtn.style.display = 'inline-block';
      if (saveBtn) saveBtn.style.display = 'none';

      let totalMonthlyRate = 0;
      let totalSalaryPaid = 0;
      let html = '';

      savedRecords.forEach((rec, idx) => {
        const emp = employees.find(e => String(e.employeeCode || '').trim() === String(rec.employeeCode || '').trim()) || {};

        const recDaysInMonth = getDaysInMonthForYear(month, parseInt(year));
        const paydays = rec.payday != null ? rec.payday : recDaysInMonth;
        let remarks = rec.remark || '';
        const lastWorkingDay = rec.dateOfLeaving || emp.lastWorkingDay || '—';

        const backupRate = emp.monthlyCTC || emp.ctc || emp.monthlySalary || 0;
        const calcResult = calculateProRataSalary(rec, month, year, paydays, backupRate);

        // Prefer the calculated rate if it's a pro-rata month, else prefer saved monthlyRate from Attendance Sheet
        const monthlyRate = calcResult.isProRata ? calcResult.monthlyRate : ((rec.monthlyRate != null && rec.monthlyRate !== '') ? parseFloat(rec.monthlyRate) : calcResult.monthlyRate);
        const salaryPaid = (recDaysInMonth > 0) ? (monthlyRate / recDaysInMonth) * paydays : 0;

        let displayRemarks = remarks;
        if (calcResult.isProRata) {
          displayRemarks = calcResult.proRataRemarks + (remarks ? " | " + remarks : "");
        }

        totalMonthlyRate += monthlyRate;
        totalSalaryPaid += salaryPaid;

        html += `
            <tr>
              <td>${idx + 1}</td>
              <td>${rec.employeeCode || '—'}</td>
              <td>${rec.employeeName || emp.employeeName || ''}</td>
              <td>${emp.employeeDesignation || ''}</td>
              <td>${emp.dateOfJoining || ''}</td>
              <td>${lastWorkingDay || '—'}</td>
              <td>
                <input type="number" class="modal-payday-input" 
                  value="${paydays}"
                  data-employee-code="${rec.employeeCode || ''}"
                  data-monthly-rate="${monthlyRate}"
                  data-days-in-month="${recDaysInMonth}"
                  data-record-month="${month}"
                  data-record-year="${year}"
                  data-is-pro-rata="${calcResult.isProRata}"
                  data-pro-rata-remarks="${calcResult.proRataRemarks}"
                  oninput="calculateModalRowSalary(this)"
                  disabled
                  style="width: 60px; text-align: center; border: 1px solid #d0d5dd; border-radius: 4px; padding: 4px; box-sizing: border-box; background: transparent;"
                >
              </td>
              <td>
                <input type="number" class="modal-monthly-rate-input"
                  value="${monthlyRate.toFixed(2)}"
                  data-employee-code="${rec.employeeCode || ''}"
                  data-days-in-month="${recDaysInMonth}"
                  data-is-pro-rata="${calcResult.isProRata}"
                  data-pro-rata-remarks="${calcResult.proRataRemarks}"
                  oninput="calculateModalRowSalary(this)"
                  disabled
                  style="width: 90px; text-align: right; border: 1px solid #d0d5dd; border-radius: 4px; padding: 4px; box-sizing: border-box; background: transparent;"
                >
              </td>
              <td class="modal-salary-cell">₹ ${salaryPaid.toFixed(2)}${calcResult.isProRata ? `<br><small style="color: #64748b; font-size: 11px; font-weight: 500;">${calcResult.proRataRemarks}</small>` : ''}</td>
              <td>${displayRemarks || '—'}</td>
            </tr>
          `;
      });

      tbody.innerHTML = html;
      document.getElementById('modalTotalMonthlyRate').textContent = `₹ ${totalMonthlyRate.toFixed(2)}`;
      document.getElementById('modalTotalSalaryPaid').textContent = `₹ ${totalSalaryPaid.toFixed(2)}`;

      window.currentModalMonthTotalsMap[month] = totalSalaryPaid;
      updateInvoiceCTCField(totalSalaryPaid);
    }

    function calculateModalRowSalary(inputEl) {
      // Find the closest row
      const tr = inputEl.closest('tr');
      const paydayInput = tr.querySelector('.modal-payday-input');
      const monthlyRateInput = tr.querySelector('.modal-monthly-rate-input');

      const paydays = parseFloat(paydayInput ? paydayInput.value : 0) || 0;
      const monthlyRate = parseFloat(monthlyRateInput ? monthlyRateInput.value : 0) || 0;
      const daysInMonth = parseFloat(inputEl.getAttribute('data-days-in-month')) || 30;
      const isProRata = inputEl.getAttribute('data-is-pro-rata') === 'true';
      const proRataRemarks = inputEl.getAttribute('data-pro-rata-remarks') || '';

      const salaryPaid = daysInMonth > 0 ? (monthlyRate / daysInMonth) * paydays : 0;

      // Update salary cell
      const salaryCell = tr.querySelector('.modal-salary-cell');
      if (salaryCell) {
        salaryCell.innerHTML = `₹ ${salaryPaid.toFixed(2)}${isProRata ? `<br><small style="color: #64748b; font-size: 11px; font-weight: 500;">${proRataRemarks}</small>` : ''}`;
      }

      // Sync the data-monthly-rate attribute on payday input so totals remain accurate
      if (paydayInput) {
        paydayInput.setAttribute('data-monthly-rate', monthlyRate);
      }

      // Recalculate totals for the whole modal
      let totalMonthlyRate = 0;
      let totalSalaryPaid = 0;

      document.querySelectorAll('#modalTableBody tr').forEach(row => {
        const rateInput = row.querySelector('.modal-monthly-rate-input');
        const sPaidEl = row.querySelector('.modal-salary-cell');

        if (rateInput) {
          const val = parseFloat(rateInput.value) || 0;
          totalMonthlyRate += val;
        }
        if (sPaidEl) {
          const firstNode = sPaidEl.firstChild;
          const valText = firstNode ? firstNode.textContent : sPaidEl.textContent;
          const val = parseFloat(valText.replace(/[₹\s,]/g, '')) || 0;
          totalSalaryPaid += val;
        }
      });

      document.getElementById('modalTotalMonthlyRate').textContent = `₹ ${totalMonthlyRate.toFixed(2)}`;
      document.getElementById('modalTotalSalaryPaid').textContent = `₹ ${totalSalaryPaid.toFixed(2)}`;

      // Auto-populate the total calculated salary into the CTC field of the form
      window.currentModalMonthTotalsMap[window.currentModalMonthsList[window.currentModalMonthIndex]] = totalSalaryPaid;
      updateInvoiceCTCField(totalSalaryPaid);
    }

    function enableModalEditing() {
      // Enable payday input fields
      const inputs = document.querySelectorAll('.modal-payday-input');
      inputs.forEach(input => {
        input.disabled = false;
        input.style.border = '1px solid #006db7';
        input.style.background = '#fff';
      });

      // Enable monthly rate input fields
      const rateInputs = document.querySelectorAll('.modal-monthly-rate-input');
      rateInputs.forEach(input => {
        input.disabled = false;
        input.style.border = '1px solid #e67e22';
        input.style.background = '#fffbf5';
        input.title = 'Edit Monthly Rate (will update Salary Paid)';
      });

      // Show Save button, Hide Update button
      document.getElementById('modalUpdateBtn').style.display = 'none';
      document.getElementById('modalSaveBtn').style.display = 'inline-block';

      // Disable navigation while editing
      const prevBtn = document.getElementById('modalPrevBtn');
      const nextBtn = document.getElementById('modalNextBtn');
      if (prevBtn) { prevBtn.disabled = true; prevBtn.style.opacity = '0.5'; prevBtn.style.cursor = 'not-allowed'; }
      if (nextBtn) { nextBtn.disabled = true; nextBtn.style.opacity = '0.5'; nextBtn.style.cursor = 'not-allowed'; }
    }

    async function saveModalChanges() {
      const projectCode = window.currentModalProjectCode;
      const projectName = window.currentModalProjectName;

      if (!projectCode) {
        alert('Invalid project code.');
        return;
      }

      const saveBtn = document.getElementById('modalSaveBtn');
      saveBtn.disabled = true;
      saveBtn.textContent = 'Saving...';

      try {
        const currentMonth = window.currentModalMonthsList[window.currentModalMonthIndex];
        const currentYear = window.currentModalYear;
        const recordsToSave = [];

        document.querySelectorAll('#modalTableBody tr').forEach(row => {
          const input = row.querySelector('.modal-payday-input');
          const rateInput = row.querySelector('.modal-monthly-rate-input');
          if (input) {
            const employeeCode = input.getAttribute('data-employee-code');
            const payday = parseFloat(input.value) || 0;
            const editedMonthlyRate = rateInput ? (parseFloat(rateInput.value) || 0) : null;

            // Find matching saved record to keep other details intact
            const existingRecord = (window.currentModalRecords || []).find(r =>
              String(r.employeeCode).trim() === String(employeeCode).trim()
            ) || {};

            const recordEntry = {
              employeeCode: employeeCode,
              employeeName: existingRecord.employeeName || row.querySelectorAll('td')[2]?.textContent || '',
              payday: payday,
              lop: existingRecord.lop || 0,
              remark: existingRecord.remark || '',
              hrSpoc: existingRecord.hrSpoc || '',
              monthlyCtc: existingRecord.monthlyCtc || existingRecord.monthlyCTC || '',
              savedBy: existingRecord.savedBy || 'Admin'
            };

            // Include edited monthlyRate if user changed it
            if (editedMonthlyRate !== null) {
              recordEntry.monthlyRate = editedMonthlyRate;
            }

            recordsToSave.push(recordEntry);
          }
        });

        const payload = {
          projectId: projectCode,
          projectName: projectName,
          month: currentMonth,
          year: currentYear,
          records: recordsToSave
        };

        const res = await fetch(`${API_BASE}/attendance/save`, {
          method: 'POST',
          headers: getAuthHeaders(),
          body: JSON.stringify(payload)
        });

        if (!res.ok) throw new Error(`Failed to save for ${currentMonth} ${currentYear}`);

        alert('✅ Attendance records successfully saved!');

        // Re-fetch this month's data and re-render
        const attRes = await fetch(`${API_BASE}/attendance?projectId=${encodeURIComponent(projectCode)}&month=${encodeURIComponent(currentMonth)}&year=${encodeURIComponent(currentYear)}`);
        const responseData = await attRes.json();
        window.currentModalDataMap[currentMonth] = responseData.success ? responseData.data : responseData;

        renderFinalTableMonth(window.currentModalMonthIndex);

      } catch (err) {
        console.error("Error saving modal changes:", err);
        alert('❌ Failed to save attendance changes: ' + err.message);
      } finally {
        saveBtn.disabled = false;
        saveBtn.textContent = 'Save';
      }
    }

function nextFinalTableMonth() {
      if (window.currentModalMonthIndex < window.currentModalMonthsList.length - 1) {
        window.currentModalMonthIndex++;
        renderFinalTableMonth(window.currentModalMonthIndex);
      }
    }

function prevFinalTableMonth() {
      if (window.currentModalMonthIndex > 0) {
        window.currentModalMonthIndex--;
        renderFinalTableMonth(window.currentModalMonthIndex);
      }
    }

function calculateModalRowSalary(inputEl) {
      // Find the closest row
      const tr = inputEl.closest('tr');
      const paydayInput = tr.querySelector('.modal-payday-input');
      const monthlyRateInput = tr.querySelector('.modal-monthly-rate-input');

      const paydays = parseFloat(paydayInput ? paydayInput.value : 0) || 0;
      const monthlyRate = parseFloat(monthlyRateInput ? monthlyRateInput.value : 0) || 0;
      const daysInMonth = parseFloat(inputEl.getAttribute('data-days-in-month')) || 30;
      const isProRata = inputEl.getAttribute('data-is-pro-rata') === 'true';
      const proRataRemarks = inputEl.getAttribute('data-pro-rata-remarks') || '';

      const salaryPaid = daysInMonth > 0 ? (monthlyRate / daysInMonth) * paydays : 0;

      // Update salary cell
      const salaryCell = tr.querySelector('.modal-salary-cell');
      if (salaryCell) {
        salaryCell.innerHTML = `₹ ${salaryPaid.toFixed(2)}${isProRata ? `<br><small style="color: #64748b; font-size: 11px; font-weight: 500;">${proRataRemarks}</small>` : ''}`;
      }

      // Sync the data-monthly-rate attribute on payday input so totals remain accurate
      if (paydayInput) {
        paydayInput.setAttribute('data-monthly-rate', monthlyRate);
      }

      // Recalculate totals for the whole modal
      let totalMonthlyRate = 0;
      let totalSalaryPaid = 0;

      document.querySelectorAll('#modalTableBody tr').forEach(row => {
        const rateInput = row.querySelector('.modal-monthly-rate-input');
        const sPaidEl = row.querySelector('.modal-salary-cell');

        if (rateInput) {
          const val = parseFloat(rateInput.value) || 0;
          totalMonthlyRate += val;
        }
        if (sPaidEl) {
          const firstNode = sPaidEl.firstChild;
          const valText = firstNode ? firstNode.textContent : sPaidEl.textContent;
          const val = parseFloat(valText.replace(/[₹\s,]/g, '')) || 0;
          totalSalaryPaid += val;
        }
      });

      document.getElementById('modalTotalMonthlyRate').textContent = `₹ ${totalMonthlyRate.toFixed(2)}`;
      document.getElementById('modalTotalSalaryPaid').textContent = `₹ ${totalSalaryPaid.toFixed(2)}`;

      // Auto-populate the total calculated salary into the CTC field of the form
      window.currentModalMonthTotalsMap[window.currentModalMonthsList[window.currentModalMonthIndex]] = totalSalaryPaid;
      updateInvoiceCTCField(totalSalaryPaid);
    }

function enableModalEditing() {
      // Enable payday input fields
      const inputs = document.querySelectorAll('.modal-payday-input');
      inputs.forEach(input => {
        input.disabled = false;
        input.style.border = '1px solid #006db7';
        input.style.background = '#fff';
      });

      // Enable monthly rate input fields
      const rateInputs = document.querySelectorAll('.modal-monthly-rate-input');
      rateInputs.forEach(input => {
        input.disabled = false;
        input.style.border = '1px solid #e67e22';
        input.style.background = '#fffbf5';
        input.title = 'Edit Monthly Rate (will update Salary Paid)';
      });

      // Show Save button, Hide Update button
      document.getElementById('modalUpdateBtn').style.display = 'none';
      document.getElementById('modalSaveBtn').style.display = 'inline-block';

      // Disable navigation while editing
      const prevBtn = document.getElementById('modalPrevBtn');
      const nextBtn = document.getElementById('modalNextBtn');
      if (prevBtn) { prevBtn.disabled = true; prevBtn.style.opacity = '0.5'; prevBtn.style.cursor = 'not-allowed'; }
      if (nextBtn) { nextBtn.disabled = true; nextBtn.style.opacity = '0.5'; nextBtn.style.cursor = 'not-allowed'; }
    }

function checkShowViewFinalTable() {
      const project = document.getElementById('invProjectName').value;
      const months = getSelectedMonths();
      const year = document.getElementById('invYear').value;
      const container = document.getElementById('raiseInvoiceButtonsContainer');
      const btnFinalTable = document.getElementById('btnViewFinalTable');
      const btnInvDetails = document.getElementById('btnViewInvoiceDetails');

      if (project) {
        if (container) container.style.display = 'inline-flex';
        if (btnInvDetails) btnInvDetails.style.display = 'inline-flex';

        if (months.length > 0 && year) {
          if (btnFinalTable) btnFinalTable.style.display = 'inline-flex';
        } else {
          if (btnFinalTable) btnFinalTable.style.display = 'none';
        }
      } else {
        if (container) container.style.display = 'none';
      }
    }

function updateWorkingDays() {
      const monthInput = document.getElementById('invMonth');
      const yearInput = document.getElementById('invYear');
      if (!monthInput || !monthInput.value || !yearInput || !yearInput.value) {
        document.getElementById('invWorkingDays').value = '';
        document.getElementById('invPaydays').value = '';
        calculateInvoice();
        return;
      }

      const selected = monthInput.value.split(',').filter(Boolean);
      const baseYear = yearInput.value;
      const monthsWithYears = getSelectedMonthsWithYears(selected, baseYear);

      let totalDays = 0;
      monthsWithYears.forEach(my => {
        totalDays += getDaysInMonthForYear(my.month, my.year);
      });

      document.getElementById('invWorkingDays').value = totalDays;
      document.getElementById('invPaydays').value = totalDays;
      calculateInvoice();
    }

function getDaysInMonthForYear(monthName, year) {
      const months = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
      const monthIndex = months.indexOf(monthName);
      const targetYear = year || new Date().getFullYear();
      return new Date(targetYear, monthIndex + 1, 0).getDate();
    }

function getSelectedMonthsWithYears(selectedMonths, baseYear) {
      if (!selectedMonths || selectedMonths.length === 0) return [];
      const monthNames = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
      const indices = selectedMonths.map(m => monthNames.indexOf(m)).filter(idx => idx > -1);
      if (indices.length === 0) return [];

      let bestStart = indices[0];
      let minSpan = 12;
      for (let s of indices) {
        let maxOffset = 0;
        for (let m of indices) {
          let offset = (m - s + 12) % 12;
          if (offset > maxOffset) maxOffset = offset;
        }
        if (maxOffset < minSpan) {
          minSpan = maxOffset;
          bestStart = s;
        }
      }

      return selectedMonths.map(m => {
        const idx = monthNames.indexOf(m);
        const offset = (idx - bestStart + 12) % 12;
        const year = parseInt(baseYear) + Math.floor((bestStart + offset) / 12);
        return { month: m, year: year };
      });
    }

async function calculateProRataSalary(rec, month, year, paydays, empBackupRate = 0) {
      const monthsList = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
      const shortMonths = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
      const recordMonthIndex = monthsList.indexOf(month) !== -1 ? monthsList.indexOf(month) : shortMonths.indexOf(month);
      const recordYear = parseInt(year);

      const recDaysInMonth = getDaysInMonthForYear(month, recordYear);
      const effectivePaydays = paydays != null ? paydays : recDaysInMonth;

      // 1. Fallback / base rate calculation if revision fields aren't active
      const rawRate = rec.monthlyCtc || rec.monthlyCTC;
      let monthlyRate = 0;
      if (rawRate) {
        monthlyRate = parseFloat(String(rawRate).replace(/,/g, '')) || 0;
      } else {
        monthlyRate = parseFloat(String(empBackupRate).replace(/,/g, '')) || 0;
        if (monthlyRate > 100000) {
          monthlyRate = monthlyRate / 12;
        }
      }

      // 2. Check for mid-month salary revision
      if (rec.revisedFrom && rec.oldCtc && rec.newCtc) {
        const revDateStr = String(rec.revisedFrom).trim();
        if (revDateStr.length >= 10) {
          const revYear = parseInt(revDateStr.substring(0, 4));
          const revMonthIndex = parseInt(revDateStr.substring(5, 7)) - 1;
          const revDay = parseInt(revDateStr.substring(8, 10));

          if (revYear === recordYear && revMonthIndex === recordMonthIndex) {
            // Yes, this is a mid-month salary revision!
            const oldCtcVal = parseFloat(String(rec.oldCtc).replace(/,/g, '')) || 0;
            const newCtcVal = parseFloat(String(rec.newCtc).replace(/,/g, '')) || 0;

            const daysBefore = revDay - 1;
            const daysAfter = recDaysInMonth - daysBefore;

            if (daysBefore === 0) {
              // If revision starts on the 1st of the month, no pro-rata logic needed.
              monthlyRate = newCtcVal;
              // Let it fall through to standard calculation below.
            } else {
              const oldCtcPerDay = oldCtcVal / recDaysInMonth;
              const newCtcPerDay = newCtcVal / recDaysInMonth;

              // Compute full salary for each period and add
              const fullMonthTotal = (oldCtcPerDay * daysBefore) + (newCtcPerDay * daysAfter);

              // Scale by effectivePaydays if different from full month
              const salaryPaid = recDaysInMonth > 0 ? (fullMonthTotal / recDaysInMonth) * effectivePaydays : 0;

              const shortMonthName = shortMonths[recordMonthIndex] || month.substring(0, 3);
              const zeroPad = (num) => String(num).padStart(2, '0');
              const proRataRemarks = `Pro-rata: 01-${shortMonthName} to ${zeroPad(daysBefore)}-${shortMonthName} (${daysBefore} days @ ₹${oldCtcVal.toLocaleString()}) + ${zeroPad(revDay)}-${shortMonthName} to ${zeroPad(recDaysInMonth)}-${shortMonthName} (${daysAfter} days @ ₹${newCtcVal.toLocaleString()})`;

              return {
                isProRata: true,
                salaryPaid: salaryPaid,
                monthlyRate: fullMonthTotal, // The blended rate for the full month
                proRataRemarks: proRataRemarks,
                daysBefore,
                daysAfter,
                oldCtcVal,
                newCtcVal
              };
            }
          }
        }
      }

      // Not pro-rata: use standard calculation
      const salaryPaid = recDaysInMonth > 0 ? (monthlyRate / recDaysInMonth) * effectivePaydays : 0;
      return {
        isProRata: false,
        salaryPaid: salaryPaid,
        monthlyRate: monthlyRate,
        proRataRemarks: ""
      };
    }

    function getSelectedMonthsWithYears(selectedMonths, baseYear) {
      if (!selectedMonths || selectedMonths.length === 0) return [];
      const monthNames = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
      const indices = selectedMonths.map(m => monthNames.indexOf(m)).filter(idx => idx > -1);
      if (indices.length === 0) return [];

      let bestStart = indices[0];
      let minSpan = 12;
      for (let s of indices) {
        let maxOffset = 0;
        for (let m of indices) {
          let offset = (m - s + 12) % 12;
          if (offset > maxOffset) maxOffset = offset;
        }
        if (maxOffset < minSpan) {
          minSpan = maxOffset;
          bestStart = s;
        }
      }

      return selectedMonths.map(m => {
        const idx = monthNames.indexOf(m);
        const offset = (idx - bestStart + 12) % 12;
        const year = parseInt(baseYear) + Math.floor((bestStart + offset) / 12);
        return { month: m, year: year };
      });
    }

    function updateWorkingDays() {
      const monthInput = document.getElementById('invMonth');
      const yearInput = document.getElementById('invYear');
      if (!monthInput || !monthInput.value || !yearInput || !yearInput.value) {
        document.getElementById('invWorkingDays').value = '';
        document.getElementById('invPaydays').value = '';
        calculateInvoice();
        return;
      }

      const selected = monthInput.value.split(',').filter(Boolean);
      const baseYear = yearInput.value;
      const monthsWithYears = getSelectedMonthsWithYears(selected, baseYear);

      let totalDays = 0;
      monthsWithYears.forEach(my => {
        totalDays += getDaysInMonthForYear(my.month, my.year);
      });

      document.getElementById('invWorkingDays').value = totalDays;
      document.getElementById('invPaydays').value = totalDays;
      calculateInvoice();
    }

    function calculateInvoice() {
      const ctc = parseFloat(document.getElementById('invCTC').value) || 0;
      const otherAmount = parseFloat(document.getElementById('invOtherAmount').value) || 0;
      const workingDays = parseFloat(document.getElementById('invWorkingDays').value) || 0;
      const payDays = parseFloat(document.getElementById('invPaydays').value) || 0;
      const adminFeePercent = parseFloat(document.getElementById('invAdminFeePercent').value) || 0;

      let salaryBilled = ctc;

      const adminFee = (adminFeePercent / 100) * salaryBilled;
      const salaryToBeBilled = salaryBilled + adminFee;
      const gst = 0.18 * (salaryToBeBilled + otherAmount);
      const totalAmount = salaryToBeBilled + otherAmount + gst;

      const roundedCtc = Math.round(salaryBilled);
      const roundedAdminFee = Math.round(adminFee);
      const roundedTotal = Math.round(totalAmount);

      document.getElementById('invCalcSalary').value = roundedCtc;
      document.getElementById('invCalcAdminFee').value = roundedAdminFee;
      document.getElementById('invCalcGST').value = gst ? gst.toFixed(2) : '0.00';
      document.getElementById('invCalcTotal').value = roundedTotal.toFixed(2);
    }

    function showInvMessage(text, type) {
      const el = document.getElementById('invMessage');
      el.textContent = text;
      el.className = type;
      el.style.display = 'block';
      if (type === "error") {
        el.style.background = "#f8d7da";
        el.style.border = "1px solid #f5c6cb";
        el.style.color = "#721c24";
      } else {
        el.style.background = "#d4edda";
        el.style.border = "1px solid #c3e6cb";
        el.style.color = "#155724";
      }
    }

    async function submitInvoiceRequest() {
      const month = document.getElementById('invMonth').value;
      const projectFull = document.getElementById('invProjectName').value.trim();
      const ctc = parseFloat(document.getElementById('invCTC').value);
      const invDescription = document.getElementById('invDescription').value.trim();
      const workingDays = parseInt(document.getElementById('invWorkingDays').value);
      const payDays = parseFloat(document.getElementById('invPaydays').value);
      const adminFeePercent = parseFloat(document.getElementById('invAdminFeePercent').value) || 0;
      const invoiceNo = document.getElementById('invInvoiceNo').value.trim();
      const invoiceDate = document.getElementById('invInvoiceDate').value;
      const invoiceMonth = document.getElementById('invInvoiceMonth').value;

      const bankAccountName = document.getElementById('invBankAccountName').value.trim();
      const bankAccountNo = document.getElementById('invBankAccountNo').value.trim();
      const bankIfsc = document.getElementById('invBankIfsc').value.trim().toUpperCase();
      const bankName = document.getElementById('invBankName').value.trim();
      const regCin = document.getElementById('invRegCin').value.trim().toUpperCase();
      const regPan = document.getElementById('invRegPan').value.trim().toUpperCase();
      const regGstn = document.getElementById('invRegGstn').value.trim().toUpperCase();
      const regStateCode = document.getElementById('invRegStateCode').value.trim();
      const regHsnSac = document.getElementById('invRegHsnSac').value.trim();

      const sigFileInput = document.getElementById('invSignatureFile');

      if (!month || !projectFull || isNaN(ctc) || isNaN(workingDays) || isNaN(payDays) || !invoiceNo || !invoiceDate ||
        !bankAccountName || !bankAccountNo || !bankIfsc || !bankName || !regCin || !regPan || !regGstn || !regStateCode || !regHsnSac) {
        alert('Please fill all required fields, including Bank and Registration Details.');
        return;
      }

      const btn = document.getElementById('invSubmitBtn');
      const btnBank = document.getElementById('invSubmitBtnBank');
      if (btn) { btn.disabled = true; btn.textContent = 'Preparing Invoice...'; }
      if (btnBank) { btnBank.disabled = true; btnBank.textContent = 'Preparing Invoice...'; }

      const match = projectFull.match(/^(.*?) \((.*?)\)$/);
      const projectName = match ? match[1] : projectFull;
      const projectCode = match ? match[2] : "";

      // 1. Fetch Recipient Details
      let toName = "";
      let toDesignation = "";
      let toAddress1 = "";
      let toAddress2 = "";
      let toGstNo = "";
      let toState = "";
      let toRef = "";

      try {
        const res = await fetch(`${API_BASE}/invoice-details`, {
          method: 'GET',
          headers: getAuthHeaders()
        });
        const data = await res.json();
        const records = data.invoiceDetails || [];
        const record = records.find(r =>
          (r.projectName && projectName && r.projectName.toLowerCase() === projectName.toLowerCase()) ||
          (r.projectName && projectCode && r.projectName.includes(projectCode))
        );

        if (record) {
          toName = record.toName || '';
          toDesignation = record.toDesignation || '';
          toAddress1 = record.toAddress1 || '';
          toAddress2 = record.toAddress2 || '';
          toGstNo = record.gstNo || '';
          toState = record.state || '';
          toRef = record.ref || '';
        } else {
          // Fallback to form inputs
          toName = document.getElementById('detailsToName')?.value || "";
          toDesignation = document.getElementById('detailsToDesignation')?.value || "";
          toAddress1 = document.getElementById('detailsToAddress1')?.value || "";
          toAddress2 = document.getElementById('detailsToAddress2')?.value || "";
          toGstNo = document.getElementById('detailsGstNo')?.value || "";
          toState = document.getElementById('detailsState')?.value || "";
          toRef = document.getElementById('detailsRef')?.value || "";
        }
      } catch (err) {
        console.error("Error fetching invoice recipient details:", err);
      }

      // 2. Fetch Annexure Attendance Data
      const year = document.getElementById('invYear')?.value || new Date().getFullYear().toString();
      let annexureData = [];
      try {
        const empRes = await fetch(`${API_BASE}/onboarding/list?projectCode=${encodeURIComponent(projectCode)}`);
        const empData = await empRes.json();
        const employees = empData.items || empData || [];

        const monthArr = month.split(',').filter(Boolean);
        let monthQuery = '';
        monthArr.forEach(m => {
          monthQuery += `&month[]=${encodeURIComponent(m)}`;
        });

        const attRes = await fetch(`${API_BASE}/attendance?projectId=${encodeURIComponent(projectCode)}${monthQuery}&year=${encodeURIComponent(year)}`);
        const responseData = await attRes.json();
        const savedRecords = responseData.success ? responseData.data : responseData;

        if (!savedRecords || savedRecords.length === 0) {
          alert('⚠️ No saved attendance / monthly payout records found for this project in this month. Please fill and save the attendance sheet first.');
          if (btn) { btn.disabled = false; btn.textContent = 'Generate Invoice'; }
          if (btnBank) { btnBank.disabled = false; btnBank.textContent = 'Generate Invoice & Annexure (With Bank)'; }
          return;
        }

        annexureData = savedRecords.map((rec, idx) => {
          const emp = employees.find(e => String(e.employeeCode || '').trim() === String(rec.employeeCode || '').trim()) || {};

          const recMonth = rec.month || monthArr[0];
          const recYear = rec.year || year;
          const recDaysInMonth = getDaysInMonthForYear(recMonth, parseInt(recYear));

          const paydays = rec.payday != null ? rec.payday : recDaysInMonth;
          let remarks = rec.remark || '';
          const lastWorkingDay = rec.lastWorkingDay || emp.lastWorkingDay || '';

          const backupRate = emp.monthlyCTC || emp.ctc || emp.monthlySalary || 0;
          const calcResult = calculateProRataSalary(rec, recMonth, recYear, paydays, backupRate);

          // Prefer the calculated rate if it's a pro-rata month, else prefer saved monthlyRate from Attendance Sheet
          const monthlyRate = calcResult.isProRata ? calcResult.monthlyRate : ((rec.monthlyRate != null && rec.monthlyRate !== '') ? parseFloat(rec.monthlyRate) : calcResult.monthlyRate);
          const salaryPaid = (recDaysInMonth > 0) ? (monthlyRate / recDaysInMonth) * paydays : 0;

          let displayRemarks = remarks;
          if (calcResult.isProRata) {
            displayRemarks = calcResult.proRataRemarks + (remarks ? " | " + remarks : "");
          }

          return {
            serialNo: idx + 1,
            employeeCode: rec.employeeCode || '',
            employeeName: rec.employeeName || emp.employeeName || '',
            designation: emp.employeeDesignation || '',
            dateOfJoining: emp.dateOfJoining || '',
            lastWorkingDay: lastWorkingDay || '—',
            paydays: paydays,
            monthlyRate: monthlyRate,
            salaryPaid: salaryPaid,
            remarks: displayRemarks
          };
        }

function initMonthDropdown() {
      const list = document.getElementById('invMonthDropdownList');
      if (!list) return;
      list.innerHTML = '';
      const monthNames = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
      const curMonthIndex = new Date().getMonth();
      const curMonthName = monthNames[curMonthIndex];

      monthNames.forEach(m => {
        const div = document.createElement('div');
        div.className = 'custom-multiselect-option';
        div.onclick = (e) => {
          if (e.target.tagName !== 'INPUT') {
            const cb = div.querySelector('input');
            if (cb) {
              cb.checked = !cb.checked;
              cb.dispatchEvent(new Event('change'));
            }
          }
        };

        const cb = document.createElement('input');
        cb.type = 'checkbox';
        cb.value = m;
        cb.checked = (m === curMonthName);
        cb.onchange = () => {
          updateMonthDropdownLabel();
          updateWorkingDays();
          checkShowViewFinalTable();
          if (window.syncInvoiceMonthFromSelectors) window.syncInvoiceMonthFromSelectors();
        };

        const label = document.createElement('span');
        label.textContent = m;

        div.appendChild(cb);
        div.appendChild(label);
        list.appendChild(div);
      });

      updateMonthDropdownLabel();
    }

function getSelectedMonths() {
      const list = document.getElementById('invMonthDropdownList');
      if (!list) return [];
      const checkboxes = list.querySelectorAll('input[type="checkbox"]:checked');
      return Array.from(checkboxes).map(cb => cb.value);
    }

function setSelectedMonths(months) {
      const list = document.getElementById('invMonthDropdownList');
      if (!list) return;
      const checkboxes = list.querySelectorAll('input[type="checkbox"]');
      checkboxes.forEach(cb => {
        cb.checked = months.includes(cb.value);
      });
      updateMonthDropdownLabel();
      updateWorkingDays();
      checkShowViewFinalTable();
      syncInvoiceMonthFromSelectors();
    }

function updateMonthDropdownLabel() {
      const selected = getSelectedMonths();
      const shortMap = {
        'January': 'Jan', 'February': 'Feb', 'March': 'Mar', 'April': 'Apr', 'May': 'May', 'June': 'Jun',
        'July': 'Jul', 'August': 'Aug', 'September': 'Sep', 'October': 'Oct', 'November': 'Nov', 'December': 'Dec'
      };
      const btnText = document.getElementById('invMonthSelectedText');
      const hiddenInput = document.getElementById('invMonth');
      if (!btnText || !hiddenInput) return;

      hiddenInput.value = selected.join(',');

      if (selected.length === 0) {
        btnText.textContent = "Select Month";
      } else if (selected.length <= 3) {
        btnText.textContent = selected.map(m => shortMap[m] || m.slice(0, 3)).join(', ');
      } else {
        btnText.textContent = `${selected.length} months selected`;
      }
    }

function getFormattedInvoiceMonth(selectedMonths, baseYear) {
      if (!selectedMonths || selectedMonths.length === 0) return '';
      const monthNames = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
      const shortMap = {
        'January': 'Jan', 'February': 'Feb', 'March': 'Mar', 'April': 'Apr', 'May': 'May', 'June': 'Jun',
        'July': 'Jul', 'August': 'Aug', 'September': 'Sep', 'October': 'Oct', 'November': 'Nov', 'December': 'Dec'
      };

      if (selectedMonths.length === 1) {
        const m = selectedMonths[0];
        const mStr = shortMap[m] || m.slice(0, 3);
        const yStr = String(baseYear).slice(-2);
        return `${mStr}-${yStr}`;
      }

      const indices = selectedMonths.map(m => monthNames.indexOf(m)).filter(idx => idx > -1);
      if (indices.length === 0) return '';

      let bestStart = indices[0];
      let minSpan = 12;

      for (let s of indices) {
        let maxOffset = 0;
        for (let m of indices) {
          let offset = (m - s + 12) % 12;
          if (offset > maxOffset) maxOffset = offset;
        }
        if (maxOffset < minSpan) {
          minSpan = maxOffset;
          bestStart = s;
        }
      }

      const sortedIndices = [...indices].sort((a, b) => {
        let offsetA = (a - bestStart + 12) % 12;
        let offsetB = (b - bestStart + 12) % 12;
        return offsetA - offsetB;
      });

      const firstIdx = sortedIndices[0];
      const lastIdx = sortedIndices[sortedIndices.length - 1];

      const firstMonthName = monthNames[firstIdx];
      const lastMonthName = monthNames[lastIdx];

      const firstMStr = shortMap[firstMonthName] || firstMonthName.slice(0, 3);
      const lastMStr = shortMap[lastMonthName] || lastMonthName.slice(0, 3);

      const lastOffset = (lastIdx - firstIdx + 12) % 12;
      const lastYear = parseInt(baseYear) + Math.floor((firstIdx + lastOffset) / 12);
      const yStr = String(lastYear).slice(-2);

      return `${firstMStr}-${lastMStr}-${yStr}`;
    }

async function openInvoiceDetailsModal() {
      const projectFull = document.getElementById('invProjectName').value;
      if (!projectFull) {
        alert('Please select a Project Name first.');
        return;
      }

      const match = projectFull.match(/^(.*?) \((.*?)\)$/);
      const projectName = match ? match[1] : projectFull;
      const projectCode = match ? match[2] : "";

      // Prefill Project Name in modal
      document.getElementById('modalInvProjName').value = projectName;

      // Clear other fields by default
      ['modalInvGst', 'modalInvToName', 'modalInvToDesg', 'modalInvToAddr1', 'modalInvToAddr2', 'modalInvState', 'modalInvRef'].forEach(id => {
        const el = document.getElementById(id);
        if (el) el.value = '';
      });

      // Show Modal
      document.getElementById('invoiceDetailsModal').style.display = 'flex';

      try {
        // Fetch saved invoice details
        const res = await fetch(`${API_BASE}/invoice-details`, {
          method: 'GET',
          headers: getAuthHeaders()
        });
        const data = await res.json();
        const records = data.invoiceDetails || [];

        // Find record matching project name
        const record = records.find(r =>
          (r.projectName && projectName && r.projectName.toLowerCase() === projectName.toLowerCase()) ||
          (r.projectName && projectCode && r.projectName.includes(projectCode))
        );

        if (record) {
          document.getElementById('modalInvGst').value = record.gstNo || '';
          document.getElementById('modalInvToName').value = record.toName || '';
          document.getElementById('modalInvToDesg').value = record.toDesignation || '';
          document.getElementById('modalInvToAddr1').value = record.toAddress1 || '';
          document.getElementById('modalInvToAddr2').value = record.toAddress2 || '';
          document.getElementById('modalInvState').value = record.state || '';
          document.getElementById('modalInvRef').value = record.ref || '';
        }
      } catch (err) {
        console.error("Error fetching invoice details:", err);
      }
    }

function closeInvoiceDetailsModal() {
      document.getElementById('invoiceDetailsModal').style.display = 'none';
    }

async function saveInvoiceDetailsModal() {
      const g = (id) => (document.getElementById(id)?.value || '').trim();

      const payload = {
        projectName: g('modalInvProjName'),
        toName: g('modalInvToName'),
        toDesignation: g('modalInvToDesg'),
        toAddress1: g('modalInvToAddr1'),
        toAddress2: g('modalInvToAddr2'),
        gstNo: g('modalInvGst').toUpperCase(),
        state: g('modalInvState'),
        ref: g('modalInvRef'),
      };

      if (!payload.projectName) {
        alert('Project Name is required.');
        return;
      }

      const btn = document.getElementById('modalSaveInvDetailsBtn');
      btn.disabled = true;
      btn.textContent = 'Saving...';

      try {
        const res = await fetch(`${API_BASE}/invoice-details`, {
          method: 'POST',
          headers: getAuthHeaders(),
          body: JSON.stringify(payload),
        });
        const data = await res.json();
        if (data.success) {
          alert('✅ Invoice details saved successfully!');
          closeInvoiceDetailsModal();
        } else {
          alert(data.message || 'Failed to save invoice details.');
        }
      } catch (err) {
        console.error(err);
        alert('Connection error. Please try again.');
      } finally {
        btn.disabled = false;
        btn.textContent = '💾 Save Details';
      }
    }

function openAndEditBankDetails() {
      const city = document.getElementById('invMainCity').value || 'Delhi';

      // Update modal header city title
      const cityTitleEl = document.getElementById('modalBankCityTitle');
      if (cityTitleEl) cityTitleEl.textContent = `City: ${city}`;

      handleCityChange(city);

      // Open modal
      document.getElementById('bankDetailsModal').style.display = 'flex';
    }

function closeBankDetailsModal() {
      document.getElementById('bankDetailsModal').style.display = 'none';
    }

async function saveBankDetailsFromModal() {
      const city = document.getElementById('invMainCity').value || 'Delhi';
      const bankAccountName = document.getElementById('invBankAccountName').value.trim();
      const bankAccountNo = document.getElementById('invBankAccountNo').value.trim();
      const bankIfsc = document.getElementById('invBankIfsc').value.trim().toUpperCase();
      const bankName = document.getElementById('invBankName').value.trim();
      const regCin = document.getElementById('invRegCin').value.trim().toUpperCase();
      const regPan = document.getElementById('invRegPan').value.trim().toUpperCase();
      const regGstn = document.getElementById('invRegGstn').value.trim().toUpperCase();
      const regStateCode = document.getElementById('invRegStateCode').value.trim();
      const regHsnSac = document.getElementById('invRegHsnSac').value.trim();

      if (!bankAccountName || !bankAccountNo || !bankIfsc || !bankName || !regCin || !regPan || !regGstn || !regStateCode || !regHsnSac) {
        alert('Please fill in all required bank and registration details before saving.');
        return;
      }

      const payload = {
        city,
        bankAccountName,
        bankAccountNo,
        bankIfsc,
        bankName,
        regCin,
        regPan,
        regGstn,
        regStateCode,
        regHsnSac
      };

      const saveBtn = document.getElementById('invSaveBtnBankModal');
      const originalText = saveBtn.textContent;
      saveBtn.disabled = true;
      saveBtn.textContent = 'Saving...';

      try {
        const res = await fetch(`${API_BASE}/bank-details`, {
          method: 'POST',
          headers: {
            ...getAuthHeaders(),
            'Content-Type': 'application/json'
          },
          body: JSON.stringify(payload)
        });

        const data = await res.json();
        if (data.success) {
          localStorage.setItem('nisg_selected_city', city);
          alert(`💾 Bank and Registration details for ${city} saved successfully in database!`);
          closeBankDetailsModal();
        } else {
          alert(data.message || 'Failed to save bank details.');
        }
      } catch (err) {
        console.error(err);
        alert('Connection error. Please try again.');
      } finally {
        saveBtn.disabled = false;
        saveBtn.textContent = originalText;
      }
    }

function fillBankFormFields(data) {
      if (!data) return;
      if (document.getElementById('invBankAccountName')) document.getElementById('invBankAccountName').value = data.bankAccountName || '';
      if (document.getElementById('invBankAccountNo')) document.getElementById('invBankAccountNo').value = data.bankAccountNo || '';
      if (document.getElementById('invBankIfsc')) document.getElementById('invBankIfsc').value = data.bankIfsc || '';
      if (document.getElementById('invBankName')) document.getElementById('invBankName').value = data.bankName || '';
      if (document.getElementById('invRegCin')) document.getElementById('invRegCin').value = data.regCin || '';
      if (document.getElementById('invRegPan')) document.getElementById('invRegPan').value = data.regPan || '';
      if (document.getElementById('invRegGstn')) document.getElementById('invRegGstn').value = data.regGstn || '';
      if (document.getElementById('invRegStateCode')) document.getElementById('invRegStateCode').value = data.regStateCode || '';
      if (document.getElementById('invRegHsnSac')) document.getElementById('invRegHsnSac').value = data.regHsnSac || '';
    }

function clearBankFormFields() {
      const fields = [
        'invBankAccountName', 'invBankAccountNo', 'invBankIfsc', 'invBankName',
        'invRegCin', 'invRegPan', 'invRegGstn', 'invRegStateCode', 'invRegHsnSac'
      ];
      fields.forEach(fid => {
        const el = document.getElementById(fid);
        if (el) el.value = '';
      });
    }

async function handleCityChange(city) {
      if (!city) {
        clearBankFormFields();
        return;
      }

      // Sync main city dropdown
      const mainCitySelect = document.getElementById('invMainCity');
      if (mainCitySelect && mainCitySelect.value !== city) mainCitySelect.value = city;

      try {
        const res = await fetch(`${API_BASE}/bank-details/${city}`, {
          method: 'GET',
          headers: getAuthHeaders()
        });

        if (res.ok) {
          const data = await res.json();
          if (data.success && data.bankDetail) {
            fillBankFormFields(data.bankDetail);
            return;
          }
        }
      } catch (e) {
        console.error("Error fetching bank details from backend for " + city, e);
      }

      // Fallback to presets
      if (CITY_DEFAULTS[city]) {
        fillBankFormFields(CITY_DEFAULTS[city]);
      }
    }

function handleMainCityChange(city) {
      handleCityChange(city);
    }


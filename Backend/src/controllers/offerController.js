const OfferLetter = require("../models/OfferLetter");

async function createOffer(req, res) {
  const doc = await OfferLetter.create(req.body || {});
  res.json({ success: true, id: doc._id, data: doc });
}

async function listOffers(req, res) {
  const { employeeEmail, employeeName, projectName } = req.query;
  const q = {};
  if (employeeEmail) q.employeeEmail = String(employeeEmail).toLowerCase();
  if (employeeName) q.employeeName = new RegExp(String(employeeName), "i");
  if (projectName) q.projectName = new RegExp(String(projectName), "i");

  const items = await OfferLetter.find(q).sort({ createdAt: -1 }).limit(200);
  res.json({ success: true, items });
}

async function getOfferById(req, res) {
  const item = await OfferLetter.findById(req.params.id);
  if (!item) return res.status(404).json({ success: false, message: "Not found" });
  res.json({ success: true, item });
}

async function deleteOffer(req, res) {
  try {
    const { id } = req.params;
    await OfferLetter.findByIdAndDelete(id);
    res.json({ success: true, message: "Offer letter deleted successfully" });
  } catch (err) {
    console.error(err);
    res.status(500).json({ success: false, message: "Error deleting offer letter", error: err.message });
  }
}

async function updateOfferStatus(req, res) {
  try {
    const { id } = req.params;
    const { status } = req.body;

    if (!["Accepted", "Declined"].includes(status)) {
      return res.status(400).json({ success: false, message: "Invalid status" });
    }

    const offer = await OfferLetter.findByIdAndUpdate(id, { status }, { new: true });
    if (!offer) {
      return res.status(404).json({ success: false, message: "Offer letter not found" });
    }

    res.json({ success: true, message: `Status updated to ${status}` });
  } catch (err) {
    console.error(err);
    res.status(500).json({ success: false, message: "Error updating status", error: err.message });
  }
}

async function getOfferActionPage(req, res) {
  try {
    const { id } = req.params;
    const offer = await OfferLetter.findById(id);
    if (!offer) return res.send("<h1>Offer letter not found</h1>");

    const html = `
    <!DOCTYPE html>
    <html lang="en">
    <head>
      <meta charset="UTF-8">
      <title>Offer Letter Action</title>
      <style>
        body { font-family: 'Segoe UI', Tahoma, Geneva, Verdana, sans-serif; background-color: #f0f2f5; display: flex; justify-content: center; align-items: center; height: 100vh; margin: 0; }
        .card { background: white; padding: 40px; border-radius: 12px; box-shadow: 0 10px 25px rgba(0,0,0,0.08); max-width: 550px; width: 100%; text-align: center; }
        h1 { color: #1a73e8; font-size: 28px; margin-bottom: 10px; }
        p { color: #5f6368; line-height: 1.5; }
        .details { text-align: left; margin: 25px 0; padding: 20px; border: 1px solid #dadce0; border-radius: 8px; background: #f8f9fa; }
        .details p { margin: 10px 0; font-size: 15px; color: #3c4043; }
        .details strong { color: #202124; width: 140px; display: inline-block; }
        .btn-group { display: flex; justify-content: center; gap: 20px; margin-top: 30px; }
        .btn { padding: 14px 28px; border: none; border-radius: 6px; font-size: 16px; font-weight: 600; cursor: pointer; transition: all 0.2s ease; }
        .btn-accept { background-color: #34a853; color: white; }
        .btn-accept:hover { background-color: #2d8e47; transform: translateY(-1px); }
        .btn-decline { background-color: #ea4335; color: white; }
        .btn-decline:hover { background-color: #d33828; transform: translateY(-1px); }
        .status-msg { margin-top: 25px; padding: 15px; border-radius: 6px; font-weight: bold; font-size: 18px; }
        .success { background-color: #e6f4ea; color: #1e8e3e; }
        .declined { background-color: #fce8e6; color: #d93025; }
      </style>
    </head>
    <body>
      <div class="card" id="cardContent">
        <h1>Offer Letter Confirmation</h1>
        <p>Dear <strong>${offer.employeeName}</strong>,</p>
        <p>We are pleased to offer you a position with NISG. Please review the details below and provide your response.</p>
        
        <div class="details">
          <p><strong>Project Name:</strong> ${offer.projectName}</p>
          <p><strong>Designation:</strong> ${offer.workType || "Consultant"}</p>
          <p><strong>Joining Date:</strong> ${offer.dateOfJoining || "TBD"}</p>
          <p><strong>Location:</strong> ${offer.workLocation || "As specified"}</p>
        </div>

        <div class="btn-group">
          <button class="btn btn-accept" onclick="updateStatus('Accepted')">Accept Offer</button>
          <button class="btn btn-decline" onclick="updateStatus('Declined')">Decline Offer</button>
        </div>
      </div>

      <script>
        async function updateStatus(status) {
          try {
            const res = await fetch('/api/offers/${id}/status', {
              method: 'PATCH',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ status })
            });
            const data = await res.json();
            if(data.success) {
              document.getElementById('cardContent').innerHTML = \`
                <h1>Thank You!</h1>
                <p>Your response has been recorded.</p>
                <div class="status-msg \${status === 'Accepted' ? 'success' : 'declined'}">
                  You have successfully \${status.toLowerCase()} the offer.
                </div>
                <p style="margin-top: 20px; font-size: 13px;">Our HR team will get in touch with you shortly.</p>
              \`;
            } else {
              alert('Error updating status: ' + data.message);
            }
          } catch(err) {
            alert('Failed to connect to server');
          }
        }
      </script>
    </body>
    </html>
    `;
    res.send(html);
  } catch (err) {
    console.error(err);
    res.status(500).send("Server Error");
  }
}

module.exports = { createOffer, listOffers, getOfferById, deleteOffer, updateOfferStatus, getOfferActionPage };


// Global UI Logic for Notifications, Notepad, Attachments & Thread View
(function () {
    // Improved API Detection
    let API = 'https://saral.nisg.org/api'; // Default production
    if (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1') {
        API = 'http://127.0.0.1:5000/api'; // Local backend
    } else if (typeof API_BASE !== 'undefined') {
        API = API_BASE;
    }

    console.log("Global UI API Base:", API);

    // Track selected attachments
    let selectedFiles = [];

    // ── Inject HTML into Body ──
    const modalsHTML = `
        <!-- Notepad Modal -->
        <div id="notepadModal" class="global-modal">
            <div class="modal-content">
                <div class="modal-header">
                    <h2>📝 Send Note</h2>
                    <span class="close-modal" onclick="closeGlobalModal('notepadModal')">&times;</span>
                </div>
                <div class="notepad-form">
                    <label>To:</label>
                    <div style="position:relative;">
                        <input type="text" id="noteRecipient" placeholder="Search user by name..." onkeyup="searchUsersForNote(this.value)">
                        <div id="userSuggestions" class="user-suggestions"></div>
                        <input type="hidden" id="noteRecipientId">
                    </div>
                    <label>Subject:</label>
                    <input type="text" id="noteSubject" placeholder="Subject (optional)">
                    <label>Message:</label>
                    <textarea id="noteContent" placeholder="Write your message here..."></textarea>

                    <!-- Attachment Upload -->
                    <label>Attachments:</label>
                    <div class="attachment-upload-area" onclick="document.getElementById('noteFileInput').click()">
                        <label class="upload-label">
                            <span>📎</span> Click to attach files (PDF, Word, PNG — max 5MB each)
                        </label>
                    </div>
                    <input type="file" id="noteFileInput" multiple accept=".pdf,.doc,.docx,.png" style="display:none" onchange="handleFileSelect(event)">
                    <div id="attachmentChips" class="attachment-chips"></div>

                    <button class="btn-send" onclick="sendGlobalNote()">Send Note</button>
                </div>
            </div>
        </div>

        <!-- Notification Modal -->
        <div id="notificationModal" class="global-modal">
            <div class="modal-content">
                <div class="modal-header">
                    <h2>🔔 Notifications</h2>
                    <span class="close-modal" onclick="closeGlobalModal('notificationModal')">&times;</span>
                </div>

                <!-- Notification List View -->
                <div id="notificationList" class="notif-list">
                    <!-- Loaded dynamically -->
                </div>

                <!-- Thread View (Gmail-style) -->
                <div id="threadView" class="thread-view">
                    <div id="threadSubject" class="thread-subject"></div>
                    <div class="thread-count-badge" id="threadCountBadge"></div>
                    <div id="threadMessages" class="thread-messages"></div>
                    <div class="thread-action-bar" id="threadActionBar">
                        <!-- Dynamic buttons -->
                    </div>
                </div>

                <!-- Legacy Action View (hidden, kept for compatibility) -->
                <div id="noteActionView" class="action-view" style="display:none !important;">
                </div>
            </div>
        </div>
    `;

    document.body.insertAdjacentHTML('beforeend', modalsHTML);

    // ── Sidebar/Content Tool Injection ──
    window.injectSidebarTools = function () {
        const roleSwitcher = document.getElementById('roleSwitcher') || document.getElementById('roleSwitcherSidebar');

        const toolsHTML = `
            <div class="sidebar-tools">
                <div class="tool-icon" onclick="openGlobalModal('notificationModal'); fetchNotifications();" title="Notifications">
                    🔔
                    <span id="globalNotifBadge" class="notification-badge">0</span>
                </div>
                <div class="tool-icon" onclick="openGlobalModal('notepadModal')" title="Notepad">
                    📝
                </div>
            </div>
        `;

        if (roleSwitcher) {
            if (roleSwitcher.querySelector('.sidebar-tools')) return;
            roleSwitcher.insertAdjacentHTML('afterbegin', toolsHTML);
        } else {
            const sidebar = document.querySelector('.sidebar');
            const logoutBtn = document.querySelector('.logout-btn');
            if (logoutBtn) {
                logoutBtn.insertAdjacentHTML('beforebegin', toolsHTML);
            } else if (sidebar) {
                sidebar.insertAdjacentHTML('beforeend', toolsHTML);
            }
        }
    };

    // ── File icon helper ──
    function getFileIcon(mimeType) {
        if (mimeType === 'application/pdf') return '📄';
        if (mimeType === 'image/png') return '🖼️';
        if (mimeType.includes('word') || mimeType.includes('msword')) return '📝';
        return '📎';
    }

    function formatFileSize(bytes) {
        if (bytes < 1024) return bytes + ' B';
        if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(1) + ' KB';
        return (bytes / (1024 * 1024)).toFixed(1) + ' MB';
    }

    // ── Attachment Handling ──
    window.handleFileSelect = function (event) {
        const files = Array.from(event.target.files);
        const allowedTypes = [
            'application/pdf',
            'application/msword',
            'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
            'image/png'
        ];

        files.forEach(f => {
            if (!allowedTypes.includes(f.type)) {
                alert(`"${f.name}" is not allowed. Only PDF, Word, and PNG files.`);
                return;
            }
            if (f.size > 5 * 1024 * 1024) {
                alert(`"${f.name}" exceeds 5MB limit.`);
                return;
            }
            if (selectedFiles.length >= 5) {
                alert('Maximum 5 attachments allowed.');
                return;
            }
            // Avoid duplicates
            if (!selectedFiles.find(sf => sf.name === f.name && sf.size === f.size)) {
                selectedFiles.push(f);
            }
        });

        renderAttachmentChips();
        event.target.value = ''; // Reset file input
    };

    function renderAttachmentChips() {
        const container = document.getElementById('attachmentChips');
        if (!container) return;

        if (selectedFiles.length === 0) {
            container.innerHTML = '';
            return;
        }

        container.innerHTML = selectedFiles.map((f, i) => `
            <div class="attachment-chip">
                <span class="chip-icon">${getFileIcon(f.type)}</span>
                <span class="chip-name" title="${f.name}">${f.name}</span>
                <span class="chip-size">(${formatFileSize(f.size)})</span>
                <span class="chip-remove" onclick="removeAttachment(${i})">&times;</span>
            </div>
        `).join('');
    }

    window.removeAttachment = function (index) {
        selectedFiles.splice(index, 1);
        renderAttachmentChips();
    };

    // ── Global Modal Helpers ──
    window.openGlobalModal = function (id) {
        document.getElementById(id).style.display = 'flex';
    };

    window.closeGlobalModal = function (id) {
        document.getElementById(id).style.display = 'none';
        if (id === 'notificationModal') backToNotif();
        if (id === 'notepadModal') {
            selectedFiles = [];
            renderAttachmentChips();
        }
    };

    // ── Note Logic ──
    let searchTimeout;
    window.searchUsersForNote = function (query, isForward = false) {
        clearTimeout(searchTimeout);
        const suggestionsDiv = document.getElementById(isForward ? 'threadForwardSuggestions' : 'userSuggestions');

        if (!isForward) document.getElementById('noteRecipientId').value = '';
        else {
            const fwdIdEl = document.getElementById('threadForwardRecipientId');
            if (fwdIdEl) fwdIdEl.value = '';
        }

        if (!suggestionsDiv) return;

        if (query.length < 2) {
            suggestionsDiv.style.display = 'none';
            return;
        }

        suggestionsDiv.innerHTML = '<div class="suggestion-item">Searching...</div>';
        suggestionsDiv.style.display = 'block';

        searchTimeout = setTimeout(async () => {
            try {
                const url = `${API}/notes/search-users?q=${query}`;
                const res = await fetch(url, {
                    headers: { 'Authorization': `Bearer ${localStorage.getItem('token')}` }
                });

                if (!res.ok) throw new Error(`Server returned ${res.status}`);

                const data = await res.json();
                if (data.success) {
                    if (data.data.length === 0) {
                        suggestionsDiv.innerHTML = '<div class="suggestion-item">No users found</div>';
                    } else {
                        suggestionsDiv.innerHTML = data.data.map(u => `
                            <div class="suggestion-item" onclick="selectUserForNote('${u._id}', '${u.employeeName}', ${isForward})">
                                <strong>${u.employeeName}</strong><br>
                                <small>${u.email}</small>
                            </div>
                        `).join('');
                    }
                } else {
                    suggestionsDiv.innerHTML = `<div class="suggestion-item">Error: ${data.message}</div>`;
                }
            } catch (err) {
                console.error("Search error:", err);
                suggestionsDiv.innerHTML = `<div class="suggestion-item" style="color:red;">Connection Error: ${err.message}</div>`;
            }
        }, 400);
    };

    window.selectUserForNote = function (id, name, isForward) {
        if (isForward) {
            const fwdIdEl = document.getElementById('threadForwardRecipientId');
            const fwdNameEl = document.getElementById('threadForwardRecipient');
            const fwdSugEl = document.getElementById('threadForwardSuggestions');
            const fwdBtn = document.getElementById('threadSubmitForwardBtn');
            if (fwdIdEl) fwdIdEl.value = id;
            if (fwdNameEl) fwdNameEl.value = name;
            if (fwdSugEl) fwdSugEl.style.display = 'none';
            if (fwdBtn) fwdBtn.style.display = 'block';
        } else {
            document.getElementById('noteRecipientId').value = id;
            document.getElementById('noteRecipient').value = name;
            document.getElementById('userSuggestions').style.display = 'none';
        }
    };

    // ── Send Note (with attachments via FormData) ──
    window.sendGlobalNote = async function () {
        const recipientId = document.getElementById('noteRecipientId').value;
        const recipientName = document.getElementById('noteRecipient').value;
        const content = document.getElementById('noteContent').value;
        const subject = document.getElementById('noteSubject').value;

        if (!recipientId && recipientName) {
            return alert("Please select a recipient from the dropdown list.");
        }
        if (!recipientId || !content) {
            return alert("Please select a recipient and write a message.");
        }

        try {
            const formData = new FormData();
            formData.append('recipientId', recipientId);
            formData.append('content', content);
            if (subject) formData.append('subject', subject);

            selectedFiles.forEach(f => {
                formData.append('attachments', f);
            });

            const res = await fetch(`${API}/notes/send`, {
                method: 'POST',
                headers: {
                    'Authorization': `Bearer ${localStorage.getItem('token')}`
                },
                body: formData
            });
            const data = await res.json();
            if (data.success) {
                alert("Note sent successfully!");
                closeGlobalModal('notepadModal');
                document.getElementById('noteContent').value = '';
                document.getElementById('noteRecipient').value = '';
                document.getElementById('noteRecipientId').value = '';
                document.getElementById('noteSubject').value = '';
                selectedFiles = [];
                renderAttachmentChips();
            } else {
                alert(data.message);
            }
        } catch (err) {
            alert("Error sending note: " + err.message);
        }
    };

    // ── Notification Logic ──
    window.fetchNotifications = async function () {
        const list = document.getElementById('notificationList');
        if (!list) return;
        list.innerHTML = '<p style="text-align:center;color:#999;padding:20px;">Loading...</p>';

        try {
            const res = await fetch(`${API}/notifications`, {
                headers: { 'Authorization': `Bearer ${localStorage.getItem('token')}` }
            });
            const data = await res.json();
            if (data.success) {
                const unreadCount = data.data.filter(n => !n.isRead).length;
                updateBadge(unreadCount);

                if (data.data.length === 0) {
                    list.innerHTML = '<p style="text-align:center;color:#999;">No notifications</p>';
                    return;
                }

                list.innerHTML = data.data.map(n => `
                    <div class="notif-item ${n.isRead ? '' : 'unread'}" onclick="handleNotifClick('${n._id}', '${n.relatedNote || ''}', '${n.type}')">
                        ${n.message}
                        <span class="time">${new Date(n.createdAt).toLocaleString()}</span>
                    </div>
                `).join('');
            }
        } catch (err) {
            list.innerHTML = '<p style="text-align:center;color:#c0392b;">Error loading notifications</p>';
        }
    };

    function updateBadge(count) {
        const badge = document.getElementById('globalNotifBadge');
        if (!badge) return;
        if (count > 0) {
            badge.innerText = count;
            badge.style.display = 'block';
        } else {
            badge.style.display = 'none';
        }
    }

    // ── Handle notification click → Open thread view ──
    let activeNoteId = null;

    window.handleNotifClick = async function (notifId, noteId, type) {
        // Mark as read
        await markNotifRead();

        if (type === 'NoteReceived' && noteId && noteId !== 'null' && noteId !== 'undefined') {
            activeNoteId = noteId;
            showThreadView(noteId);
        } else if (type === 'NoteStatusUpdate' && noteId && noteId !== 'null' && noteId !== 'undefined') {
            activeNoteId = noteId;
            showThreadView(noteId);
        } else {
            fetchNotifications();
        }
    };

    // ── Gmail-style Thread View ──
    async function showThreadView(noteId) {
        const listEl = document.getElementById('notificationList');
        const threadEl = document.getElementById('threadView');
        const messagesEl = document.getElementById('threadMessages');
        const subjectEl = document.getElementById('threadSubject');
        const countEl = document.getElementById('threadCountBadge');
        const actionBar = document.getElementById('threadActionBar');

        listEl.style.display = 'none';
        threadEl.style.display = 'block';
        messagesEl.innerHTML = '<p style="text-align:center;color:#999;padding:20px;">Loading conversation...</p>';
        actionBar.innerHTML = '';

        try {
            const res = await fetch(`${API}/notes/${noteId}/thread`, {
                headers: { 'Authorization': `Bearer ${localStorage.getItem('token')}` }
            });
            const data = await res.json();

            if (!data.success || !data.thread || data.thread.length === 0) {
                messagesEl.innerHTML = '<p style="text-align:center;color:#999;">No messages found</p>';
                actionBar.innerHTML = buildBackButton();
                return;
            }

            const thread = data.thread;
            const subject = thread[0].subject || 'No Subject';
            subjectEl.textContent = subject;
            countEl.textContent = `${thread.length} message${thread.length > 1 ? 's' : ''} in this conversation`;

            // Render messages
            messagesEl.innerHTML = thread.map((msg, idx) => {
                const isLast = idx === thread.length - 1;
                const senderName = msg.sender?.employeeName || 'Unknown';
                const recipientName = msg.recipient?.employeeName || 'Unknown';
                const senderEmail = msg.sender?.email || '';
                const initials = senderName.split(' ').map(w => w[0]).join('').substring(0, 2).toUpperCase();
                const time = new Date(msg.createdAt).toLocaleString('en-IN', {
                    day: '2-digit', month: 'short', year: 'numeric',
                    hour: '2-digit', minute: '2-digit'
                });
                const collapsed = !isLast && thread.length > 2;

                // Status badge
                let statusHTML = '';
                if (msg.status && msg.status !== 'Pending') {
                    statusHTML = `<span class="thread-msg-status status-${msg.status.toLowerCase()}">${msg.status}</span>`;
                }

                // Attachments
                let attachHTML = '';
                if (msg.attachments && msg.attachments.length > 0) {
                    attachHTML = `<div class="thread-attachments">
                        ${msg.attachments.map(att => `
                            <a class="thread-attachment-link" href="${API}/notes/${msg._id}/attachment/${att._id}" target="_blank" title="Download ${att.originalName}">
                                <span class="att-icon">${getFileIcon(att.mimeType)}</span>
                                <span>${att.originalName}</span>
                                <span class="att-size">(${formatFileSize(att.size)})</span>
                            </a>
                        `).join('')}
                    </div>`;
                }

                // Clean content (remove [Forwarded] prefix for display)
                const displayContent = msg.content.replace(/^\[Forwarded\]\s*/i, '');

                return `
                    <div class="thread-msg" data-msg-id="${msg._id}">
                        <div class="thread-msg-header" onclick="toggleThreadMsg(this)">
                            <div class="thread-msg-sender">
                                <div class="thread-msg-avatar">${initials}</div>
                                <div class="thread-msg-info">
                                    <span class="thread-msg-name">${senderName}</span>
                                    <span class="thread-msg-meta">to ${recipientName}${senderEmail ? ' <' + senderEmail + '>' : ''}</span>
                                </div>
                            </div>
                            <div style="text-align:right;">
                                <span class="thread-msg-time">${time}</span>
                                ${statusHTML}
                                ${collapsed ? '<div class="thread-expand-toggle">▼ Show</div>' : ''}
                            </div>
                        </div>
                        <div class="thread-msg-body ${collapsed ? 'collapsed' : ''}">
                            ${displayContent}
                        </div>
                        ${attachHTML}
                    </div>
                `;
            }).join('');

            // Action bar — for the last message in thread addressed to current user
            const currentUserId = getCurrentUserId();
            const lastMsg = thread[thread.length - 1];
            const isRecipient = lastMsg.recipient?._id === currentUserId;

            let actionHTML = '';
            if (isRecipient && lastMsg.status === 'Pending') {
                actionHTML = `
                    <button class="btn-thread-approve" onclick="threadAction('${lastMsg._id}', 'Approved')">✅ Approve</button>
                    <button class="btn-thread-decline" onclick="threadAction('${lastMsg._id}', 'Declined')">❌ Decline</button>
                    <button class="btn-thread-forward" onclick="showThreadForward('${lastMsg._id}')">↗️ Forward</button>
                `;
            }

            actionHTML += `<button class="btn-thread-back" onclick="backToNotif()">← Back</button>`;

            // Forward field (hidden initially)
            actionHTML += `
                <div id="threadForwardField" style="display:none; width:100%; margin-top:10px;">
                    <div style="position:relative;">
                        <input type="text" id="threadForwardRecipient" placeholder="Search user to forward..." onkeyup="searchUsersForNote(this.value, true)" style="width:100%; padding:10px; border:1px solid #ddd; border-radius:8px; font-size:13px; box-sizing:border-box;">
                        <div id="threadForwardSuggestions" class="user-suggestions"></div>
                        <input type="hidden" id="threadForwardRecipientId">
                    </div>
                    <textarea id="threadForwardReason" placeholder="Add a note (optional)..." style="width:100%; height:60px; margin-top:8px; border-radius:8px; padding:10px; border:1px solid #ddd; font-size:13px; box-sizing:border-box;"></textarea>
                    <button id="threadSubmitForwardBtn" class="btn-send" style="display:none; margin-top:8px;" onclick="threadAction(window._forwardNoteId, 'Forward')">Submit Forward</button>
                </div>
            `;

            actionBar.innerHTML = actionHTML;
        } catch (err) {
            console.error("Thread load error:", err);
            messagesEl.innerHTML = '<p style="text-align:center;color:#c0392b;">Error loading conversation</p>';
            actionBar.innerHTML = buildBackButton();
        }
    }

    function buildBackButton() {
        return `<button class="btn-thread-back" onclick="backToNotif()">← Back</button>`;
    }

    function getCurrentUserId() {
        try {
            const token = localStorage.getItem('token');
            if (!token) return null;
            const payload = JSON.parse(atob(token.split('.')[1]));
            return payload.id || payload._id || payload.userId || null;
        } catch (e) {
            return null;
        }
    }

    // Toggle message collapse in thread
    window.toggleThreadMsg = function (headerEl) {
        const msgBody = headerEl.parentElement.querySelector('.thread-msg-body');
        const toggle = headerEl.querySelector('.thread-expand-toggle');
        if (msgBody) {
            msgBody.classList.toggle('collapsed');
            if (toggle) {
                toggle.textContent = msgBody.classList.contains('collapsed') ? '▼ Show' : '▲ Hide';
            }
        }
    };

    // Show forward field in thread
    window.showThreadForward = function (noteId) {
        window._forwardNoteId = noteId;
        const field = document.getElementById('threadForwardField');
        if (field) field.style.display = 'block';
    };

    // Thread action (approve/decline/forward)
    window.threadAction = async function (noteId, action) {
        if (!noteId) { alert('Error: Note ID missing'); return; }

        const reason = document.getElementById('threadForwardReason')?.value || '';
        const forwardToId = document.getElementById('threadForwardRecipientId')?.value || '';

        if (action === 'Forward' && !forwardToId) {
            return alert('Please select a user to forward to.');
        }

        try {
            const res = await fetch(`${API}/notes/${noteId}/action`, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    'Authorization': `Bearer ${localStorage.getItem('token')}`
                },
                body: JSON.stringify({ action, reason, forwardToId })
            });
            const data = await res.json();
            if (data.success) {
                alert(`Note ${action.toLowerCase()} successfully!`);
                backToNotif();
                fetchNotifications();
            } else {
                alert(data.message || 'Action failed');
            }
        } catch (err) {
            alert("Error: " + err.message);
        }
    };

    // Back to notification list
    window.backToNotif = function () {
        const listEl = document.getElementById('notificationList');
        const threadEl = document.getElementById('threadView');
        const noteActionEl = document.getElementById('noteActionView');
        if (listEl) listEl.style.display = 'block';
        if (threadEl) threadEl.style.display = 'none';
        if (noteActionEl) noteActionEl.style.display = 'none';
        activeNoteId = null;
        window._forwardNoteId = null;
    };

    async function markNotifRead() {
        try {
            await fetch(`${API}/notifications/mark-as-read`, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    'Authorization': `Bearer ${localStorage.getItem('token')}`
                }
            });
        } catch (e) { /* silent */ }
    }

    // ── Auto-init ──
    setTimeout(() => {
        const path = window.location.pathname;
        const role = localStorage.getItem('employeeType') || '';

        const isExcludedPage = path.includes('vertical-admin.html') ||
            path.includes('project-admin.html') ||
            path.includes('employeeProfile.html');

        const isExcludedRole = (role === 'Project Admin' || role === 'Vertical Admin' || role === 'Employee');

        if (!isExcludedPage && !isExcludedRole) {
            injectSidebarTools();
            fetchNotifications();
        }
    }, 1000);

    // Poll for notifications every 30 seconds
    setInterval(fetchNotifications, 30000);

})();

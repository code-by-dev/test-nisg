// Global UI Logic for Notifications and Notepad
(function() {
    // Improved API Detection
    let API = 'https://saral.nisg.org/api'; // Default production
    if (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1') {
        API = 'http://127.0.0.1:5000/api'; // Local backend
    } else if (typeof API_BASE !== 'undefined') {
        API = API_BASE;
    }
    
    console.log("Global UI API Base:", API);


    // Inject HTML into Body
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
                    <label>Message:</label>
                    <textarea id="noteContent" placeholder="Write your message here..."></textarea>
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
                <div id="notificationList" class="notif-list">
                    <!-- Loaded dynamically -->
                </div>
                <div id="noteActionView" class="action-view">
                    <hr>
                    <h3>Action Required</h3>
                    <div id="noteActionContent" class="note-content-box"></div>
                    <div class="action-buttons">
                        <button class="btn-action btn-approve" onclick="handleNoteAction('Approved')">Approve</button>
                        <button class="btn-action btn-decline" onclick="handleNoteAction('Declined')">Decline</button>
                        <button class="btn-action btn-forward" onclick="showForwardField()">Forward</button>
                    </div>
                    <div id="forwardField" style="display:none;">
                         <label>Forward To:</label>
                         <div style="position:relative;">
                            <input type="text" id="forwardRecipient" placeholder="Search user..." onkeyup="searchUsersForNote(this.value, true)">
                            <div id="forwardUserSuggestions" class="user-suggestions"></div>
                            <input type="hidden" id="forwardRecipientId">
                        </div>
                    </div>
                    <textarea id="actionReason" placeholder="Add a reason (optional)..." style="width:100%; height:60px; margin-top:10px; border-radius:10px; padding:10px;"></textarea>
                    <button id="submitActionBtn" class="btn-send" style="display:none; margin-top:10px;" onclick="handleNoteAction('Forward')">Submit Forward</button>
                    <button class="btn-send" style="margin-top:10px; background:#95a5a6;" onclick="backToNotif()">Back</button>
                </div>
            </div>
        </div>
    `;

    document.body.insertAdjacentHTML('beforeend', modalsHTML);

    // Sidebar/Content Tool Injection
    window.injectSidebarTools = function() {
        // Find the role switcher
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
            // Check if it's already there
            if (roleSwitcher.querySelector('.sidebar-tools')) return;
            
            roleSwitcher.insertAdjacentHTML('afterbegin', toolsHTML);
        } else {

            // Fallback to sidebar or logout
            const sidebar = document.querySelector('.sidebar');
            const logoutBtn = document.querySelector('.logout-btn');
            if (logoutBtn) {
                logoutBtn.insertAdjacentHTML('beforebegin', toolsHTML);
            } else if (sidebar) {
                sidebar.insertAdjacentHTML('beforeend', toolsHTML);
            }
        }
    };


    // Global Modal Helpers
    window.openGlobalModal = function(id) {
        document.getElementById(id).style.display = 'flex';
    };

    window.closeGlobalModal = function(id) {
        document.getElementById(id).style.display = 'none';
        if (id === 'notificationModal') backToNotif();
    };

    // Note Logic
    let searchTimeout;
    window.searchUsersForNote = function(query, isForward = false) {
        clearTimeout(searchTimeout);
        const suggestionsDiv = document.getElementById(isForward ? 'forwardUserSuggestions' : 'userSuggestions');
        
        // Clear ID if user starts typing again
        if (!isForward) document.getElementById('noteRecipientId').value = '';
        else document.getElementById('forwardRecipientId').value = '';

        if (query.length < 2) {
            suggestionsDiv.style.display = 'none';
            return;
        }

        suggestionsDiv.innerHTML = '<div class="suggestion-item">Searching...</div>';
        suggestionsDiv.style.display = 'block';

        searchTimeout = setTimeout(async () => {
            try {
                const url = `${API}/notes/search-users?q=${query}`;
                console.log("Searching users at:", url);
                
                const res = await fetch(url, {
                    headers: { 'Authorization': `Bearer ${localStorage.getItem('token')}` }
                });
                
                if (!res.ok) {
                    throw new Error(`Server returned ${res.status}`);
                }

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


    window.selectUserForNote = function(id, name, isForward) {
        if (isForward) {
            document.getElementById('forwardRecipientId').value = id;
            document.getElementById('forwardRecipient').value = name;
            document.getElementById('forwardUserSuggestions').style.display = 'none';
            document.getElementById('submitActionBtn').style.display = 'block';
        } else {
            document.getElementById('noteRecipientId').value = id;
            document.getElementById('noteRecipient').value = name;
            document.getElementById('userSuggestions').style.display = 'none';
        }
    };

    window.sendGlobalNote = async function() {
        const recipientId = document.getElementById('noteRecipientId').value;
        const recipientName = document.getElementById('noteRecipient').value;
        const content = document.getElementById('noteContent').value;

        if (!recipientId && recipientName) {
            return alert("Please select a recipient from the dropdown list.");
        }

        if (!recipientId || !content) {
            return alert("Please select a recipient and write a message.");
        }


        try {
            const res = await fetch(`${API}/notes/send`, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    'Authorization': `Bearer ${localStorage.getItem('token')}`
                },
                body: JSON.stringify({ recipientId, content })
            });
            const data = await res.json();
            if (data.success) {
                alert("Note sent successfully!");
                closeGlobalModal('notepadModal');
                document.getElementById('noteContent').value = '';
                document.getElementById('noteRecipient').value = '';
                document.getElementById('noteRecipientId').value = '';
            } else {
                alert(data.message);
            }
        } catch (err) { alert("Error sending note"); }
    };

    // Notification Logic
    window.fetchNotifications = async function() {
        const list = document.getElementById('notificationList');
        list.innerHTML = 'Loading...';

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
        } catch (err) { list.innerHTML = 'Error loading notifications'; }
    };

    function updateBadge(count) {
        const badge = document.getElementById('globalNotifBadge');
        if (count > 0) {
            badge.innerText = count;
            badge.style.display = 'block';
        } else {
            badge.style.display = 'none';
        }
    }

    let activeNoteId = null;
    window.handleNotifClick = async function(notifId, noteId, type) {
        if (type === 'NoteReceived' && noteId && noteId !== 'null' && noteId !== 'undefined') {
            activeNoteId = noteId;
            showNoteAction(noteId);
        } else {
            // Just mark as read if it's a status update or missing noteId
            await markNotifRead();
            fetchNotifications();
        }
    };

    async function showNoteAction(noteId) {
        try {
            const res = await fetch(`${API}/notes/${noteId}`, {
                headers: { 'Authorization': `Bearer ${localStorage.getItem('token')}` }
            });
            const data = await res.json();
            if (data.success) {
                document.getElementById('notificationList').style.display = 'none';
                document.getElementById('noteActionView').style.display = 'block';
                document.getElementById('noteActionContent').innerText = `From ${data.data.sender.employeeName}: ${data.data.content}`;
            }
        } catch (err) { alert("Error loading note details"); }
    }

    window.backToNotif = function() {
        document.getElementById('notificationList').style.display = 'block';
        document.getElementById('noteActionView').style.display = 'none';
        document.getElementById('forwardField').style.display = 'none';
        document.getElementById('submitActionBtn').style.display = 'none';
        activeNoteId = null;
    };

    window.showForwardField = function() {
        document.getElementById('forwardField').style.display = 'block';
    };

    window.handleNoteAction = async function(action) {
        if (!activeNoteId || activeNoteId === 'null' || activeNoteId === 'undefined') {
            alert("Error: Note ID is missing. Please refresh and try again.");
            return;
        }

        const reason = document.getElementById('actionReason').value;
        const forwardToId = document.getElementById('forwardRecipientId').value;

        if (action === 'Forward' && !forwardToId) return alert("Please select a user to forward to.");

        try {
            const res = await fetch(`${API}/notes/${activeNoteId}/action`, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    'Authorization': `Bearer ${localStorage.getItem('token')}`
                },
                body: JSON.stringify({ action, reason, forwardToId })
            });
            const data = await res.json();
            if (data.success) {
                alert(`Note ${action.toLowerCase()}ed successfully!`);
                backToNotif();
                fetchNotifications();
            } else {
                alert(data.message);
            }
        } catch (err) { alert("Error taking action"); }
    };

    async function markNotifRead() {
        await fetch(`${API}/notifications/mark-as-read`, {
            method: 'POST',
            headers: { 'Authorization': `Bearer ${localStorage.getItem('token')}` }
        });
    }

    // Auto-init
    setTimeout(() => {
        const path = window.location.pathname;
        const role = localStorage.getItem('employeeType') || '';
        
        const isExcludedPage = path.includes('vertical-admin.html') || 
                              path.includes('project-admin.html') ||
                              path.includes('employeeProfile.html');
                              
        const isExcludedRole = (role === 'Project Admin' || role === 'Vertical Admin' || role === 'Employee');
        
        if (!isExcludedPage && !isExcludedRole) {
            injectSidebarTools();
            fetchNotifications(); // Initial badge update
        }
    }, 1000);

    // Poll for notifications every 30 seconds
    setInterval(fetchNotifications, 30000);

})();

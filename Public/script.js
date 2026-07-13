let START_DATE = new Date();
let currentUser = '';
const socket = io();

// Tính cung hoàng đạo
function getZodiac(dateStr) {
    if (!dateStr) return "Chưa có TT";
    const d = new Date(dateStr), day = d.getDate(), month = d.getMonth() + 1;
    if ((month == 3 && day >= 21) || (month == 4 && day <= 19)) return "Bạch Dương ♈";
    if ((month == 4 && day >= 20) || (month == 5 && day <= 20)) return "Kim Ngưu ♉";
    if ((month == 5 && day >= 21) || (month == 6 && day <= 21)) return "Song Tử ♊";
    if ((month == 6 && day >= 22) || (month == 7 && day <= 22)) return "Cự Giải ♋";
    if ((month == 7 && day >= 23) || (month == 8 && day <= 22)) return "Sư Tử ♌";
    if ((month == 8 && day >= 23) || (month == 9 && day <= 22)) return "Xử Nữ ♍";
    if ((month == 9 && day >= 23) || (month == 10 && day <= 23)) return "Thiên Bình ♎";
    if ((month == 10 && day >= 24) || (month == 11 && day <= 22)) return "Bọ Cạp ♏";
    if ((month == 11 && day >= 23) || (month == 12 && day <= 21)) return "Nhân Mã ♐";
    if ((month == 12 && day >= 22) || (month == 1 && day <= 19)) return "Ma Kết ♑";
    if ((month == 1 && day >= 20) || (month == 2 && day <= 18)) return "Bảo Bình ♒";
    return "Song Ngư ♓";
}

// Tính tuổi chuẩn xác theo Năm
function getAgeString(dateStr) {
    if (!dateStr) return "Chưa có TT";
    const birthDate = new Date(dateStr);
    const today = new Date();
    let age = today.getFullYear() - birthDate.getFullYear();
    const monthDiff = today.getMonth() - birthDate.getMonth();
    if (monthDiff < 0 || (monthDiff === 0 && today.getDate() < birthDate.getDate())) age--;
    return `${age} tuổi`;
}

// Đăng nhập & Tự động đăng nhập
async function fetchStartDate() {
    const res = await fetch('/api/settings/start-date');
    const data = await res.json();
    START_DATE = new Date(data.startDate);
    if(document.getElementById('set-start-date')) document.getElementById('set-start-date').value = data.startDate;
    if(document.getElementById('direct-date-input')) document.getElementById('direct-date-input').value = data.startDate;
    updateCounter(); 
}

async function login() {
    const u = document.getElementById('username').value.trim();
    const p = document.getElementById('password').value.trim();
    const msg = document.getElementById('login-msg');

    if(!u || !p) { msg.innerText = "Nhập đủ thông tin nha!"; return; }

    const res = await fetch('/api/login', {
        method: 'POST',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify({username: u, password: p})
    });
    const data = await res.json();
    
    if(data.success) {
        localStorage.setItem('love_user', u);
        localStorage.setItem('love_pass', p);

        currentUser = u;
        document.getElementById('login-container').style.display = 'none';
        document.getElementById('app-container').style.display = 'block';
        
        await fetchStartDate(); 
        loadCouple();
        loadEvents();
    } else {
        msg.innerText = data.message;
    }
}

// Kiểm tra khi mở web xem đã từng lưu chưa
window.onload = () => {
    const savedUser = localStorage.getItem('love_user');
    const savedPass = localStorage.getItem('love_pass');
    if (savedUser && savedPass) {
        document.getElementById('username').value = savedUser;
        document.getElementById('password').value = savedPass;
        login();
    }
};

// Đếm ngày & Tải dữ liệu cặp đôi
function updateCounter() {
    const diff = Math.floor(Math.abs(new Date() - START_DATE) / (1000 * 60 * 60 * 24));
    document.getElementById('days-count').innerText = diff;
}
setInterval(updateCounter, 1000 * 60 * 60);

async function loadCouple() {
    const res = await fetch('/api/couple');
    const couple = await res.json();
    document.getElementById('couple-info').innerHTML = couple.map(u => `
        <div class="person">
            <img src="${u.avatar}" class="avatar">
            <h4>${u.username}</h4>
            <p>${getZodiac(u.birthday)}</p>
            <small>${getAgeString(u.birthday)}</small>
        </div>
    `).join('<div class="heart-icon">❤️</div>');
}

// Lịch kỷ niệm
async function loadEvents() {
    const res = await fetch('/api/events');
    const events = await res.json();
    document.getElementById('event-list').innerHTML = events.map(e => `
        <li><b>${e.date}:</b> ${e.title}</li>
    `).join('');
}

async function addEvent() {
    const title = document.getElementById('ev-title').value;
    const date = document.getElementById('ev-date').value;
    if(!title || !date) return;
    await fetch('/api/events', { method: 'POST', headers: {'Content-Type': 'application/json'}, body: JSON.stringify({ title, date }) });
    document.getElementById('ev-title').value = '';
    document.getElementById('ev-date').value = '';
    loadEvents();
}

// Modal Cài đặt
function showSettings() { document.getElementById('settings-modal').style.display = 'flex'; }
function closeSettings() { document.getElementById('settings-modal').style.display = 'none'; }

async function saveProfile() {
    const fileInput = document.getElementById('set-avatar');
    const birthday = document.getElementById('set-birthday').value;
    const startDate = document.getElementById('set-start-date').value;
    let avatarUrl = '';

    if (startDate) await fetch('/api/settings/start-date', { method: 'POST', headers: {'Content-Type': 'application/json'}, body: JSON.stringify({ startDate }) });
    if (fileInput.files.length > 0) {
        const formData = new FormData();
        formData.append('avatarFile', fileInput.files[0]);
        const uploadRes = await fetch('/api/upload-avatar', { method: 'POST', body: formData });
        const uploadData = await uploadRes.json();
        if (uploadData.success) avatarUrl = uploadData.url;
    }
    await fetch('/api/update-profile', { method: 'POST', headers: {'Content-Type': 'application/json'}, body: JSON.stringify({ username: currentUser, avatar: avatarUrl, birthday: birthday }) });

    loadCouple();
    closeSettings();
    fileInput.value = '';
}

// Nút sửa ngày yêu bằng icon ✏️
function toggleDatePicker() {
    const container = document.getElementById('date-picker-container');
    container.style.display = container.style.display === 'none' ? 'flex' : 'none';
}

async function saveDirectDate() {
    const newDate = document.getElementById('direct-date-input').value;
    if (!newDate) return;
    await fetch('/api/settings/start-date', { method: 'POST', headers: {'Content-Type': 'application/json'}, body: JSON.stringify({ startDate: newDate }) });
    START_DATE = new Date(newDate);
    updateCounter();
    toggleDatePicker(); 
}

// Đồng bộ socket khi người kia sửa ngày
socket.on('update start date', (newDate) => {
    START_DATE = new Date(newDate);
    if(document.getElementById('set-start-date')) document.getElementById('set-start-date').value = newDate;
    if(document.getElementById('direct-date-input')) document.getElementById('direct-date-input').value = newDate;
    updateCounter(); 
});

// Nhắn tin & Giờ giấc
function appendMessage(msg) {
    const li = document.createElement('li');
    let timeStr = "";
    if (msg.timestamp) {
        const d = new Date(msg.timestamp);
        timeStr = d.toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' });
    } else {
        timeStr = new Date().toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' });
    }

    li.innerHTML = `<b>${msg.user}</b> <br> ${msg.text} <div class="msg-time">${timeStr}</div>`;
    li.className = msg.user === currentUser ? 'me' : 'other';
    document.getElementById('messages').appendChild(li);
    const box = document.getElementById('messages');
    box.scrollTop = box.scrollHeight;
}

document.getElementById('chat-form').onsubmit = (e) => {
    e.preventDefault();
    const input = document.getElementById('m');
    if(input.value.trim()) {
        socket.emit('chat message', {user: currentUser, text: input.value.trim()});
        input.value = '';
    }
};

socket.on('chat history', (history) => {
    document.getElementById('messages').innerHTML = '';
    history.forEach(appendMessage);
});
socket.on('chat message', appendMessage);
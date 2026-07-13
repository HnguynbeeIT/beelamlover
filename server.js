const express = require('express');
const app = express();
const http = require('http').createServer(app);
const io = require('socket.io')(http);
const sqlite3 = require('sqlite3').verbose();
const multer = require('multer');
const fs = require('fs');

app.use(express.static('public'));
app.use(express.json());

// Tự động tạo thư mục lưu ảnh
if (!fs.existsSync('./public/uploads')) {
    fs.mkdirSync('./public/uploads', { recursive: true });
}

const storage = multer.diskStorage({
    destination: function (req, file, cb) { cb(null, './public/uploads') },
    filename: function (req, file, cb) { cb(null, Date.now() + '-' + file.originalname) }
});
const upload = multer({ storage: storage });

const db = new sqlite3.Database('./data.db');

db.serialize(() => {
    db.run(`CREATE TABLE IF NOT EXISTS users (id INTEGER PRIMARY KEY AUTOINCREMENT, username TEXT UNIQUE, password TEXT, avatar TEXT DEFAULT 'https://i.imgur.com/6VBx3io.png', birthday TEXT)`);
    db.run(`CREATE TABLE IF NOT EXISTS messages (id INTEGER PRIMARY KEY AUTOINCREMENT, username TEXT, text TEXT, timestamp TEXT)`);
    db.run(`CREATE TABLE IF NOT EXISTS events (id INTEGER PRIMARY KEY AUTOINCREMENT, title TEXT, date TEXT)`);
    db.run(`CREATE TABLE IF NOT EXISTS settings (key TEXT UNIQUE, value TEXT)`);
    db.run(`INSERT OR IGNORE INTO settings (key, value) VALUES ('start_date', '2023-02-14')`);
});

// API Đăng nhập
app.post('/api/login', (req, res) => {
    const { username, password } = req.body;
    db.get(`SELECT * FROM users WHERE username = ?`, [username], (err, user) => {
        if (user) {
            if (user.password === password) res.json({ success: true, user });
            else res.json({ success: false, message: 'Sai mật khẩu!' });
        } else {
            db.get(`SELECT COUNT(*) as count FROM users`, (err, row) => {
                if (row.count >= 2) return res.json({ success: false, message: 'Đã đủ 2 người, không phận sự miễn vào!' });
                db.run(`INSERT INTO users (username, password) VALUES (?, ?)`, [username, password], function() {
                    res.json({ success: true, message: 'Tạo tài khoản mới thành công!' });
                });
            });
        }
    });
});

// API Cập nhật Profile
app.post('/api/upload-avatar', upload.single('avatarFile'), (req, res) => {
    if (!req.file) return res.json({ success: false });
    res.json({ success: true, url: '/uploads/' + req.file.filename });
});

app.post('/api/update-profile', (req, res) => {
    const { username, avatar, birthday } = req.body;
    if (avatar) db.run(`UPDATE users SET avatar = ?, birthday = ? WHERE username = ?`, [avatar, birthday, username], () => res.json({ success: true }));
    else db.run(`UPDATE users SET birthday = ? WHERE username = ?`, [birthday, username], () => res.json({ success: true }));
});

// Các API lấy dữ liệu
app.get('/api/couple', (req, res) => db.all(`SELECT username, avatar, birthday FROM users`, (err, rows) => res.json(rows)));
app.get('/api/events', (req, res) => db.all(`SELECT * FROM events ORDER BY date ASC`, (err, rows) => res.json(rows)));
app.post('/api/events', (req, res) => {
    const { title, date } = req.body;
    db.run(`INSERT INTO events (title, date) VALUES (?, ?)`, [title, date], () => res.json({ success: true }));
});

// Cập nhật Ngày Yêu
app.get('/api/settings/start-date', (req, res) => {
    db.get(`SELECT value FROM settings WHERE key = 'start_date'`, (err, row) => {
        res.json({ startDate: row ? row.value : '2023-02-14' });
    });
});

app.post('/api/settings/start-date', (req, res) => {
    const { startDate } = req.body;
    db.run(`UPDATE settings SET value = ? WHERE key = 'start_date'`, [startDate], () => {
        res.json({ success: true });
        io.emit('update start date', startDate); 
    });
});

// Xử lý Chat
io.on('connection', (socket) => {
    db.all(`SELECT username as user, text, timestamp FROM messages ORDER BY id ASC`, (err, rows) => {
        if (!err) socket.emit('chat history', rows);
    });

    socket.on('chat message', (msg) => {
        const time = new Date().toISOString();
        db.run(`INSERT INTO messages (username, text, timestamp) VALUES (?, ?, ?)`, [msg.user, msg.text, time], () => {
            msg.timestamp = time;
            io.emit('chat message', msg);
        });
    });
});

const PORT = 3000;
http.listen(PORT, () => console.log(`Server chạy tại http://localhost:${PORT}`));
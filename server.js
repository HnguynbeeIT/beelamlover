const express = require('express');
const app = express();
const http = require('http').createServer(app);
const io = require('socket.io')(http);
const { Pool } = require('pg'); 
const multer = require('multer');

app.use(express.static('public'));
app.use(express.json());

const pool = new Pool({
    connectionString: 'postgresql://neondb_owner:npg_iwKQJ4LXufp2@ep-winter-mountain-ait89gth.c-4.us-east-1.aws.neon.tech/neondb?sslmode=require',
    ssl: { rejectUnauthorized: false }
});

const IMGBB_API_KEY = 'c849f953590b2eae7aba0f8fb0eeaaa6';

pool.query(`
    CREATE TABLE IF NOT EXISTS users (id SERIAL PRIMARY KEY, username VARCHAR UNIQUE, password VARCHAR, avatar VARCHAR DEFAULT 'https://i.imgur.com/6VBx3io.png', birthday VARCHAR);
    CREATE TABLE IF NOT EXISTS messages (id SERIAL PRIMARY KEY, username VARCHAR, text TEXT, timestamp VARCHAR);
    CREATE TABLE IF NOT EXISTS events (id SERIAL PRIMARY KEY, title VARCHAR, date VARCHAR);
    CREATE TABLE IF NOT EXISTS settings (key VARCHAR UNIQUE, value VARCHAR);
    
    INSERT INTO settings (key, value) VALUES ('start_date', '2024-03-10') ON CONFLICT (key) DO NOTHING;
`).catch(err => console.error("Lỗi tạo bảng:", err));

const storage = multer.memoryStorage();
const upload = multer({ storage: storage });

app.post('/api/login', async (req, res) => {
    const { username, password } = req.body;
    try {
        const userRes = await pool.query(`SELECT * FROM users WHERE username = $1`, [username]);
        const user = userRes.rows[0];

        if (user) {
            if (user.password === password) res.json({ success: true, user });
            else res.json({ success: false, message: 'Sai mật khẩu!' });
        } else {
            const countRes = await pool.query(`SELECT COUNT(*) as count FROM users`);
            if (parseInt(countRes.rows[0].count) >= 2) return res.json({ success: false, message: 'Đã đủ 2 người, không phận sự miễn vào!' });
            
            await pool.query(`INSERT INTO users (username, password) VALUES ($1, $2)`, [username, password]);
            res.json({ success: true, message: 'Tạo tài khoản mới thành công!' });
        }
    } catch (err) {
        console.error("Lỗi đăng nhập:", err);
        res.json({ success: false, message: 'Lỗi máy chủ!' });
    }
});

app.post('/api/upload-avatar', upload.single('avatarFile'), async (req, res) => {
    if (!req.file) return res.json({ success: false });

    try {
        const base64Image = req.file.buffer.toString('base64');
        const formData = new URLSearchParams();
        formData.append('image', base64Image);

        const imgbbRes = await fetch(`https://api.imgbb.com/1/upload?key=${IMGBB_API_KEY}`, {
            method: 'POST',
            body: formData
        });
        const data = await imgbbRes.json();
        
        if (data.success) res.json({ success: true, url: data.data.url });
        else res.json({ success: false });
    } catch (err) {
        console.error("Lỗi upload ảnh:", err);
        res.json({ success: false });
    }
});

app.post('/api/update-profile', async (req, res) => {
    const { username, avatar, birthday } = req.body;
    try {
        if (avatar) await pool.query(`UPDATE users SET avatar = $1, birthday = $2 WHERE username = $3`, [avatar, birthday, username]);
        else await pool.query(`UPDATE users SET birthday = $1 WHERE username = $2`, [birthday, username]);
        res.json({ success: true });
    } catch (err) { res.json({ success: false }); }
});
app.get('/api/couple', async (req, res) => {
    try {
        const result = await pool.query(`SELECT username, avatar, birthday FROM users`);
        res.json(result.rows);
    } catch (err) { res.json([]); }
});

app.get('/api/events', async (req, res) => {
    try {
        const result = await pool.query(`SELECT * FROM events ORDER BY date ASC`);
        res.json(result.rows);
    } catch (err) { res.json([]); }
});

app.post('/api/events', async (req, res) => {
    const { title, date } = req.body;
    try {
        await pool.query(`INSERT INTO events (title, date) VALUES ($1, $2)`, [title, date]);
        res.json({ success: true });
    } catch (err) { res.json({ success: false }); }
});

app.get('/api/settings/start-date', async (req, res) => {
    try {
        const result = await pool.query(`SELECT value FROM settings WHERE key = 'start_date'`);
        res.json({ startDate: result.rows[0] ? result.rows[0].value : '2024-03-10' });
    } catch (err) { res.json({ startDate: '2024-03-10' }); }
});

app.post('/api/settings/start-date', async (req, res) => {
    const { startDate } = req.body;
    try {
        await pool.query(`UPDATE settings SET value = $1 WHERE key = 'start_date'`, [startDate]);
        res.json({ success: true });
        io.emit('update start date', startDate); 
    } catch (err) { res.json({ success: false }); }
});

io.on('connection', async (socket) => {
    try {
        const result = await pool.query(`SELECT username as user, text, timestamp FROM messages ORDER BY id ASC`);
        socket.emit('chat history', result.rows);
    } catch (err) { console.error("Lỗi lấy tin nhắn:", err); }

    socket.on('chat message', async (msg) => {
        const time = new Date().toISOString();
        try {
            await pool.query(`INSERT INTO messages (username, text, timestamp) VALUES ($1, $2, $3)`, [msg.user, msg.text, time]);
            msg.timestamp = time;
            io.emit('chat message', msg);
        } catch (err) { console.error("Lỗi gửi tin nhắn:", err); }
    });
});

const PORT = process.env.PORT || 3000;
http.listen(PORT, () => console.log(`Server đang chạy thành công tại cổng ${PORT}`));
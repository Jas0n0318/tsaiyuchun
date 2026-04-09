const express = require('express');
const fs = require('fs').promises; // 使用 Promise 版本的 fs，避免阻塞
const path = require('path');
const multer = require('multer');
const session = require('express-session');
const bodyParser = require('body-parser');
const nodemailer = require('nodemailer');
const helmet = require('helmet');
require('dotenv').config();

const app = express();

// 使用 Helmet 強化安全標頭，並根據專案需求調整 CSP 政策
app.use(helmet({
  contentSecurityPolicy: {
    directives: {
      ...helmet.contentSecurityPolicy.getDefaultDirectives(),
      "script-src": ["'self'", "'unsafe-inline'"], // 允許內聯腳本 (onclick 等)
      "style-src": ["'self'", "'unsafe-inline'", "https://fonts.googleapis.com"], // 允許 Google Fonts 樣式
      "font-src": ["'self'", "https://fonts.gstatic.com"], // 允許 Google Fonts 字型
      "img-src": ["'self'", "data:", "https://images.unsplash.com", "/uploads/"], // 允許 Unsplash 與本地上傳圖片
    },
  },
}));


const PORT = 3000;
const DATA_FILE = path.join(__dirname, 'data', 'data.json');
const UPLOADS_DIR = path.join(__dirname, 'public', 'uploads');

// 設定 Nodemailer 發信元件
const transporter = nodemailer.createTransport({
  service: 'gmail',
  auth: {
    user: process.env.EMAIL_USER,
    pass: process.env.EMAIL_PASS
  }
});

// 設定圖片上傳路徑、檔名與安全性限制
const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    cb(null, UPLOADS_DIR);
  },
  filename: (req, file, cb) => {
    cb(null, Date.now() + path.extname(file.originalname));
  }
});

const upload = multer({
  storage: storage,
  limits: { fileSize: 5 * 1024 * 1024 }, // 限制 5MB
  fileFilter: (req, file, cb) => {
    const filetypes = /jpeg|jpg|png|webp/;
    const extname = filetypes.test(path.extname(file.originalname).toLowerCase());
    const mimetype = filetypes.test(file.mimetype);
    if (mimetype && extname) {
      return cb(null, true);
    }
    cb(new Error('僅允許上傳圖片格式 (jpg, png, webp)'));
  }
});

app.use(bodyParser.json());
app.use(bodyParser.urlencoded({ extended: true }));
app.use(express.static('public'));

// 管理者 Session 設定
app.use(session({
  secret: process.env.SESSION_SECRET || 'fallback-secret', // 從 .env 讀取密鑰
  resave: false,
  saveUninitialized: false, // 改為 false 更安全
  cookie: {
    maxAge: 3600000, // 1 小時後過期
    httpOnly: true, // 增加安全性，防止 XSS 攻擊
    secure: false // 如果是 HTTPS 則設為 true
  }
}));

// 檢查是否登入的 Middleware
const checkAuth = (req, res, next) => {
  if (req.session.isLoggedIn) {
    next();
  } else {
    res.status(403).json({ success: false, message: '尚未登入' });
  }
};

// --- 路由開始 ---

// 讀取資料 API (改用非同步)
app.get('/api/data', async (req, res) => {
  try {
    const rawData = await fs.readFile(DATA_FILE, 'utf-8');
    const data = JSON.parse(rawData);
    res.json(data);
  } catch (error) {
    console.error('讀取資料錯誤:', error);
    res.status(500).json({ success: false, message: '伺服器讀取資料錯誤' });
  }
});

// 後台登入 API (從 .env 讀取密碼)
app.post('/api/login', (req, res) => {
  const { password } = req.body;
  if (password === process.env.ADMIN_PASSWORD) { 
    req.session.isLoggedIn = true;
    res.json({ success: true });
  } else {
    res.status(401).json({ success: false, message: '密碼錯誤' });
  }
});

// 提供後台管理頁面 (不再是公開存取，需先驗證)
app.get('/admin', (req, res) => {
  if (req.session.isLoggedIn) {
    res.sendFile(path.join(__dirname, 'views', 'admin.html'));
  } else {
    res.redirect('/'); // 未登入則導回首頁，或您可以建立專屬登入頁
  }
});

// 更新文字資料 API (改用非同步)
app.post('/api/update', checkAuth, async (req, res) => {
  try {
    const newData = req.body;
    await fs.writeFile(DATA_FILE, JSON.stringify(newData, null, 2));
    res.json({ success: true });
  } catch (error) {
    console.error('更新資料錯誤:', error);
    res.status(500).json({ success: false, message: '儲存失敗' });
  }
});

// 上傳作品 API (包含 Multer 錯誤處理)
app.post('/api/upload', checkAuth, (req, res) => {
  upload.single('image')(req, res, (err) => {
    if (err instanceof multer.MulterError) {
      if (err.code === 'LIMIT_FILE_SIZE') {
        return res.status(400).json({ success: false, message: '圖片大小不能超過 5MB' });
      }
      return res.status(400).json({ success: false, message: '上傳錯誤: ' + err.message });
    } else if (err) {
      return res.status(400).json({ success: false, message: err.message });
    }

    if (!req.file) {
      return res.status(400).json({ success: false, message: '未選擇圖片' });
    }
    const imageUrl = `/uploads/${req.file.filename}`;
    res.json({ success: true, url: imageUrl });
  });
});

// 聯絡表單發送 Email API
app.post('/api/contact', (req, res) => {
  const { name, email, message } = req.body;

  if (!name || !email || !message) {
    return res.status(400).json({ success: false, message: '請填寫所有欄位' });
  }

  const mailOptions = {
    from: process.env.EMAIL_USER,
    to: process.env.RECEIVE_EMAIL,
    subject: `【網站新聯絡】來自 ${name} 的訊息`,
    html: `
      <h2>您有新的網站聯絡訊息</h2>
      <p><b>姓名:</b> ${name}</p>
      <p><b>聯絡信箱:</b> ${email}</p>
      <hr>
      <p><b>訊息內容:</b></p>
      <p style="white-space: pre-line;">${message}</p>
      <hr>
      <p style="font-size: 0.8rem; color: #888;">這是一封由您的藝術作品集網站自動發出的通知信。</p>
    `
  };

  transporter.sendMail(mailOptions, (error, info) => {
    if (error) {
      console.error('Email 發送失敗:', error);
      return res.status(200).json({ success: false, message: '信件發送失敗' });
    }
    res.json({ success: true });
  });
});

// 登出 API
app.post('/api/logout', (req, res) => {
  req.session.destroy();
  res.json({ success: true });
});

app.listen(PORT, () => {
  console.log(`伺服器運行中: http://localhost:${PORT}`);
});

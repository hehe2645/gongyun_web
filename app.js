const express = require('express');
const mysql = require('mysql2/promise');
const cors = require('cors');
const app = express();

app.use(cors());
app.use(express.json());
app.use(express.static(__dirname));

// ======================================
// 智能数据库配置：本地 / 线上自动切换
// ======================================
const db = mysql.createPool({
  host: process.env.DB_HOST || '127.0.0.1',
  user: process.env.DB_USER || 'root',
  password: process.env.DB_PASSWORD || '123456',
  database: process.env.DB_NAME || 'gujian_news',
  port: process.env.DB_PORT || 3306,
  waitForConnections: true,
  connectionLimit: 10
});

// ======================
// PV/UV统计
// ======================
function generateUserId(ip) {
  return 'user_' + ip.replace(/\./g, '_');
}

app.get('/api/stats', async (req, res) => {
  try {
    const clientIp = req.ip || req.connection.remoteAddress || '127.0.0.1';
    const userId = generateUserId(clientIp);

    await db.query('UPDATE stats SET total_pv = total_pv + 1 WHERE id = 1');

    const [userExists] = await db.query('SELECT id FROM users WHERE user_id = ?', [userId]);
    if (userExists.length === 0) {
      await db.query('INSERT INTO users (user_id) VALUES (?)', [userId]);
      await db.query('UPDATE stats SET total_uv = total_uv + 1 WHERE id = 1');
    }

    const [rows] = await db.query('SELECT total_pv, total_uv FROM stats WHERE id = 1');
    res.json({ pv: rows[0].total_pv, uv: rows[0].total_uv });
  } catch (err) {
    console.error(err);
    res.status(500).json({ pv: 0, uv: 0 });
  }
});

// ======================
// 评论接口
// ======================
app.get('/api/comments/:newsId', async (req, res) => {
  try {
    const { newsId } = req.params;
    const [rows] = await db.query('SELECT * FROM comments WHERE newsId = ? ORDER BY id DESC', [newsId]);
    res.json(rows);
  } catch (err) {
    res.status(500).json([]);
  }
});

app.post('/api/comments', async (req, res) => {
  try {
    const { newsId, name, content, time, like, admin, reply } = req.body;
    await db.query(
      'INSERT INTO comments (newsId, name, content, time, `like`, admin, reply) VALUES (?, ?, ?, ?, ?, ?, ?)',
      [newsId, name, content, time, like, admin, JSON.stringify(reply)]
    );
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ success: false });
  }
});

app.delete('/api/comments/:cid', async (req, res) => {
  try {
    await db.query('DELETE FROM comments WHERE id = ?', [req.params.cid]);
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ success: false });
  }
});

app.put('/api/comments/like/:cid', async (req, res) => {
  try {
    await db.query('UPDATE comments SET `like` = `like` + 1 WHERE id = ?', [req.params.cid]);
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ success: false });
  }
});

app.put('/api/comments/reply/:cid', async (req, res) => {
  try {
    const { reply } = req.body;
    const [rows] = await db.query('SELECT reply FROM comments WHERE id = ?', [req.params.cid]);
    let list = JSON.parse(rows[0].reply || '[]');
    list.unshift(reply);
    await db.query('UPDATE comments SET reply = ? WHERE id = ?', [JSON.stringify(list), req.params.cid]);
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ success: false });
  }
});

const PORT = process.env.PORT || 3002;
app.listen(PORT, () => {
  console.log('服务启动：' + PORT);
});
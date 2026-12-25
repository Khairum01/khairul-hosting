const express = require('express');
const multer = require('multer');
const AdmZip = require('adm-zip');
const fs = require('fs');
const path = require('path');

const app = express();
const PORT = process.env.PORT || 3000;
const DOMAIN = process.env.CUSTOM_DOMAIN || 'khairul.bond';

const SITES_DIR = path.join(__dirname, 'sites');
const UPLOADS_DIR = path.join(__dirname, 'uploads');
if (!fs.existsSync(SITES_DIR)) fs.mkdirSync(SITES_DIR);
if (!fs.existsSync(UPLOADS_DIR)) fs.mkdirSync(UPLOADS_DIR);

const upload = multer({ dest: UPLOADS_DIR });

// সাব-ডোমেইন চেক করে ইউজারের সাইট দেখানো
app.use((req, res, next) => {
  const host = req.headers.host || '';
  const hostname = host.split(':')[0];
  const parts = hostname.split('.');

  if (parts.length > 2 && parts[0] !== 'www') {
    const subdomain = parts[0].toLowerCase();
    const sitePath = path.join(SITES_DIR, subdomain);
    if (fs.existsSync(sitePath)) {
      return express.static(sitePath)(req, res, next);
    } else {
      return res.status(404).send('<h1>404 - এই নামে কোনো সাইট পাওয়া যায়নি!</h1>');
    }
  }
  next();
});

app.use(express.static(path.join(__dirname, 'public')));
app.use(express.json());

// প্রজেক্ট ডিপ্লয় করার API
app.post('/api/deploy', upload.single('file'), (req, res) => {
  const siteName = (req.body.siteName || '').toLowerCase().replace(/[^a-z0-9-]/g, '');
  if (!siteName || !req.file) {
    return res.status(400).json({ error: 'সাইটের নাম এবং ফাইল দিন!' });
  }

  const targetDir = path.join(SITES_DIR, siteName);
  if (fs.existsSync(targetDir)) fs.rmSync(targetDir, { recursive: true, force: true });
  fs.mkdirSync(targetDir, { recursive: true });

  const ext = path.extname(req.file.originalname).toLowerCase();
  try {
    if (ext === '.zip') {
      const zip = new AdmZip(req.file.path);
      zip.extractAllTo(targetDir, true);
    } else if (ext === '.html') {
      fs.copyFileSync(req.file.path, path.join(targetDir, 'index.html'));
    } else {
      return res.status(400).json({ error: 'শুধুমাত্র HTML অথবা ZIP ফাইল আপলোড করুন!' });
    }
    fs.unlinkSync(req.file.path);
    res.json({ success: true, url: `https://${siteName}.${DOMAIN}` });
  } catch (err) {
    res.status(500).json({ error: 'ফাইল প্রসেস করতে সমস্যা হয়েছে।' });
  }
});

// সব প্রজেক্টের লিস্ট দেখা
app.get('/api/projects', (req, res) => {
  const folders = fs.readdirSync(SITES_DIR).filter(f => fs.statSync(path.join(SITES_DIR, f)).isDirectory());
  res.json(folders.map(name => ({ name, url: `https://${name}.${DOMAIN}` })));
});

// প্রজেক্ট ডিলিট করা
app.delete('/api/projects/:name', (req, res) => {
  const siteName = req.params.name.toLowerCase().replace(/[^a-z0-9-]/g, '');
  const targetDir = path.join(SITES_DIR, siteName);
  if (fs.existsSync(targetDir)) fs.rmSync(targetDir, { recursive: true, force: true });
  res.json({ success: true });
});

app.listen(PORT, () => console.log(`Server running on port ${PORT}`));

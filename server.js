const express = require('express');
const multer = require('multer');
const AdmZip = require('adm-zip');
const fs = require('fs');
const path = require('path');

const app = express();
const PORT = process.env.PORT || 3000;
const DOMAIN = process.env.CUSTOM_DOMAIN || 'khairulbd.mooo.com';

const SITES_DIR = path.join(__dirname, 'sites');
const UPLOADS_DIR = path.join(__dirname, 'uploads');
if (!fs.existsSync(SITES_DIR)) fs.mkdirSync(SITES_DIR);
if (!fs.existsSync(UPLOADS_DIR)) fs.mkdirSync(UPLOADS_DIR);

const upload = multer({ dest: UPLOADS_DIR });

// ইউজারের প্রজেক্ট ওপেন করার রাউট (https://mooo.com)
app.use('/s/:siteName', (req, res, next) => {
  const siteName = req.params.siteName.toLowerCase().replace(/[^a-z0-9-]/g, '');
  const sitePath = path.join(SITES_DIR, siteName);
  if (fs.existsSync(sitePath)) {
    return express.static(sitePath)(req, res, next);
  }
  return res.status(404).send('<h1>404 - এই নামে কোনো সাইট পাওয়া যায়নি!</h1>');
});

app.use(express.static(path.join(__dirname, 'public')));
app.use(express.json());

// ফাইল আপলোড ও ডিপ্লয় API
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
    res.json({ success: true, url: `https://${DOMAIN}/s/${siteName}` });
  } catch (err) {
    res.status(500).json({ error: 'ফাইল প্রসেস করতে সমস্যা হয়েছে।' });
  }
});

// প্রজেক্টের লিস্ট দেখা
app.get('/api/projects', (req, res) => {
  const folders = fs.readdirSync(SITES_DIR).filter(f => fs.statSync(path.join(SITES_DIR, f)).isDirectory());
  res.json(folders.map(name => ({ name, url: `https://${DOMAIN}/s/${name}` })));
});

// প্রজেক্ট ডিলিট করা
app.delete('/api/projects/:name', (req, res) => {
  const siteName = req.params.name.toLowerCase().replace(/[^a-z0-9-]/g, '');
  const targetDir = path.join(SITES_DIR, siteName);
  if (fs.existsSync(targetDir)) fs.rmSync(targetDir, { recursive: true, force: true });
  res.json({ success: true });
});

app.listen(PORT, () => console.log(`Server running on port ${PORT}`));

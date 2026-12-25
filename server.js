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
const VERSIONS_DIR = path.join(__dirname, 'versions');

if (!fs.existsSync(SITES_DIR)) fs.mkdirSync(SITES_DIR, { recursive: true });
if (!fs.existsSync(UPLOADS_DIR)) fs.mkdirSync(UPLOADS_DIR, { recursive: true });
if (!fs.existsSync(VERSIONS_DIR)) fs.mkdirSync(VERSIONS_DIR, { recursive: true });

const upload = multer({ dest: UPLOADS_DIR });

function saveVersionSnapshot(siteName, sourceDir) {
  try {
    const siteVerDir = path.join(VERSIONS_DIR, siteName);
    if (!fs.existsSync(siteVerDir)) fs.mkdirSync(siteVerDir, { recursive: true });
    const existing = fs.readdirSync(siteVerDir).filter(f => f.endsWith('.zip'));
    const nextVer = (existing.length + 1) + '.0';
    const zip = new AdmZip();
    zip.addLocalFolder(sourceDir);
    zip.writeZip(path.join(siteVerDir, `v${nextVer}.zip`));
  } catch (e) {
    console.error('Snapshot error:', e);
  }
}

app.use('/s/:siteName', (req, res, next) => {
  const siteName = req.params.siteName.toLowerCase().replace(/[^a-z0-9-]/g, '');
  const sitePath = path.join(SITES_DIR, siteName);
  if (fs.existsSync(sitePath)) {
    return express.static(sitePath)(req, res, next);
  }
  return res.status(404).send('<h1 style="font-family:sans-serif;text-align:center;margin-top:50px;">404 - এই নামে কোনো সাইট পাওয়া যায়নি!</h1>');
});

app.use(express.static(path.join(__dirname, 'public')));
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

app.post('/api/deploy', upload.single('file'), (req, res) => {
  const siteName = (req.body.siteName || '').toLowerCase().replace(/[^a-z0-9-]/g, '');
  if (!siteName || !req.file) {
    return res.status(400).json({ error: 'সাইটের নাম এবং HTML বা ZIP ফাইল দিন!' });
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
      if (fs.existsSync(req.file.path)) fs.unlinkSync(req.file.path);
      return res.status(400).json({ error: 'শুধুমাত্র HTML অথবা ZIP ফাইল আপলোড করুন!' });
    }
    if (fs.existsSync(req.file.path)) fs.unlinkSync(req.file.path);
    saveVersionSnapshot(siteName, targetDir);
    res.json({ success: true, url: `https://${DOMAIN}/s/${siteName}` });
  } catch (err) {
    res.status(500).json({ error: 'ফাইল প্রসেস করতে সমস্যা হয়েছে।' });
  }
});

app.post('/api/projects/:name/rename', (req, res) => {
  try {
    const oldName = req.params.name.toLowerCase().replace(/[^a-z0-9-]/g, '');
    const newName = (req.body && req.body.newName ? req.body.newName : '').toLowerCase().replace(/[^a-z0-9-]/g, '');

    if (!newName) return res.status(400).json({ error: 'সঠিক নতুন নাম লিখুন!' });
    if (oldName === newName) return res.json({ success: true, name: newName, url: `https://${DOMAIN}/s/${newName}` });

    const oldDir = path.join(SITES_DIR, oldName);
    const newDir = path.join(SITES_DIR, newName);

    if (!fs.existsSync(oldDir)) return res.status(404).json({ error: 'প্রজেক্টটি খুঁজে পাওয়া যায়নি (সার্ভার রিস্টার্ট হয়ে থাকতে পারে)!' });
    if (fs.existsSync(newDir)) return res.status(400).json({ error: 'এই নামে ইতিমধ্যে একটি প্রজেক্ট আছে!' });

    fs.renameSync(oldDir, newDir);

    const oldVerDir = path.join(VERSIONS_DIR, oldName);
    const newVerDir = path.join(VERSIONS_DIR, newName);
    if (fs.existsSync(oldVerDir)) {
      fs.renameSync(oldVerDir, newVerDir);
    }

    res.json({ success: true, name: newName, url: `https://${DOMAIN}/s/${newName}` });
  } catch (err) {
    console.error('Rename error:', err);
    res.status(500).json({ error: 'নাম পরিবর্তন করতে সমস্যা হয়েছে: ' + err.message });
  }
});

app.post('/api/projects/:name/update', upload.single('file'), (req, res) => {
  try {
    const siteName = req.params.name.toLowerCase().replace(/[^a-z0-9-]/g, '');
    const targetDir = path.join(SITES_DIR, siteName);

    if (!req.file) return res.status(400).json({ error: 'নতুন HTML বা ZIP ফাইল সিলেক্ট করুন!' });

    if (fs.existsSync(targetDir)) {
      fs.rmSync(targetDir, { recursive: true, force: true });
    }
    fs.mkdirSync(targetDir, { recursive: true });

    const ext = path.extname(req.file.originalname).toLowerCase();
    if (ext === '.zip') {
      const zip = new AdmZip(req.file.path);
      zip.extractAllTo(targetDir, true);
    } else if (ext === '.html') {
      fs.copyFileSync(req.file.path, path.join(targetDir, 'index.html'));
    } else {
      if (fs.existsSync(req.file.path)) fs.unlinkSync(req.file.path);
      return res.status(400).json({ error: 'শুধুমাত্র HTML অথবা ZIP ফাইল আপলোড করুন!' });
    }
    if (fs.existsSync(req.file.path)) fs.unlinkSync(req.file.path);
    saveVersionSnapshot(siteName, targetDir);
    res.json({ success: true, url: `https://${DOMAIN}/s/${siteName}` });
  } catch (err) {
    console.error('Update error:', err);
    res.status(500).json({ error: 'আপডেট করতে সমস্যা হয়েছে: ' + err.message });
  }
});

app.get('/api/projects/:name/versions', (req, res) => {
  const siteName = req.params.name.toLowerCase().replace(/[^a-z0-9-]/g, '');
  const siteVerDir = path.join(VERSIONS_DIR, siteName);
  if (!fs.existsSync(siteVerDir)) {
    return res.json([{ version: '1.0', file: null }]);
  }
  const files = fs.readdirSync(siteVerDir).filter(f => f.endsWith('.zip')).sort();
  if (files.length === 0) return res.json([{ version: '1.0', file: null }]);
  res.json(files.map(f => ({
    version: f.replace('v', '').replace('.zip', ''),
    file: f
  })));
});

app.get('/api/projects/:name/download/:file', (req, res) => {
  const siteName = req.params.name.toLowerCase().replace(/[^a-z0-9-]/g, '');
  const fileName = path.basename(req.params.file);
  const filePath = path.join(VERSIONS_DIR, siteName, fileName);
  if (fs.existsSync(filePath)) {
    return res.download(filePath, `${siteName}-${fileName}`);
  }
  res.status(404).send('File not found');
});

app.get('/api/projects', (req, res) => {
  if (!fs.existsSync(SITES_DIR)) fs.mkdirSync(SITES_DIR, { recursive: true });
  const folders = fs.readdirSync(SITES_DIR).filter(f => fs.statSync(path.join(SITES_DIR, f)).isDirectory());
  res.json(folders.map(name => ({ name, url: `https://${DOMAIN}/s/${name}` })));
});

app.delete('/api/projects/:name', (req, res) => {
  const siteName = req.params.name.toLowerCase().replace(/[^a-z0-9-]/g, '');
  const targetDir = path.join(SITES_DIR, siteName);
  const verDir = path.join(VERSIONS_DIR, siteName);
  if (fs.existsSync(targetDir)) fs.rmSync(targetDir, { recursive: true, force: true });
  if (fs.existsSync(verDir)) fs.rmSync(verDir, { recursive: true, force: true });
  res.json({ success: true });
});

app.listen(PORT, () => console.log(`Server running on port ${PORT}`));

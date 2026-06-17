
const express = require('express');
const router = express.Router();
const multer = require('multer');
const protect = require('../middleware/protect');
const supabase = require('../config/db');

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 50 * 1024 * 1024 }, // 50MB max
  fileFilter: (req, file, cb) => {
    const allowed = [
      'video/mp4', 'video/webm', 'video/ogg',
      'image/jpeg', 'image/png', 'image/gif', 'image/webp',
      'application/pdf',
      'text/plain',
    ];
    if (allowed.includes(file.mimetype)) cb(null, true);
    else cb(new Error('Type de fichier non autorisé'));
  }
});

router.post('/file', protect, upload.single('file'), async (req, res) => {
  try {
    if (!req.file) return res.status(400).json({ message: 'Aucun fichier reçu' });

    const ext = req.file.originalname.split('.').pop();
    const filename = `${Date.now()}-${Math.random().toString(36).slice(2)}.${ext}`;
    const folder = req.body.folder || 'misc';
    const path = `${folder}/${filename}`;

    const { data, error } = await supabase.storage
      .from('course-content')
      .upload(path, req.file.buffer, {
        contentType: req.file.mimetype,
        upsert: false,
      });

    if (error) return res.status(400).json({ message: error.message });

    const { data: urlData } = supabase.storage
      .from('course-content')
      .getPublicUrl(path);

    res.json({
      url: urlData.publicUrl,
      path,
      type: req.file.mimetype,
      name: req.file.originalname,
      size: req.file.size,
    });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

module.exports = router;

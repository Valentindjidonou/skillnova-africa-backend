
const express = require('express');
const cors = require('cors');
const cron = require('node-cron');
require('dotenv').config();

const authRoutes      = require('./routes/auth');
const dashboardRoutes = require('./routes/dashboard');
const coursesRoutes   = require('./routes/courses');
const exercisesRoutes = require('./routes/exercises');
const adminRoutes     = require('./routes/admin');
const uploadRoutes    = require('./routes/upload');


const app = express();
app.use(cors({ origin: 'https://skillnova-africa.vercel.app' }));
app.use(express.json());

app.use('/api/auth',      authRoutes);
app.use('/api/dashboard', dashboardRoutes);
app.use('/api/courses',   coursesRoutes);
app.use('/api/exercises', exercisesRoutes);
app.use('/api/admin',     adminRoutes);
app.use('/api/upload',    uploadRoutes);

app.get('/api/health', (req, res) => res.json({ status: 'ok' }));

// Exercices IA chaque jour à 6h (heure Cotonou)
cron.schedule('0 6 * * *', async () => {
  try {
    const { postDailyExercises } = require('./jobs/dailyExercises');
    await postDailyExercises();
  } catch (err) {
    console.error('Cron error:', err.message);
  }
}, { timezone: 'Africa/Porto-Novo' });

const PORT = process.env.PORT || 5000;
app.listen(PORT, () => console.log(`✅ Serveur démarré port ${PORT}`));

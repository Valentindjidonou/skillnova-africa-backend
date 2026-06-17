
const express = require('express');
const router = express.Router();
const protect = require('../middleware/protect');
const supabase = require('../config/db');

router.get('/stats', protect, async (req, res) => {
  try {
    const uid = req.user.id;

    const [enrollRes, attemptsRes, certsRes, userRes, workshopRes] = await Promise.all([
      supabase.from('enrollments').select('id, progress, course_id, courses(id, titre, icon, niveau, color)', { count: 'exact' }).eq('user_id', uid).order('updated_at', { ascending: false }),
      supabase.from('exercise_attempts').select('id', { count: 'exact' }).eq('user_id', uid).eq('is_correct', true),
      supabase.from('certificates').select('id', { count: 'exact' }).eq('user_id', uid),
      supabase.from('users').select('points, nom').eq('id', uid).single(),
      supabase.from('workshops').select('id, titre, date_heure, prix, places_max').eq('published', true).gt('date_heure', new Date().toISOString()).order('date_heure', { ascending: true }).limit(1).maybeSingle(),
    ]);

    let placesRestantes = workshopRes.data?.places_max || 0;
    if (workshopRes.data) {
      const { count } = await supabase
        .from('registrations').select('*', { count: 'exact', head: true })
        .eq('workshop_id', workshopRes.data.id);
      placesRestantes = workshopRes.data.places_max - (count || 0);
    }

    res.json({
      stats: {
        cours: enrollRes.data?.length || 0,
        exercices: attemptsRes.count || 0,
        certificats: certsRes.count || 0,
        points: userRes.data?.points || 0,
      },
      enrollments: (enrollRes.data || []).filter(e => e.progress < 100).slice(0, 3),
      workshop: workshopRes.data ? { ...workshopRes.data, placesRestantes } : null,
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: 'Erreur serveur' });
  }
});

module.exports = router;

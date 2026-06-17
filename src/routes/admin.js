
const express = require('express');
const router = express.Router();
const protect = require('../middleware/protect');
const supabase = require('../config/db');

// Middleware admin
const isAdmin = async (req, res, next) => {
  const { data: user } = await supabase
    .from('users').select('role').eq('id', req.user.id).single();
  if (user?.role !== 'admin')
    return res.status(403).json({ message: 'Accès réservé aux administrateurs' });
  next();
};

// Stats globales
router.get('/stats', protect, isAdmin, async (req, res) => {
  try {
    const [usersRes, coursesRes, exercisesRes, enrollRes, workshopsRes] = await Promise.all([
      supabase.from('users').select('id', { count: 'exact', head: true }),
      supabase.from('courses').select('id', { count: 'exact', head: true }),
      supabase.from('exercises').select('id', { count: 'exact', head: true }),
      supabase.from('enrollments').select('id', { count: 'exact', head: true }),
      supabase.from('workshops').select('id', { count: 'exact', head: true }),
    ]);
    res.json({
      users: usersRes.count || 0,
      courses: coursesRes.count || 0,
      exercises: exercisesRes.count || 0,
      enrollments: enrollRes.count || 0,
      workshops: workshopsRes.count || 0,
    });
  } catch (err) {
    res.status(500).json({ message: 'Erreur serveur' });
  }
});

// ===== COURS =====
router.get('/courses', protect, isAdmin, async (req, res) => {
  try {
    const { data } = await supabase.from('courses').select('*').order('created_at', { ascending: false });
    res.json(data || []);
  } catch (err) {
    res.status(500).json({ message: 'Erreur serveur' });
  }
});

router.post('/courses', protect, isAdmin, async (req, res) => {
  try {
    const { titre, description, prix, categorie, icon, niveau, color, modules } = req.body;
    if (!titre) return res.status(400).json({ message: 'Titre requis' });

    const { data, error } = await supabase.from('courses')
      .insert({ titre, description, prix: prix || 0, categorie, icon: icon || '📚', niveau, color: color || '#7C3AED', modules: modules || [], published: true })
      .select().single();

    if (error) return res.status(400).json({ message: error.message });
    res.status(201).json(data);
  } catch (err) {
    res.status(500).json({ message: 'Erreur serveur' });
  }
});

router.put('/courses/:id', protect, isAdmin, async (req, res) => {
  try {
    const { data, error } = await supabase.from('courses')
      .update(req.body).eq('id', req.params.id).select().single();
    if (error) return res.status(400).json({ message: error.message });
    res.json(data);
  } catch (err) {
    res.status(500).json({ message: 'Erreur serveur' });
  }
});

router.delete('/courses/:id', protect, isAdmin, async (req, res) => {
  try {
    await supabase.from('courses').delete().eq('id', req.params.id);
    res.json({ message: 'Cours supprimé' });
  } catch (err) {
    res.status(500).json({ message: 'Erreur serveur' });
  }
});

// ===== EXERCICES =====
router.get('/exercises', protect, isAdmin, async (req, res) => {
  try {
    const { data } = await supabase.from('exercises').select('*').order('created_at', { ascending: false });
    res.json(data || []);
  } catch (err) {
    res.status(500).json({ message: 'Erreur serveur' });
  }
});

router.post('/exercises', protect, isAdmin, async (req, res) => {
  try {
    const { discipline, niveau, titre, questions, points } = req.body;
    if (!titre || !questions?.length) return res.status(400).json({ message: 'Titre et questions requis' });

    const { data, error } = await supabase.from('exercises')
      .insert({ discipline, niveau, titre, questions, points: points || 40, source: 'admin', date_publication: new Date().toISOString().split('T')[0] })
      .select().single();

    if (error) return res.status(400).json({ message: error.message });
    res.status(201).json(data);
  } catch (err) {
    res.status(500).json({ message: 'Erreur serveur' });
  }
});

router.delete('/exercises/:id', protect, isAdmin, async (req, res) => {
  try {
    await supabase.from('exercises').delete().eq('id', req.params.id);
    res.json({ message: 'Exercice supprimé' });
  } catch (err) {
    res.status(500).json({ message: 'Erreur serveur' });
  }
});

// ===== ATELIERS / SÉANCES =====
router.get('/workshops', protect, isAdmin, async (req, res) => {
  try {
    const { data } = await supabase.from('workshops').select('*').order('date_heure', { ascending: false });
    res.json(data || []);
  } catch (err) {
    res.status(500).json({ message: 'Erreur serveur' });
  }
});

router.post('/workshops', protect, isAdmin, async (req, res) => {
  try {
    const { titre, description, type, date_heure, duree_minutes, prix, places_max, zoom_link, intervenant } = req.body;
    if (!titre || !date_heure) return res.status(400).json({ message: 'Titre et date requis' });

    const { data, error } = await supabase.from('workshops')
      .insert({ titre, description, type: type || 'atelier', date_heure, duree_minutes: duree_minutes || 120, prix: prix || 0, places_max: places_max || 20, zoom_link, intervenant, published: true })
      .select().single();

    if (error) return res.status(400).json({ message: error.message });
    res.status(201).json(data);
  } catch (err) {
    res.status(500).json({ message: 'Erreur serveur' });
  }
});

router.put('/workshops/:id', protect, isAdmin, async (req, res) => {
  try {
    const { data, error } = await supabase.from('workshops')
      .update(req.body).eq('id', req.params.id).select().single();
    if (error) return res.status(400).json({ message: error.message });
    res.json(data);
  } catch (err) {
    res.status(500).json({ message: 'Erreur serveur' });
  }
});

router.delete('/workshops/:id', protect, isAdmin, async (req, res) => {
  try {
    await supabase.from('workshops').delete().eq('id', req.params.id);
    res.json({ message: 'Atelier supprimé' });
  } catch (err) {
    res.status(500).json({ message: 'Erreur serveur' });
  }
});

// Inscrits à un atelier
router.get('/workshops/:id/registrations', protect, isAdmin, async (req, res) => {
  try {
    const { data } = await supabase.from('registrations')
      .select('*, users(nom, email)')
      .eq('workshop_id', req.params.id);
    res.json(data || []);
  } catch (err) {
    res.status(500).json({ message: 'Erreur serveur' });
  }
});

// Liste des utilisateurs
router.get('/users', protect, isAdmin, async (req, res) => {
  try {
    const { data } = await supabase.from('users')
      .select('id, nom, email, role, points, pays, created_at')
      .order('created_at', { ascending: false });
    res.json(data || []);
  } catch (err) {
    res.status(500).json({ message: 'Erreur serveur' });
  }
});

// Générer exercices IA manuellement
router.post('/generate-exercises', protect, isAdmin, async (req, res) => {
  try {
    const { postDailyExercises } = require('../jobs/dailyExercises');
    await postDailyExercises();
    res.json({ message: '3 exercices IA générés avec succès !' });
  } catch (err) {
    res.status(500).json({ message: 'Erreur : ' + err.message });
  }
});

module.exports = router;

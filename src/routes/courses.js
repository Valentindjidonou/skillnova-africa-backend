
const express = require('express');
const router = express.Router();
const protect = require('../middleware/protect');
const supabase = require('../config/db');

// Tous les cours
router.get('/', async (req, res) => {
  try {
    const { categorie, search } = req.query;
    let query = supabase
      .from('courses')
      .select('id, titre, description, prix, categorie, icon, niveau, color')
      .eq('published', true)
      .order('created_at', { ascending: false });

    if (categorie && categorie !== 'tout') query = query.eq('categorie', categorie);
    if (search) query = query.ilike('titre', `%${search}%`);

    const { data, error } = await query;
    if (error) return res.status(400).json({ message: error.message });
    res.json(data || []);
  } catch (err) {
    res.status(500).json({ message: 'Erreur serveur' });
  }
});

// Mes inscriptions — AVANT /:id
router.get('/user/enrollments', protect, async (req, res) => {
  try {
    const { data, error } = await supabase
      .from('enrollments')
      .select('id, course_id, paid, progress, completed_modules, updated_at, courses(id, titre, icon, niveau, color, categorie)')
      .eq('user_id', req.user.id)
      .order('updated_at', { ascending: false });

    if (error) return res.status(400).json({ message: error.message });
    res.json(data || []);
  } catch (err) {
    res.status(500).json({ message: 'Erreur serveur' });
  }
});

// Détail d'un cours avec ses modules
router.get('/:id', async (req, res) => {
  try {
    const { data: course, error } = await supabase
      .from('courses')
      .select('*')
      .eq('id', req.params.id)
      .eq('published', true)
      .single();

    if (error || !course) {
      return res.status(404).json({ message: 'Cours introuvable' });
    }

    res.json(course);
  } catch (err) {
    res.status(500).json({ message: 'Erreur serveur' });
  }
});

// S'inscrire à un cours
router.post('/:id/enroll', protect, async (req, res) => {
  try {
    const { data: course } = await supabase
      .from('courses').select('id, prix').eq('id', req.params.id).single();

    if (!course) return res.status(404).json({ message: 'Cours introuvable' });

    const { data: existing } = await supabase
      .from('enrollments').select('id')
      .eq('user_id', req.user.id).eq('course_id', req.params.id).maybeSingle();

    if (existing) return res.status(400).json({ message: 'Déjà inscrit à ce cours' });

    const paid = course.prix === 0;
    const { data, error } = await supabase
      .from('enrollments')
      .insert({
        user_id: req.user.id,
        course_id: req.params.id,
        paid,
        progress: 0,
        completed_modules: [],
      })
      .select().single();

    if (error) return res.status(400).json({ message: error.message });
    res.status(201).json({ message: paid ? 'Inscrit gratuitement !' : 'Inscription enregistrée', enrollment: data });
  } catch (err) {
    res.status(500).json({ message: 'Erreur serveur' });
  }
});

// Marquer un module comme complété
router.post('/:courseId/modules/:moduleId/complete', protect, async (req, res) => {
  try {
    const { courseId, moduleId } = req.params;
    const uid = req.user.id;

    // Récupérer l'enrollment actuel
    const { data: enrollment } = await supabase
      .from('enrollments').select('*')
      .eq('user_id', uid).eq('course_id', courseId).single();

    if (!enrollment) return res.status(404).json({ message: 'Non inscrit à ce cours' });

    // Ajouter le module si pas déjà complété
    const completed = enrollment.completed_modules || [];
    if (!completed.includes(moduleId)) {
      completed.push(moduleId);
    }

    // Récupérer le cours pour compter les modules
    const { data: course } = await supabase
      .from('courses').select('modules').eq('id', courseId).single();

    const totalModules = (course?.modules || []).length;
    const progress = totalModules > 0 ? Math.round((completed.length / totalModules) * 100) : 0;

    // Mettre à jour l'enrollment
    await supabase.from('enrollments')
      .update({
        completed_modules: completed,
        progress,
        updated_at: new Date().toISOString(),
      })
      .eq('user_id', uid).eq('course_id', courseId);

    res.json({ progress, completed: progress === 100 });
  } catch (err) {
    res.status(500).json({ message: 'Erreur serveur' });
  }
});

// Soumettre une tâche d'un module
router.post('/:courseId/modules/:moduleId/task', protect, async (req, res) => {
  try {
    const { courseId, moduleId } = req.params;
    const { contenu_rendu } = req.body;
    const uid = req.user.id;

    // Marquer le module comme complété
    const { data: enrollment } = await supabase
      .from('enrollments').select('*')
      .eq('user_id', uid).eq('course_id', courseId).single();

    if (!enrollment) return res.status(404).json({ message: 'Non inscrit à ce cours' });

    const completed = enrollment.completed_modules || [];
    if (!completed.includes(moduleId)) completed.push(moduleId);

    const { data: course } = await supabase
      .from('courses').select('modules').eq('id', courseId).single();

    const totalModules = (course?.modules || []).length;
    const progress = totalModules > 0 ? Math.round((completed.length / totalModules) * 100) : 0;

    await supabase.from('enrollments')
      .update({ completed_modules: completed, progress, updated_at: new Date().toISOString() })
      .eq('user_id', uid).eq('course_id', courseId);

    res.json({ message: 'Tâche soumise !', progress });
  } catch (err) {
    res.status(500).json({ message: 'Erreur serveur' });
  }
});

module.exports = router;

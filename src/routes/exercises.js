
const express = require('express');
const router = express.Router();
const protect = require('../middleware/protect');
const supabase = require('../config/db');
const Anthropic = require('@anthropic-ai/sdk');

const client = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY });

// Tous les exercices
router.get('/', async (req, res) => {
  try {
    const { discipline, niveau, search } = req.query;
    let query = supabase
      .from('exercises')
      .select('id, discipline, niveau, titre, questions, points, source, date_publication')
      .order('date_publication', { ascending: false })
      .order('created_at', { ascending: false });

    if (discipline && discipline !== 'tout') query = query.eq('discipline', discipline);
    if (niveau && niveau !== 'tout') query = query.eq('niveau', niveau);
    if (search) query = query.ilike('titre', `%${search}%`);

    const { data, error } = await query;
    if (error) return res.status(400).json({ message: error.message });
    res.json(data || []);
  } catch (err) {
    res.status(500).json({ message: 'Erreur serveur' });
  }
});

// Mes tentatives — AVANT /:id
router.get('/user/attempts', protect, async (req, res) => {
  try {
    const { data, error } = await supabase
      .from('exercise_attempts')
      .select('exercise_id, is_correct, score_ia, score_max, answered_at')
      .eq('user_id', req.user.id)
      .order('answered_at', { ascending: false });

    if (error) return res.status(400).json({ message: error.message });
    res.json(data || []);
  } catch (err) {
    res.status(500).json({ message: 'Erreur serveur' });
  }
});

// Soumettre réponses → correction IA
router.post('/:id/submit', protect, async (req, res) => {
  try {
    const { reponses } = req.body;

    const { data: ex } = await supabase
      .from('exercises').select('*').eq('id', req.params.id).single();

    if (!ex) return res.status(404).json({ message: 'Exercice introuvable' });

    const questionsText = ex.questions.map((q, i) =>
      `Question ${q.id} : ${q.question}\nRéponse : ${reponses[i] || '(pas de réponse)'}`
    ).join('\n\n');

    const prompt = `Tu es un professeur de ${ex.discipline} niveau ${ex.niveau}.
Corrige cet exercice "${ex.titre}" de manière bienveillante.

${questionsText}

Réponds UNIQUEMENT en JSON :
{
  "score": <0 à ${ex.questions.length * 10}>,
  "score_max": ${ex.questions.length * 10},
  "appreciation": "<Excellent / Bien / À améliorer / Insuffisant>",
  "corrections": [
    {"question_id": 1, "correct": true/false, "points": 0-10, "reponse_correcte": "...", "feedback": "...", "conseil": "..."}
  ],
  "bilan": "Message encourageant 2-3 phrases",
  "axes_amelioration": "Ce qu''il faut travailler"
}`;

    const response = await client.messages.create({
      model: 'claude-sonnet-4-6',
      max_tokens: 2000,
      messages: [{ role: 'user', content: prompt }],
    });

    const text = response.content[0].text.trim().replace(/```json|```/g, '').trim();
    const correction = JSON.parse(text);
    const pointsGagnes = Math.round((correction.score / correction.score_max) * ex.points);

    await supabase.from('exercise_attempts').insert({
      user_id: req.user.id,
      exercise_id: req.params.id,
      is_correct: correction.score >= correction.score_max * 0.5,
      reponses_etudiant: reponses,
      correction_ia: correction,
      score_ia: correction.score,
      score_max: correction.score_max,
    });

    // Mettre à jour les points
    const { data: userData } = await supabase
      .from('users').select('points').eq('id', req.user.id).single();
    await supabase.from('users')
      .update({ points: (userData?.points || 0) + pointsGagnes })
      .eq('id', req.user.id);

    res.json({ correction, points_gagnes: pointsGagnes });
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: 'Erreur correction IA : ' + err.message });
  }
});

// Chat IA après correction
router.post('/:id/chat', protect, async (req, res) => {
  try {
    const { message, context } = req.body;
    const { data: ex } = await supabase
      .from('exercises').select('titre, discipline, niveau').eq('id', req.params.id).single();

    const response = await client.messages.create({
      model: 'claude-sonnet-4-6',
      max_tokens: 800,
      messages: [{
        role: 'user',
        content: `Tu es un tuteur bienveillant en ${ex?.discipline} niveau ${ex?.niveau}.
Exercice : "${ex?.titre}". Contexte correction : ${JSON.stringify(context || {})}.
Question étudiant : ${message}
Réponds simplement et encourage l''étudiant. Max 3 paragraphes.`
      }],
    });

    res.json({ reponse: response.content[0].text });
  } catch (err) {
    res.status(500).json({ message: 'Erreur IA' });
  }
});

module.exports = router;

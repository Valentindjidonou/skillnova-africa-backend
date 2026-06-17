
const supabase = require('../config/db');
const Anthropic = require('@anthropic-ai/sdk');

const client = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY });

const THEMES = [
  { discipline: 'Mathématiques', niveaux: ['Lycée', 'Terminale', 'Licence 1', 'Licence 2'] },
  { discipline: 'Physique',      niveaux: ['Lycée', 'Terminale', 'Licence 1'] },
  { discipline: 'Chimie',        niveaux: ['Lycée', 'Terminale'] },
];

async function generateExercise(discipline, niveau) {
  const prompt = `Tu es un professeur de ${discipline} expert pour le niveau ${niveau} en Afrique francophone.

Génère un exercice de ${discipline} niveau ${niveau} avec EXACTEMENT 4 questions progressives.

Réponds UNIQUEMENT en JSON valide, sans texte avant ou après :
{
  "titre": "Titre du thème (ex: Les intégrales — Série du jour)",
  "questions": [
    {"id": 1, "question": "Question 1 (plus facile)", "indication": "Indication ou formule utile"},
    {"id": 2, "question": "Question 2 (intermédiaire)", "indication": "Indication"},
    {"id": 3, "question": "Question 3 (intermédiaire+)", "indication": "Indication"},
    {"id": 4, "question": "Question 4 (difficile)", "indication": "Indication"}
  ]
}

Règles :
- Questions variées et progressives
- Toujours mettre une indication utile
- Contexte africain quand possible (ex: problèmes avec FCFA, distances au Bénin...)
- Questions ouvertes, pas de QCM`;

  const response = await client.messages.create({
    model: 'claude-sonnet-4-6',
    max_tokens: 1000,
    messages: [{ role: 'user', content: prompt }],
  });

  const text = response.content[0].text.trim();
  const clean = text.replace(/```json|```/g, '').trim();
  return JSON.parse(clean);
}

async function postDailyExercises() {
  console.log('🤖 Génération des exercices du jour...');

  // Choisir 3 combinaisons discipline/niveau aléatoires
  const selections = [];
  const shuffled = THEMES.sort(() => Math.random() - 0.5);

  for (const theme of shuffled.slice(0, 3)) {
    const niveau = theme.niveaux[Math.floor(Math.random() * theme.niveaux.length)];
    selections.push({ discipline: theme.discipline, niveau });
  }

  for (const sel of selections) {
    try {
      console.log(`  → Génération : ${sel.discipline} - ${sel.niveau}`);
      const data = await generateExercise(sel.discipline, sel.niveau);

      const { error } = await supabase.from('exercises').insert({
        discipline: sel.discipline,
        niveau: sel.niveau,
        titre: data.titre,
        type: 'open',
        source: 'ia',
        questions: data.questions,
        points: 40,
        date_publication: new Date().toISOString().split('T')[0],
      });

      if (error) console.error('Erreur insertion:', error.message);
      else console.log(`  ✅ Exercice posté : ${data.titre}`);

    } catch (err) {
      console.error(`  ❌ Erreur génération ${sel.discipline}:`, err.message);
    }
  }

  console.log('✅ Exercices du jour générés !');
}

module.exports = { postDailyExercises };

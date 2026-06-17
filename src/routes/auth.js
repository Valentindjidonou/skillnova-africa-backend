
const express = require('express');
const router = express.Router();
const supabase = require('../config/db');
const jwt = require('jsonwebtoken');
const ws = require('ws');

const generateToken = (id) =>
  jwt.sign({ id }, process.env.JWT_SECRET, { expiresIn: '30d' });

// Inscription
router.post('/register', async (req, res) => {
  const { email, nom, password } = req.body;
  if (!email || !nom || !password)
    return res.status(400).json({ message: 'Tous les champs sont requis' });

  try {
    const { data: authData, error: authError } = await supabase.auth.admin.createUser({
      email, password, email_confirm: true
    });
    if (authError) return res.status(400).json({ message: authError.message });

    const { data: user, error: profileError } = await supabase
      .from('users')
      .insert({ id: authData.user.id, email, nom })
      .select().single();

    if (profileError) return res.status(400).json({ message: profileError.message });

    res.status(201).json({
      token: generateToken(user.id),
      user: { id: user.id, email: user.email, nom: user.nom }
    });
  } catch (err) {
    res.status(500).json({ message: 'Erreur serveur' });
  }
});

// Connexion
router.post('/login', async (req, res) => {
  const { email, password } = req.body;
  try {
    const { data: authData, error } = await supabase.auth.signInWithPassword({ email, password });
    if (error) return res.status(401).json({ message: 'Email ou mot de passe incorrect' });

    const { data: user } = await supabase
      .from('users').select('*').eq('id', authData.user.id).single();

    res.json({
      token: generateToken(user.id),
      user: { id: user.id, email: user.email, nom: user.nom, role: user.role }
    });
  } catch (err) {
    res.status(500).json({ message: 'Erreur serveur' });
  }
});

// Profil connecté
router.get('/me', async (req, res) => {
  const authHeader = req.headers.authorization;
  if (!authHeader?.startsWith('Bearer '))
    return res.status(401).json({ message: 'Non autorisé' });

  try {
    const token = authHeader.split(' ')[1];
    const decoded = jwt.verify(token, process.env.JWT_SECRET);
    const { data: user } = await supabase
      .from('users').select('*').eq('id', decoded.id).single();
    res.json(user);
  } catch {
    res.status(401).json({ message: 'Token invalide' });
  }
});

// Demande de réinitialisation mot de passe
router.post('/forgot-password', async (req, res) => {
  const { email } = req.body;
  if (!email) return res.status(400).json({ message: 'Email requis' });

  try {
    // Vérifier que l'utilisateur existe
    const { data: user } = await supabase
      .from('users').select('id, email, nom').eq('email', email).maybeSingle();

    // On répond toujours OK pour ne pas révéler si l'email existe
    if (!user) {
      return res.json({ message: 'Si cet email existe, un lien a été envoyé.' });
    }

    // Envoyer le lien via Supabase Auth
    const { error } = await supabase.auth.resetPasswordForEmail(email, {
      redirectTo: `${process.env.FRONTEND_URL}/reset-password`,
    });

    if (error) return res.status(400).json({ message: error.message });

    res.json({ message: 'Lien de réinitialisation envoyé à ' + email });
  } catch (err) {
    res.status(500).json({ message: 'Erreur serveur' });
  }
});

// Réinitialiser le mot de passe avec le token
router.post('/reset-password', async (req, res) => {
  const { token, password } = req.body;
  if (!token || !password)
    return res.status(400).json({ message: 'Token et nouveau mot de passe requis' });

  if (password.length < 6)
    return res.status(400).json({ message: 'Mot de passe trop court (6 caractères min)' });

  try {
    // Échanger le token contre une session
    const { data, error } = await supabase.auth.exchangeCodeForSession(token);
    if (error) return res.status(400).json({ message: 'Lien invalide ou expiré' });

    // Mettre à jour le mot de passe
    const { error: updateError } = await supabase.auth.admin.updateUserById(
      data.user.id,
      { password }
    );

    if (updateError) return res.status(400).json({ message: updateError.message });

    res.json({ message: 'Mot de passe mis à jour avec succès !' });
  } catch (err) {
    res.status(500).json({ message: 'Erreur serveur' });
  }
});

module.exports = router;

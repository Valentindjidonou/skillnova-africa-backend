const supabase = require('../config/db');
const jwt = require('jsonwebtoken');

const generateToken = (id) => {
  return jwt.sign({ id }, process.env.JWT_SECRET, { expiresIn: '30d' });
};

exports.register = async (req, res) => {
  const { email, nom, password } = req.body;
  if (!email || !nom || !password)
    return res.status(400).json({ message: 'Tous les champs sont requis' });

  try {
    const { data: authData, error: authError } = await supabase.auth.admin.createUser({
      email,
      password,
      email_confirm: true
    });
    if (authError) return res.status(400).json({ message: authError.message });

    const { data: user, error: profileError } = await supabase
      .from('users')
      .insert({ id: authData.user.id, email, nom })
      .select()
      .single();

    if (profileError) return res.status(400).json({ message: profileError.message });

    res.status(201).json({
      token: generateToken(user.id),
      user: { id: user.id, email: user.email, nom: user.nom }
    });
  } catch (err) {
    res.status(500).json({ message: 'Erreur serveur' });
  }
};

exports.login = async (req, res) => {
  const { email, password } = req.body;
  try {
    const { data: authData, error } = await supabase.auth.signInWithPassword({ email, password });
    if (error) return res.status(401).json({ message: 'Email ou mot de passe incorrect' });

    const { data: user } = await supabase
      .from('users')
      .select('*')
      .eq('id', authData.user.id)
      .single();

    res.json({
      token: generateToken(user.id),
      user: { id: user.id, email: user.email, nom: user.nom }
    });
  } catch (err) {
    res.status(500).json({ message: 'Erreur serveur' });
  }
};

exports.getMe = async (req, res) => {
  const { data: user } = await supabase
    .from('users')
    .select('*')
    .eq('id', req.user.id)
    .single();
  res.json(user);
};
const express = require('express');
const router = express.Router();
const db = require('../db');
const bcrypt = require('bcryptjs');

router.get('/signup', (req, res) => {
  res.render('signup', { error: null });
});

router.post('/signup', (req, res) => {
  const { username, password } = req.body;
  if (!username || !password) return res.render('signup', { error: 'Missing fields' });
  const existing = db.getUserByUsername(username);
  if (existing) return res.render('signup', { error: 'User exists' });
  const hash = bcrypt.hashSync(password, 10);
  try {
    db.createUser({ username, password_hash: hash, is_premium: false });
    res.redirect('/login');
  } catch (e) {
    res.render('signup', { error: e.message });
  }
});

router.get('/login', (req, res) => {
  res.render('login_user', { error: null });
});

router.post('/login', (req, res) => {
  const { username, password } = req.body;
  const u = db.getUserByUsername(username);
  if (!u) return res.render('login_user', { error: 'Invalid credentials' });
  const ok = bcrypt.compareSync(password, u.password_hash);
  if (!ok) return res.render('login_user', { error: 'Invalid credentials' });
  req.session.user = { id: u.id, username: u.username };
  res.redirect('/admin');
});

router.get('/logout', (req, res) => { req.session = null; res.redirect('/'); });

module.exports = router;
